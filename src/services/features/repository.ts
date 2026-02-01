/**
 * Feature Repository
 * 
 * Handles database operations for computed features.
 */

import prisma from "@/lib/prisma";
import type { FeatureSet } from "@/types";

/**
 * Save feature row to database
 */
export async function saveFeatureRow(
  symbol: string,
  timeframe: string,
  timestamp: Date,
  features: FeatureSet
) {
  return prisma.featureRow.upsert({
    where: {
      symbol_timeframe_timestamp: {
        symbol,
        timeframe,
        timestamp,
      },
    },
    create: {
      symbol,
      timeframe,
      timestamp,
      features: JSON.stringify(features),
    },
    update: {
      features: JSON.stringify(features),
    },
  });
}

/**
 * Save multiple feature rows in a batch
 */
export async function saveFeatureRows(
  symbol: string,
  timeframe: string,
  rows: { timestamp: Date; features: FeatureSet }[]
): Promise<number> {
  let saved = 0;

  // Use transaction for atomicity
  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      await tx.featureRow.upsert({
        where: {
          symbol_timeframe_timestamp: {
            symbol,
            timeframe,
            timestamp: row.timestamp,
          },
        },
        create: {
          symbol,
          timeframe,
          timestamp: row.timestamp,
          features: JSON.stringify(row.features),
        },
        update: {
          features: JSON.stringify(row.features),
        },
      });
      saved++;
    }
  });

  return saved;
}

/**
 * Get feature rows from database
 */
export async function getFeatureRows(
  symbol: string,
  timeframe: string,
  options: {
    startTime?: Date;
    endTime?: Date;
    limit?: number;
  } = {}
): Promise<{ timestamp: Date; features: FeatureSet }[]> {
  const { startTime, endTime, limit } = options;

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

  const rows = await prisma.featureRow.findMany({
    where,
    orderBy: { timestamp: "asc" },
    take: limit,
  });

  return rows.map((r) => ({
    timestamp: r.timestamp,
    features: JSON.parse(r.features) as FeatureSet,
  }));
}

/**
 * Get latest feature timestamp
 */
export async function getLatestFeatureTime(
  symbol: string,
  timeframe: string
): Promise<Date | null> {
  const latest = await prisma.featureRow.findFirst({
    where: { symbol, timeframe },
    orderBy: { timestamp: "desc" },
    select: { timestamp: true },
  });

  return latest?.timestamp ?? null;
}

/**
 * Get feature count
 */
export async function getFeatureCount(
  symbol: string,
  timeframe: string
): Promise<number> {
  return prisma.featureRow.count({
    where: { symbol, timeframe },
  });
}

/**
 * Delete feature rows in a time range
 */
export async function deleteFeatureRows(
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

  const result = await prisma.featureRow.deleteMany({ where });
  return result.count;
}
