/**
 * ML Training Pipeline
 * 
 * Walk-forward training and evaluation pipeline.
 */

import type {
  ModelConfig,
  WalkForwardConfig,
  WalkForwardResult,
  WalkForwardFold,
  TrainedModel,
  Prediction,
} from "./types";
import { DEFAULT_MODEL_CONFIG, DEFAULT_WALKFORWARD_CONFIG } from "./types";
import type { DataRow } from "./data";
import {
  prepareSamples,
  normalizeFeatures,
  applyNormalization,
  createWalkForwardSplits,
} from "./data";
import { trainModel, LogisticRegression } from "./models";
import { evaluateModel, aggregateMetrics } from "./evaluation";

/**
 * Run walk-forward training and evaluation
 * 
 * This is the main entry point for ML training.
 */
export function runWalkForwardTraining(
  data: DataRow[],
  modelConfig: Partial<ModelConfig> = {},
  walkForwardConfig: Partial<WalkForwardConfig> = {}
): WalkForwardResult {
  const config: ModelConfig = { ...DEFAULT_MODEL_CONFIG, ...modelConfig };
  const wfConfig: WalkForwardConfig = { ...DEFAULT_WALKFORWARD_CONFIG, ...walkForwardConfig };

  // Prepare labeled samples
  const samples = prepareSamples(data, config);

  if (samples.length < wfConfig.minTrainSize + 50) {
    throw new Error(
      `Not enough samples for walk-forward training. Have ${samples.length}, need at least ${wfConfig.minTrainSize + 50}`
    );
  }

  // Create walk-forward splits
  const splits = createWalkForwardSplits(samples, wfConfig);

  if (splits.length === 0) {
    throw new Error("Could not create any walk-forward splits");
  }

  // Train and evaluate on each fold
  const folds: WalkForwardFold[] = [];
  const allPredictions: Prediction[] = [];

  for (let i = 0; i < splits.length; i++) {
    const split = splits[i];

    // Normalize training data
    const { normalized: trainNorm, means, stds } = normalizeFeatures(split.train);

    // Train model
    const { model, trainedModel } = trainModel(config, trainNorm, means, stds);

    // Apply same normalization to test data and predict
    const testNorm = applyNormalization(split.test, means, stds);
    const predictions = model.predict(testNorm);

    // Evaluate
    const evaluation = evaluateModel(predictions, split.train.length, split.test.length);

    folds.push({
      foldIndex: i,
      split,
      model: trainedModel,
      evaluation,
    });

    allPredictions.push(...predictions);
  }

  // Aggregate metrics across folds
  const aggregatedMetrics = aggregateMetrics(folds.map((f) => f.evaluation));

  return {
    config: wfConfig,
    modelConfig: config,
    folds,
    aggregateMetrics: aggregatedMetrics,
    allPredictions,
  };
}

/**
 * Train a single model on all available data
 * (Use after walk-forward validation to train production model)
 */
export function trainFinalModel(
  data: DataRow[],
  modelConfig: Partial<ModelConfig> = {}
): { model: LogisticRegression; trainedModel: TrainedModel } {
  const config: ModelConfig = { ...DEFAULT_MODEL_CONFIG, ...modelConfig };

  // Prepare all samples
  const samples = prepareSamples(data, config);

  // Normalize
  const { normalized, means, stds } = normalizeFeatures(samples);

  // Train
  return trainModel(config, normalized, means, stds);
}

/**
 * Get summary of walk-forward results
 */
export function summarizeWalkForwardResult(result: WalkForwardResult): {
  numFolds: number;
  totalPredictions: number;
  accuracy: string;
  precision: string;
  recall: string;
  f1: string;
  avgTrainSize: number;
  avgTestSize: number;
} {
  const m = result.aggregateMetrics;
  const avgTrain = result.folds.reduce((sum, f) => sum + f.evaluation.trainSize, 0) / result.folds.length;
  const avgTest = result.folds.reduce((sum, f) => sum + f.evaluation.testSize, 0) / result.folds.length;

  return {
    numFolds: result.folds.length,
    totalPredictions: result.allPredictions.length,
    accuracy: `${(m.accuracy * 100).toFixed(1)}%`,
    precision: `${(m.precision * 100).toFixed(1)}%`,
    recall: `${(m.recall * 100).toFixed(1)}%`,
    f1: m.f1Score.toFixed(3),
    avgTrainSize: Math.round(avgTrain),
    avgTestSize: Math.round(avgTest),
  };
}

/**
 * Compare walk-forward results for different configs
 */
export function compareModels(
  results: { name: string; result: WalkForwardResult }[]
): void {
  console.log("\n" + "=".repeat(70));
  console.log("Model Comparison (Walk-Forward)");
  console.log("=".repeat(70));
  console.log(
    "Model".padEnd(25) +
    "Accuracy".padStart(10) +
    "Precision".padStart(10) +
    "Recall".padStart(10) +
    "F1".padStart(10)
  );
  console.log("-".repeat(70));

  for (const { name, result } of results) {
    const m = result.aggregateMetrics;
    console.log(
      name.padEnd(25) +
      `${(m.accuracy * 100).toFixed(1)}%`.padStart(10) +
      `${(m.precision * 100).toFixed(1)}%`.padStart(10) +
      `${(m.recall * 100).toFixed(1)}%`.padStart(10) +
      m.f1Score.toFixed(3).padStart(10)
    );
  }

  console.log("=".repeat(70) + "\n");
}
