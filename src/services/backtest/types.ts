/**
 * Backtester Type Definitions
 */

import type { FeatureSet } from "@/types";

// ============================================
// SIGNAL & POSITION TYPES
// ============================================

export type Signal = "long" | "short" | "flat";

export interface Position {
  side: "long" | "short" | "flat";
  size: number;       // absolute size (always positive)
  entryPrice: number;
  entryTime: Date;
}

// ============================================
// TRADE TYPES
// ============================================

export interface Trade {
  timestamp: Date;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  slippage: number;
  reason: string;
  signalValue?: number;
  equityAfter: number;
  positionAfter: number;
}

// ============================================
// BACKTEST CONFIGURATION
// ============================================

export interface BacktestConfig {
  initialCapital: number;
  feeRate: number;         // e.g., 0.001 = 0.1%
  slippageRate: number;    // e.g., 0.0005 = 0.05%
  positionSize: number;    // fraction of capital per trade (e.g., 1.0 = 100%)
  maxPositionSize?: number; // optional cap
}

export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
  initialCapital: 10000,
  feeRate: 0.001,
  slippageRate: 0.0005,
  positionSize: 1.0,
};

// ============================================
// STRATEGY INTERFACE
// ============================================

export interface StrategyContext {
  timestamp: Date;
  price: number;
  features: FeatureSet;
  position: Position;
  equity: number;
}

export interface Strategy {
  name: string;
  
  /**
   * Generate a signal based on current market state.
   * Called AFTER the bar closes (no lookahead).
   */
  generateSignal(ctx: StrategyContext): Signal;
  
  /**
   * Optional: reset strategy state between runs
   */
  reset?(): void;
}

// ============================================
// BACKTEST RESULT TYPES
// ============================================

export interface EquityPoint {
  timestamp: Date;
  equity: number;
  drawdown: number;  // current drawdown from peak (as decimal, e.g., 0.1 = 10%)
  position: number;  // current position size (negative for short)
}

export interface BacktestMetrics {
  totalReturn: number;      // e.g., 0.25 = 25%
  annualizedReturn: number;
  sharpeRatio: number;
  maxDrawdown: number;      // e.g., 0.15 = 15%
  maxDrawdownDuration: number; // bars
  winRate: number;          // e.g., 0.55 = 55%
  profitFactor: number;     // gross profit / gross loss
  totalTrades: number;
  avgTradeReturn: number;
  avgWin: number;
  avgLoss: number;
  longTrades: number;
  shortTrades: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  strategyName: string;
  symbol: string;
  timeframe: string;
  startDate: Date;
  endDate: Date;
  metrics: BacktestMetrics;
  equityCurve: EquityPoint[];
  trades: Trade[];
}
