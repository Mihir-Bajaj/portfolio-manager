/**
 * Data Health Tracking Service
 * 
 * Monitors data quality metrics and stores snapshots for dashboard display.
 */

import prisma from "@/lib/prisma";
import { TIMEFRAME_MS, type Timeframe } from "@/lib/constants";
import type { DataHealthReport } from "@/types";

/**
 * Calculate data coverage percentage for a time period
 */
export function calculateCoverage(
  actualCount: number,
  startTime: Date,
  endTime: Date,
  timeframe: Timeframe
): number {
  const intervalMs = TIMEFRAME_MS[timeframe];
  const expectedCount = Math.floor((endTime.getTime() - startTime.getTime()) / intervalMs);
  
  if (expectedCount <= 0) return 100;
  return Math.min(100, (actualCount / expectedCount) * 100);
}

/**
 * Get data health report for a symbol/timeframe
 */
export async function getDataHealth(
  symbol: string,
  timeframe: string,
  periodDays: number = 30
): Promise<DataHealthReport> {
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - periodDays * 24 * 60 * 60 * 1000);

  // Count candles in period
  const totalCount = await prisma.candle.count({
    where: {
      symbol,
      timeframe,
      timestamp: { gte: startTime, lte: endTime },
    },
  });

  // Count invalid candles
  const invalidCount = await prisma.candle.count({
    where: {
      symbol,
      timeframe,
      timestamp: { gte: startTime, lte: endTime },
      isValid: false,
    },
  });

  // Count synthetic candles
  const syntheticCount = await prisma.candle.count({
    where: {
      symbol,
      timeframe,
      timestamp: { gte: startTime, lte: endTime },
      isSynthetic: true,
    },
  });

  // Get gap count by looking at validation errors
  const candlesWithGaps = await prisma.candle.findMany({
    where: {
      symbol,
      timeframe,
      timestamp: { gte: startTime, lte: endTime },
      validationErrors: { not: null },
    },
    select: { validationErrors: true },
  });

  let gapCount = 0;
  for (const candle of candlesWithGaps) {
    if (candle.validationErrors) {
      try {
        const errors = JSON.parse(candle.validationErrors);
        if (Array.isArray(errors) && errors.some((e: { type: string }) => e.type === "gap")) {
          gapCount++;
        }
      } catch {
        // Ignore parse errors
      }
    }
  }

  // Get last error
  const lastInvalidCandle = await prisma.candle.findFirst({
    where: {
      symbol,
      timeframe,
      isValid: false,
      validationErrors: { not: null },
    },
    orderBy: { timestamp: "desc" },
    select: { validationErrors: true, timestamp: true },
  });

  let lastError: string | undefined;
  let lastErrorAt: Date | undefined;
  if (lastInvalidCandle?.validationErrors) {
    try {
      const errors = JSON.parse(lastInvalidCandle.validationErrors);
      if (Array.isArray(errors) && errors.length > 0) {
        lastError = errors[0].message;
        lastErrorAt = lastInvalidCandle.timestamp;
      }
    } catch {
      // Ignore parse errors
    }
  }

  // Calculate coverage
  const coveragePct = calculateCoverage(
    totalCount,
    startTime,
    endTime,
    timeframe as Timeframe
  );

  return {
    symbol,
    timeframe,
    coveragePct,
    gapCount,
    invalidCount,
    syntheticCount,
    lastError,
    lastErrorAt,
  };
}

/**
 * Store a data health snapshot
 */
export async function saveDataHealthSnapshot(
  symbol: string,
  timeframe: string,
  periodDays: number = 30
) {
  const health = await getDataHealth(symbol, timeframe, periodDays);
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - periodDays * 24 * 60 * 60 * 1000);

  return prisma.dataHealthSnapshot.create({
    data: {
      symbol,
      timeframe,
      coveragePct: health.coveragePct,
      gapCount: health.gapCount,
      invalidCount: health.invalidCount,
      syntheticCount: health.syntheticCount,
      periodStart: startTime,
      periodEnd: endTime,
      lastError: health.lastError,
      lastErrorAt: health.lastErrorAt,
    },
  });
}

/**
 * Get latest health snapshot for display
 */
export async function getLatestHealthSnapshot(
  symbol: string,
  timeframe: string
) {
  return prisma.dataHealthSnapshot.findFirst({
    where: { symbol, timeframe },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Get health history for charting
 */
export async function getHealthHistory(
  symbol: string,
  timeframe: string,
  limit: number = 30
) {
  return prisma.dataHealthSnapshot.findMany({
    where: { symbol, timeframe },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
