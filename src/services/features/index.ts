/**
 * Feature Engineering Service
 * 
 * Computes technical features from candle data for ML training.
 */

import { FEATURE_WINDOWS } from "@/lib/constants";
import type { OHLCVCandle, FeatureSet } from "@/types";

/**
 * Calculate simple return
 */
export function calculateReturn(closes: number[], period: number): number | null {
  if (closes.length < period + 1) return null;
  const current = closes[closes.length - 1];
  const past = closes[closes.length - 1 - period];
  return (current - past) / past;
}

/**
 * Calculate rolling standard deviation of returns
 */
export function calculateVolatility(closes: number[], window: number): number | null {
  if (closes.length < window + 1) return null;

  const returns: number[] = [];
  for (let i = closes.length - window; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance);
}

/**
 * Calculate RSI (Relative Strength Index)
 */
export function calculateRSI(closes: number[], period: number = 14): number | null {
  if (closes.length < period + 1) return null;

  let gains = 0;
  let losses = 0;

  // Calculate initial average gain/loss
  for (let i = closes.length - period; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/**
 * Calculate Simple Moving Average
 */
export function calculateSMA(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

/**
 * Calculate Average True Range
 */
export function calculateATR(
  candles: OHLCVCandle[],
  period: number = 14
): number | null {
  if (candles.length < period + 1) return null;

  const trueRanges: number[] = [];

  for (let i = candles.length - period; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevClose = candles[i - 1].close;

    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trueRanges.push(tr);
  }

  return trueRanges.reduce((a, b) => a + b, 0) / period;
}

/**
 * Calculate volume z-score
 */
export function calculateVolumeZScore(volumes: number[], window: number): number | null {
  if (volumes.length < window) return null;

  const slice = volumes.slice(-window);
  const current = slice[slice.length - 1];
  const mean = slice.reduce((a, b) => a + b, 0) / window;
  const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / window;
  const std = Math.sqrt(variance);

  if (std === 0) return 0;
  return (current - mean) / std;
}

/**
 * Compute all features for a single point in time
 * Requires sufficient historical data
 */
export function computeFeatures(candles: OHLCVCandle[]): FeatureSet | null {
  // Need at least 50 candles for all features
  const minRequired = Math.max(
    FEATURE_WINDOWS.MA_SLOW,
    FEATURE_WINDOWS.VOLATILITY,
    ...FEATURE_WINDOWS.RETURNS
  ) + 1;

  if (candles.length < minRequired) return null;

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const ret_1 = calculateReturn(closes, 1);
  const ret_5 = calculateReturn(closes, 5);
  const ret_20 = calculateReturn(closes, 20);
  const vol_20 = calculateVolatility(closes, FEATURE_WINDOWS.VOLATILITY);
  const rsi_14 = calculateRSI(closes, FEATURE_WINDOWS.RSI);
  const ma_10 = calculateSMA(closes, FEATURE_WINDOWS.MA_FAST);
  const ma_50 = calculateSMA(closes, FEATURE_WINDOWS.MA_SLOW);
  const atr_14 = calculateATR(candles, FEATURE_WINDOWS.ATR);
  const volume_z = calculateVolumeZScore(volumes, FEATURE_WINDOWS.VOLUME_Z);

  // Return null if any feature couldn't be computed
  if (
    ret_1 === null ||
    ret_5 === null ||
    ret_20 === null ||
    vol_20 === null ||
    rsi_14 === null ||
    ma_10 === null ||
    ma_50 === null ||
    atr_14 === null ||
    volume_z === null
  ) {
    return null;
  }

  return {
    ret_1,
    ret_5,
    ret_20,
    vol_20,
    rsi_14,
    ma_10,
    ma_50,
    atr_14,
    volume_z,
  };
}

/**
 * Compute features for all valid points in the dataset
 * Returns array of { timestamp, features } pairs
 */
export function computeAllFeatures(
  candles: OHLCVCandle[]
): { timestamp: Date; features: FeatureSet }[] {
  const results: { timestamp: Date; features: FeatureSet }[] = [];

  const minRequired = Math.max(
    FEATURE_WINDOWS.MA_SLOW,
    FEATURE_WINDOWS.VOLATILITY,
    ...FEATURE_WINDOWS.RETURNS
  ) + 1;

  for (let i = minRequired; i <= candles.length; i++) {
    const slice = candles.slice(0, i);
    const features = computeFeatures(slice);

    if (features) {
      results.push({
        timestamp: slice[slice.length - 1].timestamp,
        features,
      });
    }
  }

  return results;
}
