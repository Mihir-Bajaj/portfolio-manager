/**
 * Data Validation Service
 * 
 * Validates candle data for integrity issues:
 * - Monotonic timestamps
 * - No duplicates
 * - Gap detection
 * - OHLC sanity
 * - Outlier detection
 */

import { VALIDATION, TIMEFRAME_MS, type Timeframe } from "@/lib/constants";
import type { OHLCVCandle, ValidationError } from "@/types";

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

export interface CandleValidationResult {
  candle: OHLCVCandle;
  isValid: boolean;
  isSynthetic: boolean;
  errors: ValidationError[];
}

/**
 * Validate a single candle for OHLC sanity
 */
export function validateOHLC(candle: OHLCVCandle): ValidationError[] {
  const errors: ValidationError[] = [];

  // Check: low <= open <= high
  if (candle.open < candle.low || candle.open > candle.high) {
    errors.push({
      type: "ohlc_sanity",
      message: `Open (${candle.open}) outside low-high range [${candle.low}, ${candle.high}]`,
      severity: "error",
    });
  }

  // Check: low <= close <= high
  if (candle.close < candle.low || candle.close > candle.high) {
    errors.push({
      type: "ohlc_sanity",
      message: `Close (${candle.close}) outside low-high range [${candle.low}, ${candle.high}]`,
      severity: "error",
    });
  }

  // Check: low <= high
  if (candle.low > candle.high) {
    errors.push({
      type: "ohlc_sanity",
      message: `Low (${candle.low}) > High (${candle.high})`,
      severity: "error",
    });
  }

  // Check: positive values
  if (candle.open <= 0 || candle.high <= 0 || candle.low <= 0 || candle.close <= 0) {
    errors.push({
      type: "ohlc_sanity",
      message: "OHLC values must be positive",
      severity: "error",
    });
  }

  // Check: volume non-negative
  if (candle.volume < 0) {
    errors.push({
      type: "ohlc_sanity",
      message: "Volume cannot be negative",
      severity: "error",
    });
  }

  return errors;
}

/**
 * Check for outlier returns (single-bar moves that are suspiciously large)
 */
export function checkOutlierReturn(
  currentCandle: OHLCVCandle,
  previousCandle: OHLCVCandle,
  allReturns: number[]
): ValidationError | null {
  const returnPct = (currentCandle.close - previousCandle.close) / previousCandle.close;

  // Check absolute move
  if (Math.abs(returnPct) > VALIDATION.MAX_SINGLE_BAR_MOVE) {
    return {
      type: "outlier",
      message: `Extreme return: ${(returnPct * 100).toFixed(2)}% exceeds ${VALIDATION.MAX_SINGLE_BAR_MOVE * 100}% threshold`,
      severity: "warning",
    };
  }

  // Check z-score if we have enough data
  if (allReturns.length >= 20) {
    const mean = allReturns.reduce((a, b) => a + b, 0) / allReturns.length;
    const variance = allReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / allReturns.length;
    const std = Math.sqrt(variance);

    if (std > 0) {
      const zScore = Math.abs((returnPct - mean) / std);
      if (zScore > VALIDATION.MAX_RETURN_ZSCORE) {
        return {
          type: "outlier",
          message: `Return z-score ${zScore.toFixed(2)} exceeds threshold ${VALIDATION.MAX_RETURN_ZSCORE}`,
          severity: "warning",
        };
      }
    }
  }

  return null;
}

/**
 * Detect gaps in candle data
 */
export function detectGaps(
  candles: OHLCVCandle[],
  timeframe: Timeframe
): { gapStart: Date; gapEnd: Date; expectedCandles: number }[] {
  const gaps: { gapStart: Date; gapEnd: Date; expectedCandles: number }[] = [];
  const expectedInterval = TIMEFRAME_MS[timeframe];
  const tolerance = expectedInterval * VALIDATION.GAP_TOLERANCE_FACTOR;

  for (let i = 1; i < candles.length; i++) {
    const timeDiff = candles[i].timestamp.getTime() - candles[i - 1].timestamp.getTime();

    if (timeDiff > tolerance) {
      const expectedCandles = Math.floor(timeDiff / expectedInterval) - 1;
      gaps.push({
        gapStart: candles[i - 1].timestamp,
        gapEnd: candles[i].timestamp,
        expectedCandles,
      });
    }
  }

  return gaps;
}

