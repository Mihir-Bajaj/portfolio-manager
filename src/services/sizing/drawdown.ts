/**
 * Drawdown-Based De-Risking
 * 
 * Automatically reduce position sizes when portfolio experiences drawdowns.
 * This is a risk management overlay on top of base sizing.
 */

import type { DrawdownConfig } from "./types";
import { DEFAULT_DRAWDOWN_CONFIG } from "./types";

/**
 * Calculate the drawdown multiplier based on current drawdown
 * 
 * @param currentDrawdown - Current drawdown as fraction (e.g., 0.15 = 15% drawdown)
 * @param config - Drawdown configuration
 * @returns Multiplier to apply to position size (0-1)
 */
export function calculateDrawdownMultiplier(
  currentDrawdown: number,
  config: DrawdownConfig = DEFAULT_DRAWDOWN_CONFIG
): number {
  // No drawdown = full size
  if (currentDrawdown <= 0) {
    return 1.0;
  }

  // Max drawdown = exit all
  if (currentDrawdown >= config.thresholdMax) {
    return 0;
  }

  // Second threshold
  if (currentDrawdown >= config.threshold2) {
    // Linear interpolation to 0 at max threshold
    const progress = (currentDrawdown - config.threshold2) / (config.thresholdMax - config.threshold2);
    return config.reduction2 * (1 - progress);
  }

  // First threshold
  if (currentDrawdown >= config.threshold1) {
    // Linear interpolation from reduction1 to reduction2
    const progress = (currentDrawdown - config.threshold1) / (config.threshold2 - config.threshold1);
    return config.reduction1 + (config.reduction2 - config.reduction1) * progress;
  }

  // Below first threshold, linear reduction from 1.0 to reduction1
  const progress = currentDrawdown / config.threshold1;
  return 1.0 + (config.reduction1 - 1.0) * progress;
}

/**
 * Calculate current drawdown from equity curve
 */
export function calculateCurrentDrawdown(equityCurve: number[]): number {
  if (equityCurve.length === 0) return 0;

  let peak = equityCurve[0];
  let maxDrawdown = 0;
  let currentDrawdown = 0;

  for (const equity of equityCurve) {
    peak = Math.max(peak, equity);
    currentDrawdown = (peak - equity) / peak;
    maxDrawdown = Math.max(maxDrawdown, currentDrawdown);
  }

  return currentDrawdown;
}

/**
 * Get the current risk status based on drawdown
 */
export function getDrawdownRiskStatus(
  currentDrawdown: number,
  config: DrawdownConfig = DEFAULT_DRAWDOWN_CONFIG
): {
  status: "normal" | "caution" | "warning" | "critical" | "stopped";
  multiplier: number;
  message: string;
} {
  const multiplier = calculateDrawdownMultiplier(currentDrawdown, config);

  if (currentDrawdown >= config.thresholdMax) {
    return {
      status: "stopped",
      multiplier: 0,
      message: `Drawdown ${(currentDrawdown * 100).toFixed(1)}% exceeds max threshold. All positions closed.`,
    };
  }

  if (currentDrawdown >= config.threshold2) {
    return {
      status: "critical",
      multiplier,
      message: `Critical drawdown ${(currentDrawdown * 100).toFixed(1)}%. Position size reduced to ${(multiplier * 100).toFixed(0)}%.`,
    };
  }

  if (currentDrawdown >= config.threshold1) {
    return {
      status: "warning",
      multiplier,
      message: `Warning: Drawdown ${(currentDrawdown * 100).toFixed(1)}%. Position size reduced to ${(multiplier * 100).toFixed(0)}%.`,
    };
  }

  if (currentDrawdown > 0.05) {
    return {
      status: "caution",
      multiplier,
      message: `Minor drawdown ${(currentDrawdown * 100).toFixed(1)}%. Slight size reduction applied.`,
    };
  }

  return {
    status: "normal",
    multiplier: 1.0,
    message: "No significant drawdown. Normal position sizing.",
  };
}

/**
 * Simulate drawdown-based sizing over an equity curve
 */
export function simulateDrawdownSizing(
  equityCurve: number[],
  baseSize: number,
  config: DrawdownConfig = DEFAULT_DRAWDOWN_CONFIG
): { equity: number; size: number; drawdown: number; multiplier: number }[] {
  const results: ReturnType<typeof simulateDrawdownSizing> = [];
  let peak = equityCurve[0];

  for (const equity of equityCurve) {
    peak = Math.max(peak, equity);
    const drawdown = (peak - equity) / peak;
    const multiplier = calculateDrawdownMultiplier(drawdown, config);

    results.push({
      equity,
      size: baseSize * multiplier,
      drawdown,
      multiplier,
    });
  }

  return results;
}
