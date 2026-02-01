/**
 * Run Backtest Script
 * 
 * Demonstrates running backtests on seeded data.
 * Run with: npx tsx scripts/run-backtest.ts
 */

import { PrismaClient } from "@prisma/client";
import { getCandles } from "../src/services/data/repository";
import { getFeatureRows } from "../src/services/features/repository";
import { 
  runBacktest,
  createStrategy,
  formatMetrics,
  saveBacktestRun,
  type DataPoint,
} from "../src/services/backtest";
import type { FeatureSet } from "../src/types";

const prisma = new PrismaClient();

const SYMBOL = "BTC";
const TIMEFRAME = "1h";

async function main() {
  console.log("📊 Portfolio Copilot - Backtest Runner\n");
  console.log("=".repeat(50));

  // Load data
  console.log(`\nLoading ${SYMBOL} ${TIMEFRAME} data...`);
  
  const candles = await getCandles(SYMBOL, TIMEFRAME, { validOnly: true });
  const featureRows = await getFeatureRows(SYMBOL, TIMEFRAME);
  
  console.log(`  Candles: ${candles.length}`);
  console.log(`  Feature rows: ${featureRows.length}`);

  if (featureRows.length < 100) {
    console.log("\n❌ Not enough data. Run 'npm run db:seed' first.");
    return;
  }

  // Build data points by joining candles with features
  const featureMap = new Map<number, FeatureSet>();
  for (const row of featureRows) {
    featureMap.set(row.timestamp.getTime(), row.features);
  }

  const data: DataPoint[] = [];
  for (const candle of candles) {
    const features = featureMap.get(candle.timestamp.getTime());
    if (features) {
      data.push({
        timestamp: candle.timestamp,
        price: candle.close,
        features,
      });
    }
  }

  console.log(`  Matched data points: ${data.length}\n`);

  // Define strategies to test
  const strategies = [
    { type: "buy_and_hold" as const, config: {}, name: "Buy & Hold (Benchmark)" },
    { type: "ma_crossover" as const, config: {}, name: "MA Crossover (10/50)" },
    { type: "rsi_mean_reversion" as const, config: {}, name: "RSI Mean Reversion (30/70)" },
    { type: "momentum" as const, config: { lookbackPeriod: 20, threshold: 0.03 }, name: "Momentum (20-bar, 3%)" },
  ];

  const backtestConfig = {
    initialCapital: 10000,
    feeRate: 0.001,      // 0.1%
    slippageRate: 0.0005, // 0.05%
    positionSize: 1.0,
  };

  console.log("Running backtests...\n");
  console.log("=".repeat(80));
  console.log(
    "Strategy".padEnd(30) +
    "Return".padStart(10) +
    "Sharpe".padStart(10) +
    "MaxDD".padStart(10) +
    "WinRate".padStart(10) +
    "Trades".padStart(10)
  );
  console.log("=".repeat(80));

  const results = [];

  for (const stratDef of strategies) {
    const strategy = createStrategy(stratDef.type, stratDef.config, true); // long-only
    const result = runBacktest(strategy, data, SYMBOL, TIMEFRAME, backtestConfig);
    results.push({ name: stratDef.name, result });

    // Print summary row
    const m = result.metrics;
    console.log(
      stratDef.name.padEnd(30) +
      `${(m.totalReturn * 100).toFixed(1)}%`.padStart(10) +
      m.sharpeRatio.toFixed(2).padStart(10) +
      `${(m.maxDrawdown * 100).toFixed(1)}%`.padStart(10) +
      `${(m.winRate * 100).toFixed(0)}%`.padStart(10) +
      String(m.totalTrades).padStart(10)
    );
  }

  console.log("=".repeat(80));

  // Save best result to database
  const bestResult = results.reduce((best, curr) => 
    curr.result.metrics.sharpeRatio > best.result.metrics.sharpeRatio ? curr : best
  );

  console.log(`\n✨ Best strategy by Sharpe: ${bestResult.name}`);
  
  const savedId = await saveBacktestRun(bestResult.result);
  console.log(`   Saved to database with ID: ${savedId}`);

  // Print detailed metrics for best strategy
  console.log("\n📈 Detailed Metrics:");
  const formatted = formatMetrics(bestResult.result.metrics);
  for (const [key, value] of Object.entries(formatted)) {
    console.log(`   ${key}: ${value}`);
  }

  // Print trade summary
  console.log(`\n📝 Trade Summary (${bestResult.result.trades.length} trades):`);
  const recentTrades = bestResult.result.trades.slice(-5);
  for (const trade of recentTrades) {
    console.log(
      `   ${trade.timestamp.toISOString().slice(0, 16)} | ` +
      `${trade.side.toUpperCase().padEnd(4)} | ` +
      `${trade.quantity.toFixed(4)} @ $${trade.price.toFixed(2)} | ` +
      `${trade.reason}`
    );
  }

  console.log("\n✅ Backtest complete!\n");
}

main()
  .catch((error) => {
    console.error("❌ Backtest failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
