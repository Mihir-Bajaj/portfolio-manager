/**
 * Volatility Targeting
 * 
 * Position sizing based on inverse volatility.
 * Goal: Maintain constant portfolio volatility regardless of asset volatility.
 * 
 * Formula: position_size = target_vol / asset_vol
 * 
 * Higher volatility assets get smaller positions.
 */

import type { VolatilityTargetConfig, SizingInput, PositionSize } from "./types";
import { DEFAULT_VOL_TARGET_CONFIG } from "./types";

/**
 * Calculate position size using volatility targeting
 * 
 * @param assetVolatility - Annualized volatility of the asset
 * @param config - Volatility targeting configuration
 * @returns Position size as fraction of portfolio (0-1)
 */
export function calculateVolTargetSize(
  assetVolatility: number,
  config: VolatilityTargetConfig = DEFAULT_VOL_TARGET_CONFIG
): number {
  if (assetVolatility <= 0) {
    return 0;
  }

  // Core formula: target_vol / asset_vol
  let size = config.targetVolatility / assetVolatility;

  // Apply leverage cap
  size = Math.min(size, config.maxLeverage);

  // Apply minimum position
  if (size < config.minPosition && size > 0) {
    size = 0; // Below minimum, don't trade
  }

  return size;
}

/**
 * Calculate volatility-targeted position sizes for multiple assets
 */
export function calculateMultiAssetVolTargetSizes(
  inputs: SizingInput[],
  config: VolatilityTargetConfig = DEFAULT_VOL_TARGET_CONFIG,
  equalRiskWeight: boolean = true
): PositionSize[] {
  const results: PositionSize[] = [];

  // First pass: calculate raw sizes
  const rawSizes = inputs.map((input) => ({
    symbol: input.symbol,
    size: calculateVolTargetSize(input.currentVolatility, config),
  }));

  // If equal risk weight, normalize so sum = maxLeverage
  let totalRawSize = rawSizes.reduce((sum, s) => sum + s.size, 0);

  for (let i = 0; i < inputs.length; i++) {
    let size = rawSizes[i].size;

    if (equalRiskWeight && totalRawSize > config.maxLeverage) {
      size = (size / totalRawSize) * config.maxLeverage;
    }

    results.push({
      symbol: inputs[i].symbol,
      rawSize: rawSizes[i].size,
      adjustedSize: size,
      method: "vol_target",
      adjustments: {
        drawdownMultiplier: 1.0,
        regimeMultiplier: 1.0,
        capApplied: size < rawSizes[i].size,
      },
    });
  }

  return results;
}

/**
 * Calculate the portfolio volatility given position sizes and asset volatilities
 */
export function calculatePortfolioVolatility(
  sizes: number[],
  volatilities: number[],
  correlationMatrix?: number[][]
): number {
  if (sizes.length !== volatilities.length) {
    throw new Error("Sizes and volatilities must have same length");
  }

  const n = sizes.length;

  // If no correlation matrix, assume perfect correlation (conservative)
  if (!correlationMatrix) {
    // Sum of (weight * vol)
    const weightedVol = sizes.reduce((sum, s, i) => sum + s * volatilities[i], 0);
    return weightedVol;
  }

  // Full calculation with correlations
  // Portfolio variance = Σ Σ w_i * w_j * σ_i * σ_j * ρ_ij
  let variance = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      variance += sizes[i] * sizes[j] * volatilities[i] * volatilities[j] * correlationMatrix[i][j];
    }
  }

  return Math.sqrt(variance);
}

/**
 * Optimize position sizes to hit target portfolio volatility
 * Uses iterative scaling
 */
export function optimizeForTargetVolatility(
  inputs: SizingInput[],
  correlationMatrix: number[][],
  config: VolatilityTargetConfig = DEFAULT_VOL_TARGET_CONFIG,
  maxIterations: number = 10
): PositionSize[] {
  // Start with inverse-vol weighted positions
  let sizes = inputs.map((input) => 
    calculateVolTargetSize(input.currentVolatility, config)
  );
  const volatilities = inputs.map((input) => input.currentVolatility);

  // Iteratively scale to hit target
  for (let iter = 0; iter < maxIterations; iter++) {
    const currentPortVol = calculatePortfolioVolatility(sizes, volatilities, correlationMatrix);
    
    if (Math.abs(currentPortVol - config.targetVolatility) < 0.001) {
      break; // Close enough
    }

    // Scale all positions proportionally
    const scaleFactor = config.targetVolatility / currentPortVol;
    sizes = sizes.map((s) => Math.min(s * scaleFactor, config.maxLeverage / inputs.length));
  }

  // Build results
  return inputs.map((input, i) => ({
    symbol: input.symbol,
    rawSize: sizes[i],
    adjustedSize: sizes[i],
    method: "vol_target",
    adjustments: {
      drawdownMultiplier: 1.0,
      regimeMultiplier: 1.0,
      capApplied: sizes[i] === config.maxLeverage / inputs.length,
    },
  }));
}

/**
 * Calculate size adjustment for regime
 */
export function getRegimeMultiplier(regime?: "risk_on" | "risk_off" | "chop"): number {
  switch (regime) {
    case "risk_on":
      return 1.0;     // Full size
    case "chop":
      return 0.5;     // Half size in choppy markets
    case "risk_off":
      return 0.25;    // Quarter size in risk-off
    default:
      return 1.0;     // Unknown regime, full size
  }
}
