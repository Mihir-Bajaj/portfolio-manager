import { describe, it, expect } from "vitest";
import {
  calculateReturns as calcVolReturns,
  calculateEWMAVariance,
  calculateEWMAVolatility,
  forecastVolatility,
} from "./volatility";
import {
  calculateRegimeFeatures,
  detectRegimes,
  detectRegimeFlips,
  getRegimeStats,
} from "./regime";
import {
  calculateCorrelation,
  calculateCorrelationMatrix,
  calculateDiversificationScore,
} from "./correlation";
import {
  calculateHistoricalVaR,
  calculateCVaR,
  calculateParametricVaR,
  calculateVaR,
  backtestVaR,
} from "./var";

// ============================================
// VOLATILITY TESTS
// ============================================

describe("calculateReturns (volatility)", () => {
  it("calculates log returns correctly", () => {
    const prices = [100, 110, 105];
    const returns = calcVolReturns(prices);
    
    expect(returns).toHaveLength(2);
    expect(returns[0]).toBeCloseTo(Math.log(110 / 100), 5);
    expect(returns[1]).toBeCloseTo(Math.log(105 / 110), 5);
  });
});

describe("calculateEWMAVariance", () => {
  it("produces variance estimates", () => {
    const returns = [0.01, -0.02, 0.015, -0.01, 0.02, -0.015, 0.01, -0.005];
    const variances = calculateEWMAVariance(returns, 0.94);
    
    expect(variances.length).toBe(returns.length);
    expect(variances.every((v) => v > 0)).toBe(true);
  });

  it("responds to volatility changes", () => {
    // First half calm, second half volatile
    const calmReturns = Array(20).fill(0.001);
    const volatileReturns = Array(20).fill(0).map(() => (Math.random() - 0.5) * 0.1);
    const returns = [...calmReturns, ...volatileReturns];
    
    const variances = calculateEWMAVariance(returns, 0.94);
    
    // Variance should increase in second half
    const avgFirstHalf = variances.slice(0, 20).reduce((a, b) => a + b) / 20;
    const avgSecondHalf = variances.slice(25).reduce((a, b) => a + b) / 15;
    
    expect(avgSecondHalf).toBeGreaterThan(avgFirstHalf);
  });
});

describe("forecastVolatility", () => {
  it("returns null for insufficient data", () => {
    const prices = [100, 101, 102];
    const forecast = forecastVolatility(prices, new Date());
    expect(forecast).toBeNull();
  });

  it("produces forecast with confidence bands", () => {
    const prices = Array(100).fill(0).map((_, i) => 100 + Math.sin(i / 10) * 5);
    const forecast = forecastVolatility(prices, new Date());
    
    expect(forecast).not.toBeNull();
    if (forecast) {
      expect(forecast.forecastVol).toBeGreaterThan(0);
      expect(forecast.lowerBand).toBeLessThan(forecast.forecastVol);
      expect(forecast.upperBand).toBeGreaterThan(forecast.forecastVol);
      expect(forecast.method).toBe("ewma");
    }
  });
});

// ============================================
// REGIME TESTS
// ============================================

describe("calculateRegimeFeatures", () => {
  it("calculates features for each point", () => {
    const prices = Array(50).fill(0).map((_, i) => 100 + i);
    const timestamps = prices.map((_, i) => new Date(i * 1000));
    
    const features = calculateRegimeFeatures(prices, timestamps, 20);
    
    expect(features.length).toBe(30); // 50 - 20 lookback
    expect(features[0].avgReturn).toBeGreaterThan(0); // Uptrend
    expect(features[0].volatility).toBeGreaterThanOrEqual(0);
    expect(features[0].drawdown).toBeGreaterThanOrEqual(0);
  });
});

