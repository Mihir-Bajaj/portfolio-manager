/**
 * Backtesting Engine
 * 
 * Core backtesting logic with:
 * - Walk-forward execution (no lookahead)
 * - Fee and slippage modeling
 * - Equity curve and drawdown tracking
 * - Trade logging
 */

import type { FeatureSet } from "@/types";
import type {
  BacktestConfig,
  BacktestResult,
  Strategy,
  Position,
  Trade,
  EquityPoint,
  Signal,
  StrategyContext,
} from "./types";
import { DEFAULT_BACKTEST_CONFIG } from "./types";
import { calculateMetrics } from "./metrics";

export interface DataPoint {
  timestamp: Date;
  price: number;      // close price
  features: FeatureSet;
}

/**
 * Main backtesting engine
 */
export class BacktestEngine {
  private config: BacktestConfig;
  private strategy: Strategy;
  
  // State
  private equity: number = 0;
  private cash: number = 0;
  private position: Position = { side: "flat", size: 0, entryPrice: 0, entryTime: new Date() };
  private peakEquity: number = 0;
  
  // Results
  private trades: Trade[] = [];
  private equityCurve: EquityPoint[] = [];

  constructor(strategy: Strategy, config: Partial<BacktestConfig> = {}) {
    this.strategy = strategy;
    this.config = { ...DEFAULT_BACKTEST_CONFIG, ...config };
  }

  /**
   * Run backtest on data
   * 
   * IMPORTANT: Data must be sorted by timestamp ascending.
   * Signals are generated AFTER bar close and executed at NEXT bar open.
   */
  run(data: DataPoint[], symbol: string, timeframe: string): BacktestResult {
    if (data.length < 2) {
      throw new Error("Need at least 2 data points for backtest");
    }

    // Reset state
    this.reset();
    this.strategy.reset?.();

    // Initialize
    this.equity = this.config.initialCapital;
    this.cash = this.config.initialCapital;
    this.peakEquity = this.config.initialCapital;

    let pendingSignal: Signal = "flat";

    // Walk through data
    for (let i = 0; i < data.length; i++) {
      const current = data[i];
      
      // 1. Execute any pending signal at current bar's price (simulating open)
      //    This ensures no lookahead - signal was generated on previous bar
      if (i > 0 && pendingSignal !== "flat") {
        this.executeSignal(pendingSignal, current.price, current.timestamp);
      }

      // 2. Update equity based on current price
      this.updateEquity(current.price);

      // 3. Record equity curve point
      this.recordEquityPoint(current.timestamp, current.price);

      // 4. Generate signal for NEXT bar (no lookahead - using current bar's closed data)
      const ctx: StrategyContext = {
        timestamp: current.timestamp,
        price: current.price,
        features: current.features,
        position: { ...this.position },
        equity: this.equity,
      };
      
      pendingSignal = this.strategy.generateSignal(ctx);
    }

    // Calculate metrics
    const metrics = calculateMetrics(this.trades, this.equityCurve, this.config);

    return {
      config: this.config,
      strategyName: this.strategy.name,
      symbol,
      timeframe,
      startDate: data[0].timestamp,
      endDate: data[data.length - 1].timestamp,
      metrics,
      equityCurve: this.equityCurve,
      trades: this.trades,
    };
  }

  /**
   * Reset engine state
   */
  private reset(): void {
    this.equity = 0;
    this.cash = 0;
    this.position = { side: "flat", size: 0, entryPrice: 0, entryTime: new Date() };
    this.peakEquity = 0;
    this.trades = [];
    this.equityCurve = [];
  }

  /**
   * Execute a signal (enter/exit position)
   */
  private executeSignal(signal: Signal, price: number, timestamp: Date): void {
    // Calculate slippage-adjusted price
    const slippageMultiplier = signal === "long" ? (1 + this.config.slippageRate) : (1 - this.config.slippageRate);
    const executionPrice = price * slippageMultiplier;

    // Determine what trades need to happen
    if (signal === "long") {
      // Close any short position first
      if (this.position.side === "short") {
        this.closeTrade(executionPrice, timestamp, "close_short_for_long");
      }
      
      // Open long if not already long
      if (this.position.side !== "long") {
        this.openTrade("long", executionPrice, timestamp, "signal_long");
      }
    } else if (signal === "short") {
      // Close any long position first
      if (this.position.side === "long") {
        this.closeTrade(executionPrice, timestamp, "close_long_for_short");
      }
      
      // Open short if not already short
      if (this.position.side !== "short") {
        this.openTrade("short", executionPrice, timestamp, "signal_short");
      }
    } else if (signal === "flat") {
      // Close any open position
      if (this.position.side !== "flat") {
        this.closeTrade(executionPrice, timestamp, "signal_flat");
      }
    }
  }

