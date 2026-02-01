/**
 * Seed Script
 * 
 * Fetches initial historical data for BTC and ETH.
 * Run with: npx tsx scripts/seed.ts
 */

import { PrismaClient } from "@prisma/client";
import { fetchAllCandles } from "../src/services/data/fetcher";
import { saveCandles } from "../src/services/data/repository";
import { computeAllFeatures } from "../src/services/features";
import { saveFeatureRows } from "../src/services/features/repository";
import { saveDataHealthSnapshot } from "../src/services/data/health";

const prisma = new PrismaClient();

const SYMBOLS = ["BTC", "ETH"];
const TIMEFRAME = "1h";
const DAYS_OF_HISTORY = 90;

async function seed() {
  console.log("🌱 Starting seed process...\n");

  const startTime = new Date(Date.now() - DAYS_OF_HISTORY * 24 * 60 * 60 * 1000);
  const endTime = new Date();

  for (const symbol of SYMBOLS) {
    console.log(`\n📊 Processing ${symbol}...`);
    console.log(`   Fetching ${DAYS_OF_HISTORY} days of ${TIMEFRAME} candles`);
    console.log(`   From: ${startTime.toISOString()}`);
    console.log(`   To: ${endTime.toISOString()}`);

    try {
      // Step 1: Fetch candles from API
      console.log(`\n   [1/4] Fetching candles from Binance...`);
      const candles = await fetchAllCandles(symbol, TIMEFRAME as "1h", startTime, endTime);
      console.log(`         Fetched ${candles.length} candles`);

      if (candles.length === 0) {
        console.log(`   ⚠️  No candles fetched for ${symbol}, skipping...`);
        continue;
      }

      // Step 2: Validate and save to database
      console.log(`   [2/4] Validating and saving candles...`);
      const saveResult = await saveCandles(symbol, TIMEFRAME, candles, {
        fillGaps: true,
        skipInvalid: false,
      });
      console.log(`         Saved: ${saveResult.saved}`);
      console.log(`         Invalid: ${saveResult.invalid}`);
      console.log(`         Synthetic (gap-filled): ${saveResult.synthetic}`);

      // Step 3: Compute features
      console.log(`   [3/4] Computing features...`);
      const features = computeAllFeatures(candles);
      console.log(`         Computed ${features.length} feature rows`);

      if (features.length > 0) {
        const savedFeatures = await saveFeatureRows(symbol, TIMEFRAME, features);
        console.log(`         Saved ${savedFeatures} feature rows to database`);
      }

      // Step 4: Update data health snapshot
      console.log(`   [4/4] Updating data health snapshot...`);
      await saveDataHealthSnapshot(symbol, TIMEFRAME);
      console.log(`         ✅ Health snapshot saved`);

      console.log(`\n   ✅ ${symbol} seeding complete!`);
    } catch (error) {
      console.error(`   ❌ Error seeding ${symbol}:`, error);
    }
  }

  // Print summary
  console.log("\n" + "=".repeat(50));
  console.log("📈 SEED SUMMARY");
  console.log("=".repeat(50));

  for (const symbol of SYMBOLS) {
    const candleCount = await prisma.candle.count({
      where: { symbol, timeframe: TIMEFRAME },
    });
    const featureCount = await prisma.featureRow.count({
      where: { symbol, timeframe: TIMEFRAME },
    });
    const invalidCount = await prisma.candle.count({
      where: { symbol, timeframe: TIMEFRAME, isValid: false },
    });

    console.log(`\n${symbol}:`);
    console.log(`  Candles: ${candleCount}`);
    console.log(`  Features: ${featureCount}`);
    console.log(`  Invalid candles: ${invalidCount}`);
  }

  console.log("\n✅ Seed complete!\n");
}

seed()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
