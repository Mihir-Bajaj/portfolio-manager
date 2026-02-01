/**
 * ML Data Preparation
 * 
 * Prepares features and targets for ML training.
 * Handles walk-forward splitting to prevent lookahead.
 */

import type { FeatureSet } from "@/types";
import type {
  LabeledSample,
  TrainTestSplit,
  ModelConfig,
  WalkForwardConfig,
} from "./types";
import { DEFAULT_WALKFORWARD_CONFIG } from "./types";

export interface DataRow {
  timestamp: Date;
  features: FeatureSet;
  price: number;
}

/**
 * Prepare labeled samples from raw data
 * 
 * CRITICAL: Target is computed from FUTURE data (lookforward bars ahead).
 * This is NOT lookahead because we only use this target during training,
 * and during training we have access to the full historical dataset.
 * At inference time, we only use features from time <= t.
 */
export function prepareSamples(
  data: DataRow[],
  config: ModelConfig
): LabeledSample[] {
  const samples: LabeledSample[] = [];
  const { features: featureNames, lookforward, targetType } = config;

  // Need lookforward bars of future data to compute target
  for (let i = 0; i < data.length - lookforward; i++) {
    const current = data[i];
    const future = data[i + lookforward];

    // Extract feature vector
    const featureVector = featureNames.map((name) => current.features[name]);

    // Compute target
    let target: number;
    if (targetType === "direction") {
      // 1 if price went up, 0 otherwise
      target = future.price > current.price ? 1 : 0;
    } else {
      // For volatility prediction, this would be realized vol
      // For now, just use direction
      target = future.price > current.price ? 1 : 0;
    }

    samples.push({
      timestamp: current.timestamp,
      features: featureVector,
      featureNames: featureNames as string[],
      target,
      price: current.price,
    });
  }

  return samples;
}

/**
 * Normalize features (z-score normalization)
 * Returns normalized samples and the normalization parameters
 */
export function normalizeFeatures(
  samples: LabeledSample[]
): {
  normalized: LabeledSample[];
  means: number[];
  stds: number[];
} {
  if (samples.length === 0) {
    return { normalized: [], means: [], stds: [] };
  }

  const numFeatures = samples[0].features.length;
  const means: number[] = new Array(numFeatures).fill(0);
  const stds: number[] = new Array(numFeatures).fill(0);

  // Calculate means
  for (const sample of samples) {
    for (let i = 0; i < numFeatures; i++) {
      means[i] += sample.features[i];
    }
  }
  for (let i = 0; i < numFeatures; i++) {
    means[i] /= samples.length;
  }

  // Calculate standard deviations
  for (const sample of samples) {
    for (let i = 0; i < numFeatures; i++) {
      stds[i] += (sample.features[i] - means[i]) ** 2;
    }
  }
  for (let i = 0; i < numFeatures; i++) {
    stds[i] = Math.sqrt(stds[i] / samples.length);
    // Prevent division by zero
    if (stds[i] === 0) stds[i] = 1;
  }

  // Normalize
  const normalized = samples.map((sample) => ({
    ...sample,
    features: sample.features.map((f, i) => (f - means[i]) / stds[i]),
  }));

  return { normalized, means, stds };
}

/**
 * Apply normalization using pre-computed parameters
 */
export function applyNormalization(
  samples: LabeledSample[],
  means: number[],
  stds: number[]
): LabeledSample[] {
  return samples.map((sample) => ({
    ...sample,
    features: sample.features.map((f, i) => (f - means[i]) / stds[i]),
  }));
}

/**
 * Create a single train/test split
 * 
 * Train data is BEFORE test data (no lookahead)
 */
export function createSplit(
  samples: LabeledSample[],
  trainRatio: number
): TrainTestSplit {
  const splitIndex = Math.floor(samples.length * trainRatio);
  
  const train = samples.slice(0, splitIndex);
  const test = samples.slice(splitIndex);

  return {
    train,
    test,
    trainStart: train[0]?.timestamp ?? new Date(),
    trainEnd: train[train.length - 1]?.timestamp ?? new Date(),
    testStart: test[0]?.timestamp ?? new Date(),
    testEnd: test[test.length - 1]?.timestamp ?? new Date(),
  };
}

/**
 * Create walk-forward splits for proper out-of-sample testing
 * 
 * Walk-forward means:
 * 1. Train on period [0, T1], test on [T1, T2]
 * 2. Train on [0, T2], test on [T2, T3]
 * 3. Continue until end of data
 * 
 * This prevents lookahead and simulates real trading conditions.
 */
export function createWalkForwardSplits(
  samples: LabeledSample[],
  config: WalkForwardConfig = DEFAULT_WALKFORWARD_CONFIG
): TrainTestSplit[] {
  const splits: TrainTestSplit[] = [];
  const { trainRatio, minTrainSize, stepSize, numFolds } = config;

  // Calculate initial train size
  let trainEnd = Math.max(
    minTrainSize,
    Math.floor(samples.length * trainRatio * 0.5) // Start at 50% of final train size
  );

  let foldCount = 0;
  const maxFolds = numFolds ?? Infinity;

  while (trainEnd < samples.length && foldCount < maxFolds) {
    // Test set starts where train ends
    const testStart = trainEnd;
    const testEnd = Math.min(testStart + stepSize, samples.length);

    // Skip if test set is too small
    if (testEnd - testStart < 10) break;

    const train = samples.slice(0, trainEnd);
    const test = samples.slice(testStart, testEnd);

    splits.push({
      train,
      test,
      trainStart: train[0].timestamp,
      trainEnd: train[train.length - 1].timestamp,
      testStart: test[0].timestamp,
      testEnd: test[test.length - 1].timestamp,
    });

    // Move forward
    trainEnd += stepSize;
    foldCount++;
  }

  return splits;
}

/**
 * Get class distribution for a sample set
 */
export function getClassDistribution(samples: LabeledSample[]): {
  positive: number;
  negative: number;
  positiveRatio: number;
} {
  const positive = samples.filter((s) => s.target === 1).length;
  const negative = samples.length - positive;
  const positiveRatio = samples.length > 0 ? positive / samples.length : 0;

  return { positive, negative, positiveRatio };
}

/**
 * Shuffle samples (for training randomization)
 * Uses Fisher-Yates shuffle
 */
export function shuffleSamples(
  samples: LabeledSample[],
  seed?: number
): LabeledSample[] {
  const shuffled = [...samples];
  
  // Simple seeded random for reproducibility
  let random: () => number;
  if (seed !== undefined) {
    let s = seed;
    random = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
  } else {
    random = Math.random;
  }

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}
