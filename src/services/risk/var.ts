/**
 * Value at Risk (VaR) and Conditional VaR (CVaR)
 * 
 * Implements both Historical and Parametric VaR methods.
 */

import type { VaRResult, VaRBacktest } from "./types";

/**
 * Calculate Historical VaR
 * 
 * Simply sorts historical returns and finds the percentile.
 * VaR is the loss at the given confidence level.
 */
export function calculateHistoricalVaR(
  returns: number[],
  confidenceLevel: number = 0.95
): number {
  if (returns.length === 0) return 0;

  // Sort returns ascending (worst to best)
  const sorted = [...returns].sort((a, b) => a - b);

  // Find the index for the given percentile
  const index = Math.floor(returns.length * (1 - confidenceLevel));
  
  // VaR is the negative of the return at this percentile
  // (we report as positive number representing potential loss)
  return -sorted[index];
}

/**
 * Calculate Conditional VaR (Expected Shortfall)
 * 
 * Average of all returns worse than VaR.
 * This is more conservative than VaR.
 */
export function calculateCVaR(
  returns: number[],
  confidenceLevel: number = 0.95
): number {
  if (returns.length === 0) return 0;

  const sorted = [...returns].sort((a, b) => a - b);
  const cutoffIndex = Math.floor(returns.length * (1 - confidenceLevel));

  if (cutoffIndex === 0) return -sorted[0];

  // Average of worst returns
  const tailReturns = sorted.slice(0, cutoffIndex);
  const avgTailReturn = tailReturns.reduce((a, b) => a + b, 0) / tailReturns.length;

  return -avgTailReturn;
}

/**
 * Calculate Parametric VaR (assumes normal distribution)
 * 
 * VaR = -μ + σ * z_α
 * where z_α is the standard normal quantile
 */
export function calculateParametricVaR(
  returns: number[],
  confidenceLevel: number = 0.95
): number {
  if (returns.length < 2) return 0;

  // Calculate mean and std
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  const std = Math.sqrt(variance);

  // Z-scores for common confidence levels
  const zScores: Record<number, number> = {
    0.90: 1.282,
    0.95: 1.645,
    0.99: 2.326,
  };

  const z = zScores[confidenceLevel] || 1.645;

  // VaR = negative mean + z * std
  return -mean + z * std;
}

/**
 * Calculate full VaR result with multiple methods and confidence levels
 */
export function calculateVaR(
  returns: number[],
  timestamp: Date,
  method: "historical" | "parametric" = "historical"
): VaRResult {
  const calcFn = method === "historical" ? calculateHistoricalVaR : calculateParametricVaR;
  const cvarFn = calculateCVaR;

  return {
    timestamp,
    var95: calcFn(returns, 0.95),
    var99: calcFn(returns, 0.99),
    cvar95: cvarFn(returns, 0.95),
    cvar99: cvarFn(returns, 0.99),
    method,
  };
}

/**
 * Calculate rolling VaR
 */
export function calculateRollingVaR(
  returns: number[],
  timestamps: Date[],
  windowSize: number = 252, // ~1 year of daily or ~10.5 days of hourly
  method: "historical" | "parametric" = "historical"
): VaRResult[] {
  const results: VaRResult[] = [];

  for (let i = windowSize; i < returns.length; i++) {
    const windowReturns = returns.slice(i - windowSize, i);
    const result = calculateVaR(windowReturns, timestamps[i], method);
    results.push(result);
  }

  return results;
}

/**
 * Backtest VaR model
 * 
 * Counts exceptions (times actual loss exceeded VaR).
 * For 95% VaR, we expect ~5% exceptions.
 */
export function backtestVaR(
  varResults: VaRResult[],
  actualReturns: number[]
): VaRBacktest {
  if (varResults.length === 0 || actualReturns.length === 0) {
    return {
      var95Exceptions: 0,
      var99Exceptions: 0,
      expectedRate95: 0.05,
      expectedRate99: 0.01,
      actualRate95: 0,
      actualRate99: 0,
      testPassed: true,
    };
  }

  let var95Exceptions = 0;
  let var99Exceptions = 0;
  let validCount = 0;

  // Compare VaR forecast to next-day actual return
  for (let i = 0; i < varResults.length && i < actualReturns.length - 1; i++) {
    const var95 = varResults[i].var95;
    const var99 = varResults[i].var99;
    const actualLoss = -actualReturns[i + 1]; // Negative return = loss

    if (actualLoss > var95) {
      var95Exceptions++;
    }
    if (actualLoss > var99) {
      var99Exceptions++;
    }
    validCount++;
  }

  const actualRate95 = validCount > 0 ? var95Exceptions / validCount : 0;
  const actualRate99 = validCount > 0 ? var99Exceptions / validCount : 0;

  // Kupiec test (simplified): exception rate should be close to expected
  // Allow 50% deviation from expected
  const testPassed95 = actualRate95 <= 0.075 && actualRate95 >= 0.025;
  const testPassed99 = actualRate99 <= 0.015 && actualRate99 >= 0.005;

  return {
    var95Exceptions,
    var99Exceptions,
    expectedRate95: 0.05,
    expectedRate99: 0.01,
    actualRate95,
    actualRate99,
    testPassed: testPassed95 || testPassed99, // Pass if at least one is reasonable
  };
}

/**
 * Scale VaR to different time horizons
 * Uses square root of time rule
 */
export function scaleVaR(
  var1Day: number,
  targetDays: number
): number {
  return var1Day * Math.sqrt(targetDays);
}

/**
 * Convert VaR percentage to dollar amount
 */
export function varToDollar(
  varPercent: number,
  portfolioValue: number
): number {
  return varPercent * portfolioValue;
}

/**
 * Format VaR result for display
 */
export function formatVaRResult(
  result: VaRResult,
  portfolioValue?: number
): Record<string, string> {
  const output: Record<string, string> = {
    "VaR (95%)": `${(result.var95 * 100).toFixed(2)}%`,
    "VaR (99%)": `${(result.var99 * 100).toFixed(2)}%`,
    "CVaR (95%)": `${(result.cvar95 * 100).toFixed(2)}%`,
    "CVaR (99%)": `${(result.cvar99 * 100).toFixed(2)}%`,
    "Method": result.method,
  };

  if (portfolioValue) {
    output["VaR (95%) $"] = `$${varToDollar(result.var95, portfolioValue).toFixed(2)}`;
    output["VaR (99%) $"] = `$${varToDollar(result.var99, portfolioValue).toFixed(2)}`;
  }

  return output;
}