describe("detectRegimes", () => {
  it("detects regimes from price data", () => {
    // Generate data with clear regime changes
    const prices: number[] = [];
    let price = 100;
    
    // Uptrend (risk-on)
    for (let i = 0; i < 100; i++) {
      price *= 1.002;
      prices.push(price);
    }
    // Downtrend (risk-off)
    for (let i = 0; i < 100; i++) {
      price *= 0.998;
      prices.push(price);
    }
    // Sideways (chop)
    for (let i = 0; i < 100; i++) {
      price *= (Math.random() > 0.5 ? 1.001 : 0.999);
      prices.push(price);
    }

    const timestamps = prices.map((_, i) => new Date(i * 1000));
    const regimes = detectRegimes(prices, timestamps, {
      numClusters: 3,
      lookbackWindow: 20,
      minSamples: 50,
    });

    expect(regimes.length).toBeGreaterThan(0);
    
    // Check that all three regime types are detected
    const regimeTypes = new Set(regimes.map((r) => r.regime));
    expect(regimeTypes.size).toBeGreaterThanOrEqual(2);
  });

  it("assigns consistent labels", () => {
    // Run twice on same data - should get same labels
    const prices = Array(200).fill(0).map((_, i) => 100 + Math.sin(i / 20) * 10);
    const timestamps = prices.map((_, i) => new Date(i * 1000));
    
    const regimes1 = detectRegimes(prices, timestamps);
    const regimes2 = detectRegimes(prices, timestamps);
    
    // Regime distribution should be similar
    const stats1 = getRegimeStats(regimes1);
    const stats2 = getRegimeStats(regimes2);
    
    expect(stats1.length).toBe(stats2.length);
  });
});

describe("detectRegimeFlips", () => {
  it("detects transitions between regimes", () => {
    const regimes = [
      { timestamp: new Date(1000), regime: "risk_on" as const, confidence: 0.8, features: { avgReturn: 0.01, volatility: 0.01, drawdown: 0 } },
      { timestamp: new Date(2000), regime: "risk_on" as const, confidence: 0.8, features: { avgReturn: 0.01, volatility: 0.01, drawdown: 0 } },
      { timestamp: new Date(3000), regime: "risk_off" as const, confidence: 0.7, features: { avgReturn: -0.01, volatility: 0.02, drawdown: 0.05 } },
      { timestamp: new Date(4000), regime: "risk_off" as const, confidence: 0.7, features: { avgReturn: -0.01, volatility: 0.02, drawdown: 0.05 } },
    ];
    
    const flips = detectRegimeFlips(regimes);
    
    expect(flips).toHaveLength(1);
    expect(flips[0].from).toBe("risk_on");
    expect(flips[0].to).toBe("risk_off");
  });
});

// ============================================
// CORRELATION TESTS
// ============================================

describe("calculateCorrelation", () => {
  it("returns 1 for identical series", () => {
    const x = [1, 2, 3, 4, 5];
    const corr = calculateCorrelation(x, x);
    expect(corr).toBeCloseTo(1, 5);
  });

  it("returns -1 for perfectly negative correlation", () => {
    const x = [1, 2, 3, 4, 5];
    const y = [5, 4, 3, 2, 1];
    const corr = calculateCorrelation(x, y);
    expect(corr).toBeCloseTo(-1, 5);
  });

  it("returns ~0 for uncorrelated series", () => {
    // Orthogonal series
    const x = [1, 0, -1, 0, 1, 0, -1, 0];
    const y = [0, 1, 0, -1, 0, 1, 0, -1];
    const corr = calculateCorrelation(x, y);
    expect(Math.abs(corr)).toBeLessThan(0.1);
  });
});

describe("calculateCorrelationMatrix", () => {
  it("produces symmetric matrix with 1s on diagonal", () => {
    const priceData = new Map<string, number[]>();
    priceData.set("BTC", [100, 102, 101, 103, 105]);
    priceData.set("ETH", [50, 51, 50, 52, 53]);
    
    const matrix = calculateCorrelationMatrix(priceData, new Date());
    
    expect(matrix.symbols).toEqual(["BTC", "ETH"]);
    expect(matrix.matrix[0][0]).toBe(1);
    expect(matrix.matrix[1][1]).toBe(1);
    expect(matrix.matrix[0][1]).toBeCloseTo(matrix.matrix[1][0], 5);
  });
});