  /**
   * Open a new trade
   */
  private openTrade(
    side: "long" | "short",
    price: number,
    timestamp: Date,
    reason: string
  ): void {
    // Calculate position size
    let positionValue = this.cash * this.config.positionSize;
    
    // Apply max position size cap if configured
    if (this.config.maxPositionSize !== undefined) {
      positionValue = Math.min(positionValue, this.equity * this.config.maxPositionSize);
    }

    const quantity = positionValue / price;
    const fee = positionValue * this.config.feeRate;
    const slippage = positionValue * this.config.slippageRate;

    // Update cash (deduct cost + fees)
    this.cash -= positionValue + fee;

    // Update position
    this.position = {
      side,
      size: quantity,
      entryPrice: price,
      entryTime: timestamp,
    };

    // Record trade
    this.trades.push({
      timestamp,
      side: "buy",
      quantity,
      price,
      fee,
      slippage,
      reason,
      equityAfter: this.equity,
      positionAfter: side === "long" ? quantity : -quantity,
    });
  }

  /**
   * Close current position
   */
  private closeTrade(price: number, timestamp: Date, reason: string): void {
    if (this.position.side === "flat") return;

    const quantity = this.position.size;
    const positionValue = quantity * price;
    const fee = positionValue * this.config.feeRate;
    const slippage = positionValue * this.config.slippageRate;

    // Calculate P&L
    let pnl: number;
    if (this.position.side === "long") {
      pnl = (price - this.position.entryPrice) * quantity;
    } else {
      pnl = (this.position.entryPrice - price) * quantity;
    }

    // Update cash (add proceeds - fees)
    this.cash += positionValue - fee + pnl;

    // Record trade
    this.trades.push({
      timestamp,
      side: "sell",
      quantity,
      price,
      fee,
      slippage,
      reason,
      equityAfter: this.cash, // After closing, equity = cash
      positionAfter: 0,
    });

    // Reset position
    this.position = { side: "flat", size: 0, entryPrice: 0, entryTime: timestamp };
  }

  /**
   * Update equity based on current price
   */
  private updateEquity(currentPrice: number): void {
    if (this.position.side === "flat") {
      this.equity = this.cash;
    } else {
      const positionValue = this.position.size * currentPrice;
      let unrealizedPnL: number;
      
      if (this.position.side === "long") {
        unrealizedPnL = (currentPrice - this.position.entryPrice) * this.position.size;
      } else {
        unrealizedPnL = (this.position.entryPrice - currentPrice) * this.position.size;
      }
      
      this.equity = this.cash + positionValue + unrealizedPnL;
    }

    // Track peak for drawdown
    if (this.equity > this.peakEquity) {
      this.peakEquity = this.equity;
    }
  }

  /**
   * Record equity curve point
   */
  private recordEquityPoint(timestamp: Date, _price: number): void {
    const drawdown = this.peakEquity > 0 
      ? (this.peakEquity - this.equity) / this.peakEquity 
      : 0;

    const positionSize = this.position.side === "flat" 
      ? 0 
      : this.position.side === "long" 
        ? this.position.size 
        : -this.position.size;

    this.equityCurve.push({
      timestamp,
      equity: this.equity,
      drawdown,
      position: positionSize,
    });
  }
}

/**
 * Convenience function to run a backtest
 */
export function runBacktest(
  strategy: Strategy,
  data: DataPoint[],
  symbol: string,
  timeframe: string,
  config?: Partial<BacktestConfig>
): BacktestResult {
  const engine = new BacktestEngine(strategy, config);
  return engine.run(data, symbol, timeframe);
}
