/**
 * Backtest Repository
 * 
 * Database operations for backtest runs and trade logs.
 */

import prisma from "@/lib/prisma";
import type { BacktestResult, Trade, BacktestConfig } from "./types";

/**
 * Save a backtest run to the database
 */
export async function saveBacktestRun(result: BacktestResult): Promise<string> {
  // Create the backtest run
  const run = await prisma.backtestRun.create({
    data: {
      strategy: result.strategyName,
      config: JSON.stringify(result.config),
      startDate: result.startDate,
      endDate: result.endDate,
      metrics: JSON.stringify(result.metrics),
      equityCurve: JSON.stringify(result.equityCurve),
    },
  });

  // Save all trades
  if (result.trades.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const trade of result.trades) {
        await tx.tradeLog.create({
          data: {
            backtestId: run.id,
            timestamp: trade.timestamp,
            side: trade.side,
            quantity: trade.quantity,
            price: trade.price,
            fee: trade.fee,
            slippage: trade.slippage,
            reason: trade.reason,
            signalValue: trade.signalValue,
            equity: trade.equityAfter,
            position: trade.positionAfter,
          },
        });
      }
    });
  }

  return run.id;
}

/**
 * Get a backtest run by ID
 */
export async function getBacktestRun(id: string) {
  const run = await prisma.backtestRun.findUnique({
    where: { id },
    include: {
      trades: {
        orderBy: { timestamp: "asc" },
      },
    },
  });

  if (!run) return null;

  return {
    id: run.id,
    strategy: run.strategy,
    config: JSON.parse(run.config) as BacktestConfig,
    startDate: run.startDate,
    endDate: run.endDate,
    metrics: JSON.parse(run.metrics),
    equityCurve: JSON.parse(run.equityCurve || "[]"),
    trades: run.trades,
    createdAt: run.createdAt,
  };
}

/**
 * Get recent backtest runs
 */
export async function getRecentBacktests(limit: number = 10) {
  const runs = await prisma.backtestRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      strategy: true,
      startDate: true,
      endDate: true,
      metrics: true,
      createdAt: true,
    },
  });

  return runs.map((run) => ({
    id: run.id,
    strategy: run.strategy,
    startDate: run.startDate,
    endDate: run.endDate,
    metrics: JSON.parse(run.metrics),
    createdAt: run.createdAt,
  }));
}

/**
 * Delete a backtest run and its trades
 */
export async function deleteBacktestRun(id: string): Promise<void> {
  await prisma.backtestRun.delete({
    where: { id },
  });
}

/**
 * Get trade logs for a backtest
 */
export async function getTradesForBacktest(backtestId: string): Promise<Trade[]> {
  const trades = await prisma.tradeLog.findMany({
    where: { backtestId },
    orderBy: { timestamp: "asc" },
  });

  return trades.map((t) => ({
    timestamp: t.timestamp,
    side: t.side as "buy" | "sell",
    quantity: t.quantity,
    price: t.price,
    fee: t.fee,
    slippage: t.slippage,
    reason: t.reason || "",
    signalValue: t.signalValue || undefined,
    equityAfter: t.equity || 0,
    positionAfter: t.position || 0,
  }));
}
