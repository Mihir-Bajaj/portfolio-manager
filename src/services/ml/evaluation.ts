/**
 * ML Model Evaluation
 * 
 * Computes classification metrics, confusion matrix, and calibration curves.
 */

import type {
  Prediction,
  ConfusionMatrix,
  ClassificationMetrics,
  CalibrationBucket,
  ModelEvaluation,
} from "./types";

/**
 * Compute confusion matrix from predictions
 */
export function computeConfusionMatrix(predictions: Prediction[]): ConfusionMatrix {
  let truePositive = 0;
  let trueNegative = 0;
  let falsePositive = 0;
  let falseNegative = 0;

  for (const pred of predictions) {
    if (pred.actual === undefined) continue;

    if (pred.prediction === 1 && pred.actual === 1) {
      truePositive++;
    } else if (pred.prediction === 0 && pred.actual === 0) {
      trueNegative++;
    } else if (pred.prediction === 1 && pred.actual === 0) {
      falsePositive++;
    } else if (pred.prediction === 0 && pred.actual === 1) {
      falseNegative++;
    }
  }

  return { truePositive, trueNegative, falsePositive, falseNegative };
}

/**
 * Compute classification metrics from confusion matrix
 */
export function computeClassificationMetrics(
  predictions: Prediction[]
): ClassificationMetrics {
  const cm = computeConfusionMatrix(predictions);
  const { truePositive, trueNegative, falsePositive, falseNegative } = cm;

  const total = truePositive + trueNegative + falsePositive + falseNegative;
  const accuracy = total > 0 ? (truePositive + trueNegative) / total : 0;

  const precision =
    truePositive + falsePositive > 0
      ? truePositive / (truePositive + falsePositive)
      : 0;

  const recall =
    truePositive + falseNegative > 0
      ? truePositive / (truePositive + falseNegative)
      : 0;

  const f1Score =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;

  return {
    accuracy,
    precision,
    recall,
    f1Score,
    confusionMatrix: cm,
  };
}

/**
 * Compute calibration curve
 * 
 * A well-calibrated model should have predicted probability ≈ actual rate.
 * E.g., if model predicts 70% probability, ~70% of those cases should be positive.
 */
export function computeCalibration(
  predictions: Prediction[],
  numBuckets: number = 10
): CalibrationBucket[] {
  const buckets: CalibrationBucket[] = [];

  for (let i = 0; i < numBuckets; i++) {
    const minProb = i / numBuckets;
    const maxProb = (i + 1) / numBuckets;

    // Filter predictions in this probability bucket
    const inBucket = predictions.filter(
      (p) => p.probability >= minProb && p.probability < maxProb && p.actual !== undefined
    );

    if (inBucket.length === 0) {
      buckets.push({
        predictedProbMin: minProb,
        predictedProbMax: maxProb,
        avgPredictedProb: (minProb + maxProb) / 2,
        actualPositiveRate: 0,
        count: 0,
      });
    } else {
      const avgPredicted =
        inBucket.reduce((sum, p) => sum + p.probability, 0) / inBucket.length;
      const actualPositives = inBucket.filter((p) => p.actual === 1).length;
      const actualRate = actualPositives / inBucket.length;

      buckets.push({
        predictedProbMin: minProb,
        predictedProbMax: maxProb,
        avgPredictedProb: avgPredicted,
        actualPositiveRate: actualRate,
        count: inBucket.length,
      });
    }
  }

  return buckets;
}

/**
 * Compute calibration error (Expected Calibration Error)
 * Lower is better - 0 means perfectly calibrated
 */
export function computeCalibrationError(calibration: CalibrationBucket[]): number {
  let totalError = 0;
  let totalCount = 0;

  for (const bucket of calibration) {
    if (bucket.count > 0) {
      const error = Math.abs(bucket.avgPredictedProb - bucket.actualPositiveRate);
      totalError += error * bucket.count;
      totalCount += bucket.count;
    }
  }

  return totalCount > 0 ? totalError / totalCount : 0;
}

/**
 * Compute full model evaluation
 */
export function evaluateModel(
  predictions: Prediction[],
  trainSize: number,
  testSize: number
): ModelEvaluation {
  const metrics = computeClassificationMetrics(predictions);
  const calibration = computeCalibration(predictions);

  return {
    metrics,
    calibration,
    predictions,
    trainSize,
    testSize,
  };
}

/**
 * Aggregate metrics across multiple folds
 */
export function aggregateMetrics(
  evaluations: ModelEvaluation[]
): ClassificationMetrics {
  if (evaluations.length === 0) {
    return {
      accuracy: 0,
      precision: 0,
      recall: 0,
      f1Score: 0,
      confusionMatrix: {
        truePositive: 0,
        trueNegative: 0,
        falsePositive: 0,
        falseNegative: 0,
      },
    };
  }

  // Aggregate confusion matrices
  const totalCM: ConfusionMatrix = {
    truePositive: 0,
    trueNegative: 0,
    falsePositive: 0,
    falseNegative: 0,
  };

  for (const evaluation of evaluations) {
    const cm = evaluation.metrics.confusionMatrix;
    totalCM.truePositive += cm.truePositive;
    totalCM.trueNegative += cm.trueNegative;
    totalCM.falsePositive += cm.falsePositive;
    totalCM.falseNegative += cm.falseNegative;
  }

  // Compute metrics from aggregated confusion matrix
  const { truePositive, trueNegative, falsePositive, falseNegative } = totalCM;
  const total = truePositive + trueNegative + falsePositive + falseNegative;

  const accuracy = total > 0 ? (truePositive + trueNegative) / total : 0;
  const precision =
    truePositive + falsePositive > 0
      ? truePositive / (truePositive + falsePositive)
      : 0;
  const recall =
    truePositive + falseNegative > 0
      ? truePositive / (truePositive + falseNegative)
      : 0;
  const f1Score =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;

  return {
    accuracy,
    precision,
    recall,
    f1Score,
    confusionMatrix: totalCM,
  };
}

/**
 * Format metrics for display
 */
export function formatClassificationMetrics(
  metrics: ClassificationMetrics
): Record<string, string> {
  const cm = metrics.confusionMatrix;
  return {
    Accuracy: `${(metrics.accuracy * 100).toFixed(1)}%`,
    Precision: `${(metrics.precision * 100).toFixed(1)}%`,
    Recall: `${(metrics.recall * 100).toFixed(1)}%`,
    "F1 Score": metrics.f1Score.toFixed(3),
    "True Positives": String(cm.truePositive),
    "True Negatives": String(cm.trueNegative),
    "False Positives": String(cm.falsePositive),
    "False Negatives": String(cm.falseNegative),
  };
}

/**
 * Print confusion matrix in a readable format
 */
export function formatConfusionMatrix(cm: ConfusionMatrix): string {
  const { truePositive, trueNegative, falsePositive, falseNegative } = cm;
  
  return `
              Predicted
              0       1
Actual  0   ${String(trueNegative).padStart(5)}  ${String(falsePositive).padStart(5)}
        1   ${String(falseNegative).padStart(5)}  ${String(truePositive).padStart(5)}
  `.trim();
}
