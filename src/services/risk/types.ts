/**
 * Risk Module Types
 */

// ============================================
// VOLATILITY TYPES
// ============================================

export interface VolatilityForecast {
  timestamp: Date;
  forecastVol: number;     // Annualized volatility forecast
  lowerBand: number;       // Lower confidence band
  upperBand: number;       // Upper confidence band
  horizon: number;         // Forecast horizon in bars
  method: "ewma" | "ml";
}

export interface EWMAConfig {
  lambda: number;          // Decay factor (0.94 is RiskMetrics standard)
  annualizationFactor: number; // sqrt(periods per year)
  confidenceLevel: number; // For bands (e.g., 0.95)
}

export const DEFAULT_EWMA_CONFIG: EWMAConfig = {
  lambda: 0.94,
  annualizationFactor: Math.sqrt(24 * 365), // Hourly data
  confidenceLevel: 0.95,
};

// ============================================
// REGIME TYPES
// ============================================

export type RegimeType = "risk_on" | "risk_off" | "chop";

export interface RegimeState {
  timestamp: Date;
  regime: RegimeType;
  confidence: number;
  features: {
    avgReturn: number;
    volatility: number;
    drawdown: number;
  };
}

export interface RegimeConfig {
  numClusters: number;
  lookbackWindow: number;  // Bars to look back for features
  minSamples: number;      // Minimum samples for clustering
}

export const DEFAULT_REGIME_CONFIG: RegimeConfig = {
  numClusters: 3,
  lookbackWindow: 20,
  minSamples: 100,
};

// ============================================
// CORRELATION TYPES
// ============================================

export interface CorrelationMatrix {
  timestamp: Date;
  symbols: string[];
  matrix: number[][];      // NxN correlation matrix
  avgCorrelation: number;  // Average pairwise correlation
}

export interface DiversificationScore {
  timestamp: Date;
  score: number;           // 0-1, higher = more diversified
  avgCorrelation: number;
  correlationChange: number; // vs previous period
  alert: boolean;          // True if correlation spiked
}

// ============================================
// VAR TYPES
// ============================================

export interface VaRResult {
  timestamp: Date;
  var95: number;           // 95% VaR (loss threshold)
  var99: number;           // 99% VaR
  cvar95: number;          // Conditional VaR (expected shortfall)
  cvar99: number;
  method: "historical" | "parametric";
}

export interface VaRBacktest {
  var95Exceptions: number; // Times actual loss exceeded VaR
  var99Exceptions: number;
  expectedRate95: number;  // Expected: 5%
  expectedRate99: number;  // Expected: 1%
  actualRate95: number;
  actualRate99: number;
  testPassed: boolean;     // Based on Kupiec test or similar
}