/**
 * Check for duplicate timestamps
 */
export function findDuplicates(candles: OHLCVCandle[]): Date[] {
  const seen = new Set<number>();
  const duplicates: Date[] = [];

  for (const candle of candles) {
    const ts = candle.timestamp.getTime();
    if (seen.has(ts)) {
      duplicates.push(candle.timestamp);
    } else {
      seen.add(ts);
    }
  }

  return duplicates;
}

/**
 * Check for monotonic timestamps (no time travel)
 */
export function checkMonotonicTimestamps(candles: OHLCVCandle[]): ValidationError[] {
  const errors: ValidationError[] = [];

  for (let i = 1; i < candles.length; i++) {
    if (candles[i].timestamp <= candles[i - 1].timestamp) {
      errors.push({
        type: "timestamp",
        message: `Non-monotonic timestamp at index ${i}: ${candles[i].timestamp.toISOString()} <= ${candles[i - 1].timestamp.toISOString()}`,
        severity: "error",
      });
    }
  }

  return errors;
}

/**
 * Fill gaps with synthetic candles (forward-fill close)
 */
export function fillGaps(
  candles: OHLCVCandle[],
  timeframe: Timeframe
): { filled: OHLCVCandle[]; syntheticCount: number } {
  if (candles.length === 0) return { filled: [], syntheticCount: 0 };

  const filled: OHLCVCandle[] = [];
  const intervalMs = TIMEFRAME_MS[timeframe];
  let syntheticCount = 0;

  for (let i = 0; i < candles.length; i++) {
    if (i > 0) {
      const expectedTime = candles[i - 1].timestamp.getTime() + intervalMs;
      let currentTime = expectedTime;

      // Fill any gaps with synthetic candles
      while (currentTime < candles[i].timestamp.getTime()) {
        const lastCandle = filled[filled.length - 1];
        filled.push({
          timestamp: new Date(currentTime),
          open: lastCandle.close,
          high: lastCandle.close,
          low: lastCandle.close,
          close: lastCandle.close,
          volume: 0,
        });
        syntheticCount++;
        currentTime += intervalMs;
      }
    }

    filled.push(candles[i]);
  }

  return { filled, syntheticCount };
}

/**
 * Run full validation on a candle dataset
 */
export function validateCandles(
  candles: OHLCVCandle[],
  timeframe: Timeframe
): {
  results: CandleValidationResult[];
  summary: {
    totalCandles: number;
    validCount: number;
    invalidCount: number;
    gapCount: number;
    duplicateCount: number;
    outlierCount: number;
  };
} {
  const results: CandleValidationResult[] = [];
  const returns: number[] = [];
  let invalidCount = 0;
  let outlierCount = 0;

  // Check monotonic timestamps
  const timestampErrors = checkMonotonicTimestamps(candles);

  // Check duplicates
  const duplicates = findDuplicates(candles);
  const duplicateSet = new Set(duplicates.map((d) => d.getTime()));

  // Check gaps
  const gaps = detectGaps(candles, timeframe);

  // Validate each candle
  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    const errors: ValidationError[] = [];

    // OHLC sanity
    errors.push(...validateOHLC(candle));

    // Duplicate check
    if (duplicateSet.has(candle.timestamp.getTime())) {
      errors.push({
        type: "duplicate",
        message: `Duplicate timestamp: ${candle.timestamp.toISOString()}`,
        severity: "error",
      });
    }

    // Outlier check
    if (i > 0) {
      const returnPct = (candle.close - candles[i - 1].close) / candles[i - 1].close;
      returns.push(returnPct);

      const outlierError = checkOutlierReturn(candle, candles[i - 1], returns);
      if (outlierError) {
        errors.push(outlierError);
        outlierCount++;
      }
    }

    const isValid = errors.filter((e) => e.severity === "error").length === 0;
    if (!isValid) invalidCount++;

    results.push({
      candle,
      isValid,
      isSynthetic: false,
      errors,
    });
  }

  return {
    results,
    summary: {
      totalCandles: candles.length,
      validCount: candles.length - invalidCount,
      invalidCount,
      gapCount: gaps.length,
      duplicateCount: duplicates.length,
      outlierCount,
    },
  };
}
