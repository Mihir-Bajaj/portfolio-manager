// ============================================
// APPLICATION CONSTANTS
// ============================================

export const DEFAULT_SYMBOLS = ["BTC", "ETH"] as const;
export const DEFAULT_TIMEFRAME = "1h";

// Supported timeframes
export const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

// ============================================
// TRADING DEFAULTS
// ============================================

export const DEFAULT_FEE_RATE = 0.001; // 0.1% per trade
export const DEFAULT_SLIPPAGE = 0.0005; // 0.05%
export const DEFAULT_INITIAL_CAPITAL = 10000;

// ============================================
// DATA VALIDATION THRESHOLDS
// ============================================

export const VALIDATION = {
  // Max return z-score before flagging as outlier
  MAX_RETURN_ZSCORE: 5,
  
  // Max % move in a single candle before flagging
  MAX_SINGLE_BAR_MOVE: 0.5, // 50%
  
  // Gap tolerance (multiple of expected interval)
  GAP_TOLERANCE_FACTOR: 1.5,
} as const;

// ============================================
// FEATURE CALCULATION WINDOWS
// ============================================

export const FEATURE_WINDOWS = {
  RETURNS: [1, 5, 20],
  VOLATILITY: 20,
  RSI: 14,
  MA_FAST: 10,
  MA_SLOW: 50,
  ATR: 14,
  VOLUME_Z: 20,
} as const;

// ============================================
// REGIME DETECTION
// ============================================

export const REGIME = {
  // Number of clusters for KMeans
  N_CLUSTERS: 3,
  
  // Feature windows for regime detection
  LOOKBACK: 20,
} as const;

// ============================================
// EWMA VOLATILITY
// ============================================

export const EWMA = {
  // Lambda (decay factor) - higher = more weight on recent data
  LAMBDA: 0.94,
  
  // Minimum observations before computing
  MIN_OBSERVATIONS: 10,
} as const;

// ============================================
// API ENDPOINTS
// ============================================

export const API = {
  BINANCE: {
    BASE_URL: "https://api.binance.com",
    KLINES: "/api/v3/klines",
  },
  COINGECKO: {
    BASE_URL: "https://api.coingecko.com/api/v3",
    OHLC: "/coins/{id}/ohlc",
  },
} as const;

// ============================================
// TIMEFRAME TO MILLISECONDS
// ============================================

export const TIMEFRAME_MS: Record<Timeframe, number> = {
  "1m": 60 * 1000,
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "4h": 4 * 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
};
