/**
 * Candle Data Repository
 * 
 * Handles all database operations for candle data.
 */

import prisma from "@/lib/prisma";
import type { OHLCVCandle, ValidationError } from "@/types";
import { validateCandles, fillGaps, type CandleValidationResult } from "./validator";
import type { Timeframe } from "@/lib/constants";

export interface SaveCandlesResult {
  saved: number;
  skipped: number;
  invalid: number;
  synthetic: number;
}

/**
 * Save candles to database with validation
 */
export async function saveCandles(
  symbol: string,
  timeframe: Timeframe,
  candles: OHLCVCandle[],
  options: {
    fillGaps?: boolean;
    skipInvalid?: boolean;
  } = {}
): Promise<SaveCandlesResult> {
  const { fillGaps: shouldFillGaps = true, skipInvalid = false } = options;

  // Validate candles
  const { results } = validateCandles(candles, timeframe);

  // Optionally fill gaps
  let processedCandles = candles;
  let syntheticCount = 0;

  if (shouldFillGaps) {
    const filled = fillGaps(candles, timeframe);
    processedCandles = filled.filled;
    syntheticCount = filled.syntheticCount;
  }

  // Build validation result map
  const validationMap = new Map<number, CandleValidationResult>();
  for (const result of results) {
    validationMap.set(result.candle.timestamp.getTime(), result);
  }

  let saved = 0;
  let skipped = 0;
  let invalid = 0;

  // Use transaction for atomicity
  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < processedCandles.length; i++) {
      const candle = processedCandles[i];
      const validation = validationMap.get(candle.timestamp.getTime());
      const isSynthetic = !validationMap.has(candle.timestamp.getTime()); // not in original = synthetic

      const isValid = validation?.isValid ?? true;
      const errors = validation?.errors ?? [];

      // Skip invalid candles if option is set
      if (skipInvalid && !isValid) {
        skipped++;
        invalid++;
        continue;
      }

      if (!isValid) invalid++;

      // Upsert candle
      await tx.candle.upsert({
        where: {
          symbol_timeframe_timestamp: {
            symbol,
            timeframe,
            timestamp: candle.timestamp,
          },
        },
        create: {
          symbol,
          timeframe,
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
          isValid,
          isSynthetic,
          validationErrors: errors.length > 0 ? JSON.stringify(errors) : null,
        },
        update: {
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
          isValid,
          isSynthetic,
          validationErrors: errors.length > 0 ? JSON.stringify(errors) : null,
        },
      });

      saved++;
    }
  });

  return {
    saved,
    skipped,
    invalid,
    synthetic: syntheticCount,
  };
}

/**
 * Get candles from database
 */
export async function getCandles(
  symbol: string,
  timeframe: string,
  options: {
    startTime?: Date;
    endTime?: Date;
    validOnly?: boolean;
    limit?: number;
  } = {}
): Promise<OHLCVCandle[]> {
  const { startTime, endTime, validOnly = false, limit } = options;

  const where: {
    symbol: string;
    timeframe: string;
    timestamp?: { gte?: Date; lte?: Date };
    isValid?: boolean;
  } = {
    symbol,
    timeframe,
  };

  if (startTime || endTime) {
    where.timestamp = {};
    if (startTime) where.timestamp.gte = startTime;
    if (endTime) where.timestamp.lte = endTime;
  }

  if (validOnly) {
    where.isValid = true;
  }

  const candles = await prisma.candle.findMany({
    where,
    orderBy: { timestamp: "asc" },
    take: limit,
  });

  return candles.map((c) => ({
    timestamp: c.timestamp,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }));
}

/**
 * Get latest candle timestamp
 */
export async function getLatestCandleTime(
  symbol: string,
  timeframe: string
): Promise<Date | null> {
  const latest = await prisma.candle.findFirst({
    where: { symbol, timeframe },
    orderBy: { timestamp: "desc" },
    select: { timestamp: true },
  });

  return latest?.timestamp ?? null;
}

/**
 * Get candle count
 */
export async function getCandleCount(
  symbol: string,
  timeframe: string,
  options: {
    startTime?: Date;
    endTime?: Date;
    validOnly?: boolean;
  } = {}
): Promise<number> {
  const { startTime, endTime, validOnly = false } = options;

  const where: {
    symbol: string;
    timeframe: string;
    timestamp?: { gte?: Date; lte?: Date };
    isValid?: boolean;
  } = {
    symbol,
    timeframe,
  };

  if (startTime || endTime) {
    where.timestamp = {};
    if (startTime) where.timestamp.gte = startTime;
    if (endTime) where.timestamp.lte = endTime;
  }

  if (validOnly) {
    where.isValid = true;
  }

  return prisma.candle.count({ where });
}

/**
 * Delete candles in a time range
 */
export async function deleteCandles(
  symbol: string,
  timeframe: string,
  startTime?: Date,
  endTime?: Date
): Promise<number> {
  const where: {
    symbol: string;
    timeframe: string;
    timestamp?: { gte?: Date; lte?: Date };
  } = {
    symbol,
    timeframe,
  };

  if (startTime || endTime) {
    where.timestamp = {};
    if (startTime) where.timestamp.gte = startTime;
    if (endTime) where.timestamp.lte = endTime;
  }

  const result = await prisma.candle.deleteMany({ where });
  return result.count;
}
