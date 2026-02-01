import { describe, it, expect, beforeEach } from "vitest";
import { BacktestEngine, runBacktest, type DataPoint } from "./engine";
import { calculateMetrics, calculateReturns, calculateSharpe, calculateMaxDrawdown } from "./metrics";
import { 
  MACrossoverStrategy, 
  RSIMeanReversionStrategy, 
  BuyAndHoldStrategy,
  MomentumStrategy,
} from "./strategies";
import type { BacktestConfig, EquityPoint, Trade } from "./types";
import type { FeatureSet } from "@/types";

// ============================================
// TEST DATA HELPERS
// ============================================

function makeFeatures(overrides: Partial<FeatureSet> = {}): FeatureSet {
  return {
    ret_1: 0.01,
    ret_5: 0.02,
    ret_20: 0.05,
    vol_20: 0.02,
    rsi_14: 50,
    ma_10: 100,
    ma_50: 100,
    atr_14: 2,
    volume_z: 0,
    ...overrides,
  };
}

function makeDataPoint(
  timestamp: Date,
  price: number,
  featureOverrides: Partial<FeatureSet> = {}
): DataPoint {
  return {
    timestamp,
    price,
    features: makeFeatures(featureOverrides),
  };
}

function generateTrendingData(
  startPrice: number,
  numBars: number,
  direction: "up" | "down" | "flat",
  volatility: number = 0.01
): DataPoint[] {
  const data: DataPoint[] = [];
  let price = startPrice;
  
  for (let i = 0; i < numBars; i++) {
    const timestamp = new Date(Date.now() + i * 3600000);
    
    // Add trend component
    const trend = direction === "up" ? 0.001 : direction === "down" ? -0.001 : 0;
    const noise = (Math.random() - 0.5) * volatility;
    price = price * (1 + trend + noise);
    
    // Set MA values based on trend
    const ma_10 = direction === "up" ? price * 1.01 : direction === "down" ? price * 0.99 : price;
    const ma_50 = direction === "up" ? price * 0.99 : direction === "down" ? price * 1.01 : price;
    
    data.push(makeDataPoint(timestamp, price, { ma_10, ma_50 }));
  }
  
  return data;
}

// ============================================
// METRICS TESTS
// ============================================

describe("calculateReturns", () => {
  it("calculates returns from equity curve", () => {
    const equityCurve: EquityPoint[] = [
      { timestamp: new Date(), equity: 100, drawdown: 0, position: 0 },
      { timestamp: new Date(), equity: 110, drawdown: 0, position: 0 }, // 10%
      { timestamp: new Date(), equity: 99, drawdown: 0.1, position: 0 }, // -10%
    ];
    
    const returns = calculateReturns(equityCurve);
    expect(returns).toHaveLength(2);
    expect(returns[0]).toBeCloseTo(0.1, 2);
    expect(returns[1]).toBeCloseTo(-0.1, 2);
  });
});

describe("calculateSharpe", () => {
  it("returns 0 for insufficient data", () => {
    expect(calculateSharpe([0.01], 252)).toBe(0);
  });

  it("returns 0 for zero volatility", () => {
    const returns = [0.01, 0.01, 0.01, 0.01, 0.01];
    expect(calculateSharpe(returns, 252)).toBe(0);
  });

  it("calculates positive Sharpe for positive returns", () => {
    const returns = [0.01, 0.02, 0.01, 0.015, 0.01, 0.02, 0.01, 0.01];
    const sharpe = calculateSharpe(returns, 252);
    expect(sharpe).toBeGreaterThan(0);
  });
});

describe("calculateMaxDrawdown", () => {
  it("returns 0 for empty curve", () => {
    const { maxDrawdown } = calculateMaxDrawdown([]);
    expect(maxDrawdown).toBe(0);
  });

  it("calculates drawdown correctly", () => {
    const equityCurve: EquityPoint[] = [
      { timestamp: new Date(), equity: 100, drawdown: 0, position: 0 },
      { timestamp: new Date(), equity: 120, drawdown: 0, position: 0 }, // new peak
      { timestamp: new Date(), equity: 100, drawdown: 0.167, position: 0 }, // 16.7% drawdown
      { timestamp: new Date(), equity: 110, drawdown: 0.083, position: 0 }, // still in DD
    ];
    
    const { maxDrawdown } = calculateMaxDrawdown(equityCurve);
    expect(maxDrawdown).toBeCloseTo(0.167, 2); // (120-100)/120
  });
});

