/**
 * ML Repository
 * 
 * Database operations for model runs and predictions.
 */

import prisma from "@/lib/prisma";
import type { TrainedModel, ModelConfig, Prediction, WalkForwardResult } from "./types";

/**
 * Save a model run to the database
 */
export async function saveModelRun(
  symbol: string,
  timeframe: string,
  trainedModel: TrainedModel,
  metrics?: Record<string, number>
): Promise<string> {
  const run = await prisma.modelRun.create({
    data: {
      symbol,
      timeframe,
      modelType: trainedModel.config.modelType,
      params: JSON.stringify(trainedModel.config),
      metrics: metrics ? JSON.stringify(metrics) : null,
      artifact: JSON.stringify({
        weights: trainedModel.weights,
        bias: trainedModel.bias,
        featureMeans: trainedModel.featureMeans,
        featureStds: trainedModel.featureStds,
      }),
      trainedAt: trainedModel.trainedAt,
    },
  });

  return run.id;
}

/**
 * Save walk-forward result to database
 */
export async function saveWalkForwardResult(
  symbol: string,
  timeframe: string,
  result: WalkForwardResult
): Promise<string> {
  // Save the final fold's model as the "production" model
  const lastFold = result.folds[result.folds.length - 1];

  const runId = await saveModelRun(symbol, timeframe, lastFold.model, {
    accuracy: result.aggregateMetrics.accuracy,
    precision: result.aggregateMetrics.precision,
    recall: result.aggregateMetrics.recall,
    f1Score: result.aggregateMetrics.f1Score,
    numFolds: result.folds.length,
    totalPredictions: result.allPredictions.length,
  });

  // Save all out-of-sample predictions
  await savePredictions(runId, result.allPredictions);

  return runId;
}

/**
 * Save predictions to database
 */
export async function savePredictions(
  modelRunId: string,
  predictions: Prediction[]
): Promise<number> {
  if (predictions.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    for (const pred of predictions) {
      await tx.prediction.create({
        data: {
          modelRunId,
          timestamp: pred.timestamp,
          yHat: pred.prediction,
          confidence: pred.probability,
          yActual: pred.actual,
        },
      });
    }
  });

  return predictions.length;
}

/**
 * Load a model run from database
 */
export async function loadModelRun(id: string): Promise<{
  id: string;
  symbol: string;
  timeframe: string;
  trainedModel: TrainedModel;
  metrics: Record<string, number> | null;
} | null> {
  const run = await prisma.modelRun.findUnique({
    where: { id },
  });

  if (!run || !run.artifact) return null;

  const config = JSON.parse(run.params) as ModelConfig;
  const artifact = JSON.parse(run.artifact);

  const trainedModel: TrainedModel = {
    config,
    weights: artifact.weights,
    bias: artifact.bias,
    featureMeans: artifact.featureMeans,
    featureStds: artifact.featureStds,
    trainedAt: run.trainedAt,
  };

  return {
    id: run.id,
    symbol: run.symbol,
    timeframe: run.timeframe,
    trainedModel,
    metrics: run.metrics ? JSON.parse(run.metrics) : null,
  };
}

/**
 * Get recent model runs
 */
export async function getRecentModelRuns(
  symbol?: string,
  timeframe?: string,
  limit: number = 10
) {
  const where: { symbol?: string; timeframe?: string } = {};
  if (symbol) where.symbol = symbol;
  if (timeframe) where.timeframe = timeframe;

  const runs = await prisma.modelRun.findMany({
    where,
    orderBy: { trainedAt: "desc" },
    take: limit,
    select: {
      id: true,
      symbol: true,
      timeframe: true,
      modelType: true,
      metrics: true,
      trainedAt: true,
    },
  });

  return runs.map((run) => ({
    id: run.id,
    symbol: run.symbol,
    timeframe: run.timeframe,
    modelType: run.modelType,
    metrics: run.metrics ? JSON.parse(run.metrics) : null,
    trainedAt: run.trainedAt,
  }));
}

/**
 * Get predictions for a model run
 */
export async function getPredictions(modelRunId: string) {
  const predictions = await prisma.prediction.findMany({
    where: { modelRunId },
    orderBy: { timestamp: "asc" },
  });

  return predictions.map((p) => ({
    timestamp: p.timestamp,
    probability: p.confidence ?? 0.5,
    prediction: p.yHat,
    actual: p.yActual ?? undefined,
  }));
}

/**
 * Delete a model run and its predictions
 */
export async function deleteModelRun(id: string): Promise<void> {
  await prisma.modelRun.delete({
    where: { id },
  });
}
