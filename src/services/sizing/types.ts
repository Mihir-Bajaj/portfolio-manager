/**
 * Position Sizing Types
 */

// ============================================
// CONFIGURATION TYPES
// ============================================

export interface VolatilityTargetConfig {
  targetVolatility: number;       // Target annualized portfolio volatility (e.g., 0.15 = 15%)
  maxLeverage: number;            // Maximum allowed leverage (e.g., 1.0 = no leverage)
  minPosition: number;            // Minimum position size (e.g., 0.01 = 1%)
  annualizationFactor: number;    // sqrt(periods per year)
}

export const DEFAULT_VOL_TARGET_CONFIG: VolatilityTargetConfig = {
  targetVolatility: 0.15,         // 15% target vol
  maxLeverage: 1.0,               // No leverage
  minPosition: 0.01,              // 1% minimum
  annualizationFactor: Math.sqrt(24 * 365), // Hourly data
};

export interface DrawdownConfig {
  threshold1: number;             // First threshold (e.g., 0.10 = 10% drawdown)
  reduction1: number;             // Size reduction at threshold1 (e.g., 0.5 = 50%)
  threshold2: number;             // Second threshold (e.g., 0.20 = 20% drawdown)
  reduction2: number;             // Size reduction at threshold2 (e.g., 0.25 = 25%)
  thresholdMax: number;           // Max threshold - exit all (e.g., 0.30 = 30%)
}

export const DEFAULT_DRAWDOWN_CONFIG: DrawdownConfig = {
  threshold1: 0.10,               // 10% drawdown
  reduction1: 0.5,                // Reduce to 50%
  threshold2: 0.20,               // 20% drawdown
  reduction2: 0.25,               // Reduce to 25%
  thresholdMax: 0.30,             // 30% drawdown = exit
};

export interface KellyConfig {
  halfKelly: boolean;             // Use half-Kelly (more conservative)
  maxPosition: number;            // Cap position size (e.g., 0.25 = 25%)
  minEdge: number;                // Minimum edge to take position (e.g., 0.01 = 1%)
}

export const DEFAULT_KELLY_CONFIG: KellyConfig = {
  halfKelly: true,                // Half-Kelly is standard practice
  maxPosition: 0.25,              // 25% max
  minEdge: 0.01,                  // 1% minimum edge
};

// ============================================
// RESULT TYPES
// ============================================

export interface PositionSize {
  symbol: string;
  rawSize: number;                // Size before adjustments
  adjustedSize: number;           // Final size after all adjustments
  method: "vol_target" | "kelly" | "fixed";
  
  // Adjustments applied
  adjustments: {
    drawdownMultiplier: number;   // 1.0 = no adjustment
    regimeMultiplier: number;     // 1.0 = no adjustment
    capApplied: boolean;
  };
}

export interface SizingExplanation {
  symbol: string;
  finalSize: number;
  factors: SizingFactor[];
  summary: string;
}

export interface SizingFactor {
  name: string;
  value: number | string;
  impact: "increase" | "decrease" | "neutral";
  description: string;
}

// ============================================
// INPUT TYPES
// ============================================

export interface SizingInput {
  symbol: string;
  currentVolatility: number;      // Annualized volatility
  currentDrawdown: number;        // Current drawdown from peak (0-1)
  regime?: "risk_on" | "risk_off" | "chop";
  
  // For Kelly sizing
  winRate?: number;               // Historical win rate (0-1)
  avgWin?: number;                // Average winning trade return
  avgLoss?: number;               // Average losing trade return (positive number)
  
  // For confidence-based adjustments
  modelConfidence?: number;       // ML model confidence (0-1)
}

export interface PortfolioSizingInput {
  assets: SizingInput[];
  portfolioEquity: number;
  correlationMatrix?: number[][];
}