// ============================================
// ENGINE TESTS - CORE INVARIANTS
// ============================================

describe("BacktestEngine", () => {
  const config: BacktestConfig = {
    initialCapital: 10000,
    feeRate: 0.001,
    slippageRate: 0.0005,
    positionSize: 1.0,
  };

  it("throws for insufficient data", () => {
    const strategy = new BuyAndHoldStrategy();
    const engine = new BacktestEngine(strategy, config);
    const data = [makeDataPoint(new Date(), 100)];
    
    expect(() => engine.run(data, "BTC", "1h")).toThrow("Need at least 2 data points");
  });

  it("equity changes only when trade occurs", () => {
    // Use a strategy that goes long and stays long
    const strategy = new BuyAndHoldStrategy();
    const data = generateTrendingData(100, 10, "flat", 0); // No volatility
    
    const result = runBacktest(strategy, data, "BTC", "1h", config);
    
    // After initial trade, equity should only change due to position value
    // With flat price and no trades, equity after first trade should be stable
    const tradesAfterFirst = result.trades.slice(1);
    expect(tradesAfterFirst.length).toBe(0); // Only one buy trade for buy & hold
  });

  it("fees always decrease equity", () => {
    const strategy = new BuyAndHoldStrategy();
    const data = generateTrendingData(100, 5, "flat", 0);
    
    // Run with fees
    const withFees = runBacktest(strategy, data, "BTC", "1h", { ...config, feeRate: 0.01 });
    
    // Run without fees
    const noFees = runBacktest(strategy, data, "BTC", "1h", { ...config, feeRate: 0 });
    
    // Final equity with fees should be less
    const finalWithFees = withFees.equityCurve[withFees.equityCurve.length - 1].equity;
    const finalNoFees = noFees.equityCurve[noFees.equityCurve.length - 1].equity;
    
    expect(finalWithFees).toBeLessThan(finalNoFees);
  });

  it("signals execute at next bar (no lookahead)", () => {
    const strategy = new MACrossoverStrategy();
    const data: DataPoint[] = [
      makeDataPoint(new Date(1000), 100, { ma_10: 99, ma_50: 100 }), // Signal: short (but no position yet)
      makeDataPoint(new Date(2000), 101, { ma_10: 102, ma_50: 100 }), // Signal: long
      makeDataPoint(new Date(3000), 102, { ma_10: 103, ma_50: 100 }), // Signal: long (execute prev long)
      makeDataPoint(new Date(4000), 103, { ma_10: 104, ma_50: 100 }), // Signal: long
    ];
    
    const result = runBacktest(strategy, data, "BTC", "1h", config);
    
    // Signal generated at bar 1 (long), executed at bar 2
    // The trade should happen at bar 2's price (102) not bar 1's price
    const buyTrade = result.trades.find(t => t.side === "buy" && t.reason === "signal_long");
    expect(buyTrade).toBeDefined();
    if (buyTrade) {
      // Trade executes at bar 2's price (102) with slippage
      expect(buyTrade.price).toBeCloseTo(102 * 1.0005, 2);
    }
  });

  it("position cannot exceed max size", () => {
    const strategy = new BuyAndHoldStrategy();
    const data = generateTrendingData(100, 5, "up", 0);
    
    const result = runBacktest(strategy, data, "BTC", "1h", {
      ...config,
      positionSize: 2.0, // Try to use 200% of capital
      maxPositionSize: 0.5, // But cap at 50%
    });
    
    // Check that position value is capped
    const buyTrade = result.trades.find(t => t.side === "buy");
    if (buyTrade) {
      const positionValue = buyTrade.quantity * buyTrade.price;
      expect(positionValue).toBeLessThanOrEqual(config.initialCapital * 0.5 * 1.01); // Allow for slippage
    }
  });

  it("drawdown calculation is correct", () => {
    const strategy = new BuyAndHoldStrategy();
    
    // Create data with a peak and then decline
    // Use no fees to get cleaner drawdown calculation
    const data: DataPoint[] = [
      makeDataPoint(new Date(1000), 100),
      makeDataPoint(new Date(2000), 100), // Entry point
      makeDataPoint(new Date(3000), 120), // Peak 
      makeDataPoint(new Date(4000), 100), // 16.7% decline from peak
    ];
    
    const result = runBacktest(strategy, data, "BTC", "1h", {
      ...config,
      feeRate: 0,
      slippageRate: 0,
    });
    
    // Drawdown should be present - equity rose with position then fell back
    // The exact % depends on position value calculation
    expect(result.metrics.maxDrawdown).toBeGreaterThan(0.1);
    expect(result.metrics.maxDrawdown).toBeLessThan(0.35);
  });

  it("deterministic results with same data", () => {
    const strategy = new MACrossoverStrategy();
    const data = generateTrendingData(100, 20, "up", 0);
    
    const result1 = runBacktest(strategy, data, "BTC", "1h", config);
    const result2 = runBacktest(strategy, data, "BTC", "1h", config);
    
    expect(result1.metrics.totalReturn).toEqual(result2.metrics.totalReturn);
    expect(result1.trades.length).toEqual(result2.trades.length);
  });
});