describe("calculateDiversificationScore", () => {
  it("gives higher score for lower correlations", () => {
    const lowCorrMatrix = {
      timestamp: new Date(),
      symbols: ["A", "B"],
      matrix: [[1, 0.2], [0.2, 1]],
      avgCorrelation: 0.2,
    };
    
    const highCorrMatrix = {
      timestamp: new Date(),
      symbols: ["A", "B"],
      matrix: [[1, 0.9], [0.9, 1]],
      avgCorrelation: 0.9,
    };
    
    const lowScore = calculateDiversificationScore(lowCorrMatrix);
    const highScore = calculateDiversificationScore(highCorrMatrix);
    
    expect(lowScore.score).toBeGreaterThan(highScore.score);
  });

  it("detects correlation spikes", () => {
    const previousMatrix = {
      timestamp: new Date(1000),
      symbols: ["A", "B"],
      matrix: [[1, 0.3], [0.3, 1]],
      avgCorrelation: 0.3,
    };
    
    const currentMatrix = {
      timestamp: new Date(2000),
      symbols: ["A", "B"],
      matrix: [[1, 0.7], [0.7, 1]],
      avgCorrelation: 0.7,
    };
    
    const score = calculateDiversificationScore(currentMatrix, previousMatrix, 0.2);
    
    expect(score.alert).toBe(true);
    expect(score.correlationChange).toBeCloseTo(0.4, 2);
  });
});

// ============================================
// VAR TESTS
// ============================================

describe("calculateHistoricalVaR", () => {
  it("returns correct percentile", () => {
    // 100 returns from -10% to +10%
    const returns = Array(100).fill(0).map((_, i) => (i - 50) / 500);
    
    const var95 = calculateHistoricalVaR(returns, 0.95);
    
    // 95% VaR should be around the 5th percentile
    expect(var95).toBeGreaterThan(0);
    expect(var95).toBeLessThan(0.1);
  });
});

describe("calculateCVaR", () => {
  it("is greater than or equal to VaR", () => {
    const returns = Array(100).fill(0).map(() => (Math.random() - 0.5) * 0.1);
    
    const var95 = calculateHistoricalVaR(returns, 0.95);
    const cvar95 = calculateCVaR(returns, 0.95);
    
    expect(cvar95).toBeGreaterThanOrEqual(var95);
  });
});

describe("calculateParametricVaR", () => {
  it("produces reasonable estimates", () => {
    // Normal-ish returns with mean ~0 and std ~0.02
    const returns = Array(100).fill(0).map(() => 
      (Math.random() + Math.random() + Math.random() - 1.5) * 0.02
    );
    
    const var95 = calculateParametricVaR(returns, 0.95);
    
    expect(var95).toBeGreaterThan(0);
    expect(var95).toBeLessThan(0.1);
  });
});

describe("calculateVaR", () => {
  it("returns all VaR metrics", () => {
    const returns = Array(100).fill(0).map(() => (Math.random() - 0.5) * 0.05);
    const result = calculateVaR(returns, new Date(), "historical");
    
    expect(result.var95).toBeGreaterThan(0);
    expect(result.var99).toBeGreaterThan(result.var95);
    expect(result.cvar95).toBeGreaterThanOrEqual(result.var95);
    expect(result.cvar99).toBeGreaterThanOrEqual(result.var99);
    expect(result.method).toBe("historical");
  });
});

describe("backtestVaR", () => {
  it("counts exceptions correctly", () => {
    // Create VaR results and actual returns where we know the exceptions
    const varResults = [
      { timestamp: new Date(1000), var95: 0.02, var99: 0.03, cvar95: 0.025, cvar99: 0.035, method: "historical" as const },
      { timestamp: new Date(2000), var95: 0.02, var99: 0.03, cvar95: 0.025, cvar99: 0.035, method: "historical" as const },
      { timestamp: new Date(3000), var95: 0.02, var99: 0.03, cvar95: 0.025, cvar99: 0.035, method: "historical" as const },
    ];
    
    // Actual returns: 2nd one exceeds VaR95 (loss > 2%)
    const actualReturns = [0.01, -0.025, 0.01, 0.01];
    
    const backtest = backtestVaR(varResults, actualReturns);
    
    expect(backtest.var95Exceptions).toBe(1);
    expect(backtest.actualRate95).toBeCloseTo(1 / 3, 2);
  });
});
