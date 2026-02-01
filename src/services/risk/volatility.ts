/**
 * Volatility Forecasting
 * 
 * EWMA (Exponentially Weighted Moving Average) volatility model.
 * This is the RiskMetrics approach - simple but effective.
 */

import type { VolatilityForecast, EWMAConfig } from "./types";
import { DEFAULT_EWMA_CONFIG } from "./types";

/**
 * Calculate returns from prices
 */
export function calculateReturns(prices: number[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    returns.push(Math.log(prices[i] / prices[i - 1])); // Log returns
  }
  return returns;
}

/**
 * Calculate EWMA variance
 * 
 * σ²_t = λ * σ²_{t-1} + (1 - λ) * r²_{t-1}
 * 
 * This is the core RiskMetrics formula.
 */
export function calculateEWMAVariance(
  returns: number[],
  lambda: number = 0.94
): number[] {
  if (returns.length === 0) return [];

  const variances: number[] = [];
  
  // Initialize with sample variance of first few returns
  const initWindow = Math.min(10, returns.length);
  let variance = returns.slice(0, initWindow).reduce((sum, r) => sum + r * r, 0) / initWindow;
  
  variances.push(variance);

  // EWMA update
  for (let i = 1; i < returns.length; i++) {
    variance = lambda * variance + (1 - lambda) * returns[i - 1] * returns[i - 1];
    variances.push(variance);
  }

  return variances;
}

/**
 * Calculate EWMA volatility (standard deviation)
 */
export function calculateEWMAVolatility(
  returns: number[],
  config: EWMAConfig = DEFAULT_EWMA_CONFIG
): number[] {
  const variances = calculateEWMAVariance(returns, config.lambda);
  return variances.map((v) => Math.sqrt(v) * config.annualizationFactor);
}

/**
 * Calculate confidence bands for volatility forecast
 * Based on the chi-squared distribution of variance estimates
 */
export function calculateConfidenceBands(
  volatility: number,
  degreesOfFreedom: number,
  confidenceLevel: number = 0.95
): { lower: number; upper: number } {
  // Approximate chi-squared quantiles
  // For large df, use normal approximation
  const alpha = 1 - confidenceLevel;
  const z = 1.96; // ~95% confidence

  // Simplified bands based on variance of variance estimator
  const volOfVol = volatility / Math.sqrt(2 * degreesOfFreedom);
  
  return {
    lower: Math.max(0, volatility - z * volOfVol),
    upper: volatility + z * volOfVol,
  };
}

/**
 * Generate volatility forecast for a single point
 */
export function forecastVolatility(
  prices: number[],
  timestamp: Date,
  config: EWMAConfig = DEFAULT_EWMA_CONFIG,
  horizon: number = 1
): VolatilityForecast | null {
  if (prices.length < 20) return null;

  const returns = calculateReturns(prices);
  const volatilities = calculateEWMAVolatility(returns, config);

  if (volatilities.length === 0) return null;

  const currentVol = volatilities[volatilities.length - 1];
  
  // For multi-period forecast, volatility scales with sqrt(time)
  const forecastVol = currentVol * Math.sqrt(horizon);

  // Confidence bands
  const effectiveDF = Math.min(50, Math.floor(returns.length * (1 - config.lambda) / config.lambda));
  const { lower, upper } = calculateConfidenceBands(
    forecastVol,
    effectiveDF,
    config.confidenceLevel
  );

  return {
    timestamp,
    forecastVol,
    lowerBand: lower,
    upperBand: upper,
    horizon,
    method: "ewma",
  };
}

/**
 * Generate volatility forecast series
 */
export function forecastVolatilitySeries(
  prices: number[],
  timestamps: Date[],
  config: EWMAConfig = DEFAULT_EWMA_CONFIG,
  minHistory: number = 20
): VolatilityForecast[] {
  const forecasts: VolatilityForecast[] = [];

  for (let i = minHistory; i < prices.length; i++) {
    const priceSlice = prices.slice(0, i + 1);
    const forecast = forecastVolatility(priceSlice, timestamps[i], config);
    if (forecast) {
      forecasts.push(forecast);
    }
  }

  return forecasts;
}

/**
 * Calculate realized volatility (for comparison)
 */
export function calculateRealizedVolatility(
  returns: number[],
  window: number = 20,
  annualizationFactor: number = Math.sqrt(24 * 365)
): number | null {
  if (returns.length < window) return null;

  const windowReturns = returns.slice(-window);
  const variance = windowReturns.reduce((sum, r) => sum + r * r, 0) / window;
  
  return Math.sqrt(variance) * annualizationFactor;
}

/**
 * Evaluate volatility forecast accuracy
 */
export function evaluateVolatilityForecast(
  forecasts: VolatilityForecast[],
  actualReturns: number[],
  horizon: number = 1
): {
  mse: number;
  mae: number;
  coverage: number; // % of actual vol within confidence bands
} {
  if (forecasts.length === 0 || actualReturns.length < horizon) {
    return { mse: 0, mae: 0, coverage: 0 };
  }

  let sumSquaredError = 0;
  let sumAbsError = 0;
  let inBandCount = 0;
  let validCount = 0;

  for (let i = 0; i < forecasts.length && i + horizon < actualReturns.length; i++) {
    // Calculate realized vol over forecast horizon
    const realizedReturns = actualReturns.slice(i, i + horizon);
    const realizedVol = Math.sqrt(
      realizedReturns.reduce((sum, r) => sum + r * r, 0) / horizon
    ) * DEFAULT_EWMA_CONFIG.annualizationFactor;

    const forecast = forecasts[i];
    const error = forecast.forecastVol - realizedVol;

    sumSquaredError += error * error;
    sumAbsError += Math.abs(error);

    if (realizedVol >= forecast.lowerBand && realizedVol <= forecast.upperBand) {
      inBandCount++;
    }

    validCount++;
  }

  return {
    mse: validCount > 0 ? sumSquaredError / validCount : 0,
    mae: validCount > 0 ? sumAbsError / validCount : 0,
    coverage: validCount > 0 ? inBandCount / validCount : 0,
  };
}