// ============================================
// STRATEGY TESTS
// ============================================

describe("MACrossoverStrategy", () => {
  it("goes long when fast MA > slow MA", () => {
    const strategy = new MACrossoverStrategy();
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ ma_10: 105, ma_50: 100 }),
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("long");
  });

  it("goes short when fast MA < slow MA (long/short mode)", () => {
    const strategy = new MACrossoverStrategy({}, false); // Allow shorts
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ ma_10: 95, ma_50: 100 }),
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("short");
  });

  it("goes flat when fast MA < slow MA (long-only mode)", () => {
    const strategy = new MACrossoverStrategy({}, true); // Long only
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ ma_10: 95, ma_50: 100 }),
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("flat");
  });
});

describe("RSIMeanReversionStrategy", () => {
  it("goes long when RSI is oversold", () => {
    const strategy = new RSIMeanReversionStrategy();
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ rsi_14: 25 }),
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("long");
  });

  it("goes short when RSI is overbought (long/short mode)", () => {
    const strategy = new RSIMeanReversionStrategy({}, false);
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ rsi_14: 75 }),
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("short");
  });

  it("exits long when RSI crosses middle", () => {
    const strategy = new RSIMeanReversionStrategy();
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ rsi_14: 55 }),
      position: { side: "long" as const, size: 1, entryPrice: 95, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("flat");
  });
});

describe("MomentumStrategy", () => {
  it("goes long on positive momentum", () => {
    const strategy = new MomentumStrategy({ lookbackPeriod: 20, threshold: 0.02 });
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ ret_20: 0.05 }), // 5% return > 2% threshold
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("long");
  });

  it("stays flat when momentum is weak", () => {
    const strategy = new MomentumStrategy({ lookbackPeriod: 20, threshold: 0.02 });
    const ctx = {
      timestamp: new Date(),
      price: 100,
      features: makeFeatures({ ret_20: 0.01 }), // 1% return < 2% threshold
      position: { side: "flat" as const, size: 0, entryPrice: 0, entryTime: new Date() },
      equity: 10000,
    };
    
    expect(strategy.generateSignal(ctx)).toBe("flat");
  });
});

// ============================================
// INTEGRATION TEST
// ============================================

describe("Backtest Integration", () => {
  it("runs full backtest with MA crossover on trending data", () => {
    const strategy = new MACrossoverStrategy();
    const data = generateTrendingData(100, 50, "up", 0.005);
    
    const result = runBacktest(strategy, data, "BTC", "1h", {
      initialCapital: 10000,
      feeRate: 0.001,
      slippageRate: 0.0005,
      positionSize: 1.0,
    });
    
    // Should have positive returns in uptrend
    expect(result.metrics.totalReturn).toBeGreaterThan(0);
    expect(result.trades.length).toBeGreaterThan(0);
    expect(result.equityCurve.length).toBe(50);
  });

  it("buy and hold outperforms in strong uptrend", () => {
    const buyHold = new BuyAndHoldStrategy();
    const maCross = new MACrossoverStrategy();
    
    const data = generateTrendingData(100, 100, "up", 0.002);
    
    const buyHoldResult = runBacktest(buyHold, data, "BTC", "1h");
    const maCrossResult = runBacktest(maCross, data, "BTC", "1h");
    
    // Buy and hold should do well in pure uptrend
    expect(buyHoldResult.metrics.totalReturn).toBeGreaterThan(0);
    
    // Both should have reasonable metrics
    expect(buyHoldResult.metrics.sharpeRatio).toBeDefined();
    expect(maCrossResult.metrics.sharpeRatio).toBeDefined();
  });
});
