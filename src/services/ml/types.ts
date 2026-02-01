/**
 * ML Types
 */

import type { FeatureSet } from "@/types";

// ============================================
// DATA TYPES
// ============================================

export interface LabeledSample {
  timestamp: Date;
  features: number[];      // Feature vector
  featureNames: string[];  // Names for interpretability
  target: number;          // 0 or 1 for classification
  price: number;           // For reference
}

export interface TrainTestSplit {
  train: LabeledSample[];
  test: LabeledSample[];
  trainStart: Date;
  trainEnd: Date;
  testStart: Date;
  testEnd: Date;
}

// ============================================
// MODEL TYPES
// ============================================

export interface ModelConfig {
  modelType: "logistic" | "ridge";
  features: (keyof FeatureSet)[];
  targetType: "direction" | "volatility";
  lookforward: number;  // Bars ahead to predict
  learningRate?: number;
  regularization?: number;
  epochs?: number;
}

export const DEFAULT_MODEL_CONFIG: ModelConfig = {
  modelType: "logistic",
  features: ["ret_1", "ret_5", "ret_20", "vol_20", "rsi_14", "volume_z"],
  targetType: "direction",
  lookforward: 1,
  learningRate: 0.01,
  regularization: 0.001,
  epochs: 100,
};

export interface TrainedModel {
  config: ModelConfig;
  weights: number[];      // Coefficients
  bias: number;
  featureMeans: number[]; // For normalization
  featureStds: number[];  // For normalization
  trainedAt: Date;
}

export interface Prediction {
  timestamp: Date;
  probability: number;  // 0-1 for classification
  prediction: number;   // 0 or 1
  actual?: number;      // Ground truth if available
}

// ============================================
// EVALUATION TYPES
// ============================================

export interface ConfusionMatrix {
  truePositive: number;
  trueNegative: number;
  falsePositive: number;
  falseNegative: number;
}

export interface ClassificationMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  confusionMatrix: ConfusionMatrix;
}

export interface CalibrationBucket {
  predictedProbMin: number;
  predictedProbMax: number;
  avgPredictedProb: number;
  actualPositiveRate: number;
  count: number;
}

export interface ModelEvaluation {
  metrics: ClassificationMetrics;
  calibration: CalibrationBucket[];
  predictions: Prediction[];
  trainSize: number;
  testSize: number;
}

// ============================================
// WALK-FORWARD TYPES
// ============================================

export interface WalkForwardConfig {
  trainRatio: number;     // e.g., 0.7 = 70% train
  minTrainSize: number;   // Minimum samples for training
  stepSize: number;       // Bars to step forward each fold
  numFolds?: number;      // Optional: limit number of folds
}

export const DEFAULT_WALKFORWARD_CONFIG: WalkForwardConfig = {
  trainRatio: 0.7,
  minTrainSize: 100,
  stepSize: 50,
};

export interface WalkForwardFold {
  foldIndex: number;
  split: TrainTestSplit;
  model: TrainedModel;
  evaluation: ModelEvaluation;
}

export interface WalkForwardResult {
  config: WalkForwardConfig;
  modelConfig: ModelConfig;
  folds: WalkForwardFold[];
  aggregateMetrics: ClassificationMetrics;
  allPredictions: Prediction[];
}
