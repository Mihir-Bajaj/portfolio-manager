// ============================================
// PIPELINE TYPES
// ============================================

export type PipelineStatus = "pending" | "running" | "completed" | "failed";

export type PipelineStep =
  | "fetch_candles"
  | "validate_candles"
  | "build_features"
  | "train_model"
  | "backtest"
  | "publish";

export const PIPELINE_STEPS: PipelineStep[] = [
  "fetch_candles",
  "validate_candles",
  "build_features",
  "train_model",
  "backtest",
  "publish",
];

// ============================================
// CANDLE & FEATURE TYPES
// ============================================

export interface OHLCVCandle {
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ValidationError {
  type: "timestamp" | "duplicate" | "gap" | "ohlc_sanity" | "outlier";
  message: string;
  severity: "warning" | "error";
}

export interface FeatureSet {
  ret_1: number;      // 1-bar return
  ret_5: number;      // 5-bar return
  ret_20: number;     // 20-bar return
  vol_20: number;     // 20-bar rolling volatility
  rsi_14: number;     // RSI(14)
  ma_10: number;      // 10-bar moving average
  ma_50: number;      // 50-bar moving average
  atr_14: number;     // Average True Range(14)
  volume_z: number;   // Volume z-score
}

// ============================================
// MODEL & BACKTEST TYPES
// ============================================

export type ModelType = "logistic" | "ridge" | "kmeans";

export interface ModelParams {
  features: (keyof FeatureSet)[];
  learningRate?: number;
  regularization?: number;
  epochs?: number;
}

export interface ModelMetrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  sharpe?: number;
  calibrationError?: number;
}

export interface BacktestConfig {
  strategy: "ml_model" | "ma_crossover" | "rsi_mean_reversion";
  feeRate: number;
  slippage: number;
  initialCapital: number;
  positionSizing: "fixed" | "volatility_target" | "kelly";
  maxPositionSize?: number;
}

export interface BacktestMetrics {
  totalReturn: number;
  sharpe: number;
  maxDrawdown: number;
  winRate: number;
  profitFactor: number;
  totalTrades: number;
  avgTradeReturn: number;
}

// ============================================
// RISK TYPES
// ============================================

export type RegimeType = "risk_on" | "risk_off" | "chop";

export interface VolatilityForecastResult {
  forecastVol: number;
  lowerBand: number;
  upperBand: number;
  horizon: number;
  method: "ewma" | "ml";
}

// ============================================
// DATA HEALTH TYPES
// ============================================

export interface DataHealthReport {
  symbol: string;
  timeframe: string;
  coveragePct: number;
  gapCount: number;
  invalidCount: number;
  syntheticCount: number;
  lastError?: string;
  lastErrorAt?: Date;
}
