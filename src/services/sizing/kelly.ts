/**
 * Kelly Criterion Position Sizing
 * 
 * The Kelly criterion determines optimal bet size to maximize long-term growth.
 * 
 * Formula: f* = (p * b - q) / b
 * Where:
 *   f* = fraction of bankroll to bet
 *   p = probability of winning
 *   q = probability of losing (1 - p)
 *   b = ratio of amount won to amount lost (win/loss ratio)
 * 
 * In practice, we use half-Kelly or less to reduce volatility.
 */

import type { KellyConfig, SizingInput } from "./types";
import { DEFAULT_KELLY_CONFIG } from "./types";

/**
 * Calculate Kelly criterion position size
 * 
 * @param winRate - Probability of winning (0-1)
 * @param avgWin - Average winning return (e.g., 0.05 = 5%)
 * @param avgLoss - Average losing return as positive number (e.g., 0.03 = 3%)
 * @param config - Kelly configuration
 * @returns Optimal position size as fraction of portfolio (0-1)
 */
export function calculateKellySize(
  winRate: number,
  avgWin: number,
  avgLoss: number,
  config: KellyConfig = DEFAULT_KELLY_CONFIG
): number {
  // Validate inputs
  if (winRate <= 0 || winRate >= 1) {
    return 0;
  }
  if (avgWin <= 0 || avgLoss <= 0) {
    return 0;
  }

  const p = winRate;
  const q = 1 - winRate;
  const b = avgWin / avgLoss; // Win/loss ratio

  // Kelly formula: f* = (p * b - q) / b
  let kellyFraction = (p * b - q) / b;

  // If Kelly is negative, no edge - don't bet
  if (kellyFraction <= 0) {
    return 0;
  }

  // Check minimum edge
  const edge = p * avgWin - q * avgLoss; // Expected value per trade
  if (edge < config.minEdge) {
    return 0;
  }

  // Apply half-Kelly if configured
  if (config.halfKelly) {
    kellyFraction = kellyFraction / 2;
  }

  // Apply position cap
  kellyFraction = Math.min(kellyFraction, config.maxPosition);

  return kellyFraction;
}

/**
 * Calculate expected growth rate (Kelly criterion objective)
 * 
 * G = p * log(1 + b*f) + q * log(1 - f)
 * Where f is the fraction bet
 */
export function calculateExpectedGrowthRate(
  winRate: number,
  avgWin: number,
  avgLoss: number,
  betFraction: number
): number {
  if (betFraction <= 0 || betFraction >= 1) {
    return 0;
  }

  const p = winRate;
  const q = 1 - winRate;
  const b = avgWin / avgLoss;

  // G = p * log(1 + b*f) + q * log(1 - f)
  const growth = p * Math.log(1 + b * betFraction) + q * Math.log(1 - betFraction);
  
  return growth;
}

/**
 * Calculate edge (expected value) of a trade
 */
export function calculateEdge(
  winRate: number,
  avgWin: number,
  avgLoss: number
): number {
  return winRate * avgWin - (1 - winRate) * avgLoss;
}

/**
 * Get Kelly sizing from backtest results
 */
export function calculateKellyFromTrades(
  trades: { pnl: number }[],
  config: KellyConfig = DEFAULT_KELLY_CONFIG
): {
  kellySize: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  edge: number;
} {
  if (trades.length === 0) {
    return { kellySize: 0, winRate: 0, avgWin: 0, avgLoss: 0, edge: 0 };
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);

  const winRate = wins.length / trades.length;
  const avgWin = wins.length > 0 
    ? wins.reduce((sum, t) => sum + t.pnl, 0) / wins.length 
    : 0;
  const avgLoss = losses.length > 0 
    ? Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0) / losses.length)
    : 0;

  const kellySize = calculateKellySize(winRate, avgWin, avgLoss, config);
  const edge = calculateEdge(winRate, avgWin, avgLoss);

  return {
    kellySize,
    winRate,
    avgWin,
    avgLoss,
    edge,
  };
}

/**
 * Calculate fractional Kelly sizes
 * Returns sizes for different Kelly fractions (0.25, 0.5, 0.75, 1.0)
 */
export function calculateKellyFractions(
  winRate: number,
  avgWin: number,
  avgLoss: number,
  maxPosition: number = 0.25
): { fraction: number; size: number; expectedGrowth: number }[] {
  const fractions = [0.25, 0.5, 0.75, 1.0];
  const results: ReturnType<typeof calculateKellyFractions> = [];

  // Calculate full Kelly
  const fullKelly = calculateKellySize(winRate, avgWin, avgLoss, {
    halfKelly: false,
    maxPosition: 1.0,
    minEdge: 0,
  });

  for (const frac of fractions) {
    const size = Math.min(fullKelly * frac, maxPosition);
    const growth = calculateExpectedGrowthRate(winRate, avgWin, avgLoss, size);

    results.push({
      fraction: frac,
      size,
      expectedGrowth: growth,
    });
  }

  return results;
}

/**
 * Get sizing recommendation based on confidence
 */
export function adjustKellyForConfidence(
  baseKellySize: number,
  confidence: number,  // 0-1, from ML model or backtest
  minConfidence: number = 0.5
): number {
  if (confidence < minConfidence) {
    return 0; // Not confident enough
  }

  // Scale linearly from minConfidence to 1.0
  const confidenceMultiplier = (confidence - minConfidence) / (1 - minConfidence);
  
  return baseKellySize * confidenceMultiplier;
}
