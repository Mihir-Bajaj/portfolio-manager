/**
 * Train ML Model Script
 * 
 * Runs walk-forward training on seeded data.
 * Run with: npx tsx scripts/train-model.ts
 */

import { PrismaClient } from "@prisma/client";
import { getCandles } from "../src/services/data/repository";
import { getFeatureRows } from "../src/services/features/repository";
import {
  runWalkForwardTraining,
  summarizeWalkForwardResult,
  formatClassificationMetrics,
  formatConfusionMatrix,
  computeCalibrationError,
  saveWalkForwardResult,
  type DataRow,
} from "../src/services/ml";

const prisma = new PrismaClient();

const SYMBOL = "BTC";
const TIMEFRAME = "1h";

async function main() {
  console.log("🤖 Portfolio Copilot - ML Training\n");
  console.log("=".repeat(60));

  // Load data
  console.log(`\nLoading ${SYMBOL} ${TIMEFRAME} data...`);

  const candles = await getCandles(SYMBOL, TIMEFRAME, { validOnly: true });
  const featureRows = await getFeatureRows(SYMBOL, TIMEFRAME);

  console.log(`  Candles: ${candles.length}`);
  console.log(`  Feature rows: ${featureRows.length}`);

  if (featureRows.length < 200) {
    console.log("\n❌ Not enough data. Run 'npm run db:seed' first.");
    return;
  }

  // Build data rows by joining candles with features
  const featureMap = new Map<number, (typeof featureRows)[0]["features"]>();
  for (const row of featureRows) {
    featureMap.set(row.timestamp.getTime(), row.features);
  }

  const data: DataRow[] = [];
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

  // Run walk-forward training
  console.log("Running walk-forward training...\n");

  const result = runWalkForwardTraining(
    data,
    {
      modelType: "logistic",
      features: ["ret_1", "ret_5", "ret_20", "vol_20", "rsi_14", "volume_z"],
      targetType: "direction",
      lookforward: 1,
      learningRate: 0.01,
      regularization: 0.001,
      epochs: 100,
    },
    {
      trainRatio: 0.7,
      minTrainSize: 200,
      stepSize: 100,
    }
  );

  // Print summary
  const summary = summarizeWalkForwardResult(result);
  console.log("=".repeat(60));
  console.log("WALK-FORWARD RESULTS");
  console.log("=".repeat(60));
  console.log(`  Folds: ${summary.numFolds}`);
  console.log(`  Avg Train Size: ${summary.avgTrainSize}`);
  console.log(`  Avg Test Size: ${summary.avgTestSize}`);
  console.log(`  Total OOS Predictions: ${summary.totalPredictions}`);
  console.log("");

  // Print aggregate metrics
  console.log("AGGREGATE METRICS (Out-of-Sample)");
  console.log("-".repeat(40));
  const formatted = formatClassificationMetrics(result.aggregateMetrics);
  for (const [key, value] of Object.entries(formatted)) {
    console.log(`  ${key}: ${value}`);
  }

  // Print confusion matrix
  console.log("\nCONFUSION MATRIX");
  console.log("-".repeat(40));
  console.log(formatConfusionMatrix(result.aggregateMetrics.confusionMatrix));

  // Print calibration
  console.log("\nCALIBRATION (Predicted Prob vs Actual Rate)");
  console.log("-".repeat(40));
  const lastFoldCalib = result.folds[result.folds.length - 1].evaluation.calibration;
  const calibError = computeCalibrationError(lastFoldCalib);
  console.log(`  Expected Calibration Error: ${(calibError * 100).toFixed(2)}%`);
  console.log("\n  Bucket        | Pred Prob | Actual Rate | Count");
  console.log("  " + "-".repeat(50));
  for (const bucket of lastFoldCalib) {
    if (bucket.count > 0) {
      const range = `${(bucket.predictedProbMin * 100).toFixed(0)}-${(bucket.predictedProbMax * 100).toFixed(0)}%`;
      console.log(
        `  ${range.padEnd(14)} | ` +
        `${(bucket.avgPredictedProb * 100).toFixed(1)}%`.padStart(9) + " | " +
        `${(bucket.actualPositiveRate * 100).toFixed(1)}%`.padStart(11) + " | " +
        String(bucket.count).padStart(5)
      );
    }
  }

  // Print feature importance
  console.log("\nFEATURE IMPORTANCE (Last Fold)");
  console.log("-".repeat(40));
  const lastModel = result.folds[result.folds.length - 1].model;
  const importance = lastModel.config.features.map((name, i) => ({
    feature: name,
    coefficient: lastModel.weights[i],
  })).sort((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));

  for (const { feature, coefficient } of importance) {
    const bar = coefficient > 0 ? "+" : "-";
    console.log(
      `  ${feature.padEnd(12)} | ${coefficient >= 0 ? "+" : ""}${coefficient.toFixed(4)} | ` +
      bar.repeat(Math.min(20, Math.abs(coefficient) * 10))
    );
  }

  // Save to database
  console.log("\n" + "=".repeat(60));
  console.log("Saving model to database...");
  const modelId = await saveWalkForwardResult(SYMBOL, TIMEFRAME, result);
  console.log(`  ✅ Saved with ID: ${modelId}`);

  // Performance note
  const accuracy = result.aggregateMetrics.accuracy;
  console.log("\n📊 INTERPRETATION");
  console.log("-".repeat(40));
  if (accuracy > 0.55) {
    console.log("  Model shows some predictive signal above random (50%).");
    console.log("  Consider using with proper risk management.");
  } else if (accuracy > 0.45) {
    console.log("  Model is near random - crypto direction is hard to predict.");
    console.log("  This is actually expected for short-term direction.");
  } else {
    console.log("  Model underperforms random - could be inverted signal.");
    console.log("  Check feature engineering or try longer lookforward.");
  }

  console.log("\n✅ Training complete!\n");
}

main()
  .catch((error) => {
    console.error("❌ Training failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
