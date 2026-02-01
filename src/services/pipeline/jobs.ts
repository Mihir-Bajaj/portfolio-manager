/**
 * Pipeline Job Implementations
 * 
 * Concrete implementations for each pipeline step.
 */

import type { Timeframe } from "@/lib/constants";
import { fetchAllCandles } from "@/services/data/fetcher";
import { saveCandles, getCandles, getLatestCandleTime } from "@/services/data/repository";
import { saveDataHealthSnapshot } from "@/services/data/health";
import { computeAllFeatures } from "@/services/features";
import { saveFeatureRows, getLatestFeatureTime } from "@/services/features/repository";
import {
  updatePipelineStep,
  completePipeline,
  failPipeline,
  getPipelineRun,
  type PipelineConfig,
} from "./index";

/**
 * Step 1: Fetch candles from API
 */
export async function executeFetchCandles(
  runId: string,
  config: PipelineConfig
): Promise<{ count: number }> {
  const { symbol, timeframe } = config;
  
  // Determine start time - either from config or from last candle
  let startTime = config.startDate;
  if (!startTime) {
    const lastCandle = await getLatestCandleTime(symbol, timeframe);
    if (lastCandle) {
      // Start from the candle after the last one we have
      startTime = new Date(lastCandle.getTime() + 1);
    } else {
      // Default to 90 days ago for initial load
      startTime = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    }
  }

  const endTime = config.endDate ?? new Date();

  console.log(`Fetching ${symbol} ${timeframe} candles from ${startTime.toISOString()} to ${endTime.toISOString()}`);

  const candles = await fetchAllCandles(symbol, timeframe as Timeframe, startTime, endTime);
  
  console.log(`Fetched ${candles.length} candles`);

  return { count: candles.length };
}

/**
 * Step 2: Validate and save candles
 */
export async function executeValidateCandles(
  runId: string,
  config: PipelineConfig
): Promise<{ saved: number; invalid: number; synthetic: number }> {
  const { symbol, timeframe } = config;

  // Determine start time
  let startTime = config.startDate;
  if (!startTime) {
    const lastCandle = await getLatestCandleTime(symbol, timeframe);
    startTime = lastCandle 
      ? new Date(lastCandle.getTime() + 1)
      : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  }

  const endTime = config.endDate ?? new Date();

  // Fetch fresh candles
  const candles = await fetchAllCandles(symbol, timeframe as Timeframe, startTime, endTime);

  if (candles.length === 0) {
    console.log("No new candles to validate");
    return { saved: 0, invalid: 0, synthetic: 0 };
  }

  // Save with validation
  const result = await saveCandles(symbol, timeframe as Timeframe, candles, {
    fillGaps: true,
    skipInvalid: false,
  });

  console.log(`Saved ${result.saved} candles (${result.invalid} invalid, ${result.synthetic} synthetic)`);

  // Update data health snapshot
  await saveDataHealthSnapshot(symbol, timeframe);

  return {
    saved: result.saved,
    invalid: result.invalid,
    synthetic: result.synthetic,
  };
}

/**
 * Step 3: Build features from candles
 */
export async function executeBuildFeatures(
  runId: string,
  config: PipelineConfig
): Promise<{ computed: number }> {
  const { symbol, timeframe } = config;

  // Get candles for feature computation
  // Need enough history for the longest lookback (50 for MA)
  const candles = await getCandles(symbol, timeframe, {
    validOnly: true,
  });

  if (candles.length < 51) {
    console.log(`Not enough candles for feature computation (have ${candles.length}, need 51)`);
    return { computed: 0 };
  }

  // Find where we left off
  const lastFeatureTime = await getLatestFeatureTime(symbol, timeframe);
  
  // Compute features
  const allFeatures = computeAllFeatures(candles);

  // Filter to only new features
  const newFeatures = lastFeatureTime
    ? allFeatures.filter((f) => f.timestamp > lastFeatureTime)
    : allFeatures;

  if (newFeatures.length === 0) {
    console.log("No new features to compute");
    return { computed: 0 };
  }

  // Save to database
  const saved = await saveFeatureRows(symbol, timeframe, newFeatures);

  console.log(`Computed and saved ${saved} feature rows`);

  return { computed: saved };
}

/**
 * Run the full pipeline
 */
export async function runFullPipeline(runId: string): Promise<void> {
  const run = await getPipelineRun(runId);
  if (!run) throw new Error(`Pipeline run not found: ${runId}`);

  const config: PipelineConfig = run.config ? JSON.parse(run.config) : {
    symbol: run.symbol,
    timeframe: run.timeframe,
  };

  try {
    // Step 1: Fetch candles
    await updatePipelineStep(runId, "fetch_candles", "running");
    await executeFetchCandles(runId, config);

    // Step 2: Validate candles
    await updatePipelineStep(runId, "validate_candles", "running");
    await executeValidateCandles(runId, config);

    // Step 3: Build features
    await updatePipelineStep(runId, "build_features", "running");
    await executeBuildFeatures(runId, config);

    // Mark pipeline as completed (skip train/backtest/publish for data-only run)
    await updatePipelineStep(runId, "publish", "running");
    await completePipeline(runId);

    console.log(`Pipeline ${runId} completed successfully`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failPipeline(runId, message);
    throw error;
  }
}
