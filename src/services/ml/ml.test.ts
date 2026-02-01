import { describe, it, expect } from "vitest";
import type { FeatureSet } from "@/types";
import type { DataRow } from "./data";
import type { LabeledSample, ModelConfig } from "./types";
import {
  prepareSamples,
  normalizeFeatures,
  applyNormalization,
  createSplit,
  createWalkForwardSplits,
  getClassDistribution,
} from "./data";
import { sigmoid, LogisticRegression, trainModel } from "./models";
import {
  computeConfusionMatrix,
  computeClassificationMetrics,
  computeCalibration,
} from "./evaluation";
import { runWalkForwardTraining } from "./pipeline";

// ============================================
// TEST DATA HELPERS
// ============================================

function makeFeatures(overrides: Partial<FeatureSet> = {}): FeatureSet {
  return {
    ret_1: 0.01,
    ret_5: 0.02,
    ret_20: 0.05,
    vol_20: 0.02,
    rsi_14: 50,
    ma_10: 100,
    ma_50: 100,
    atr_14: 2,
    volume_z: 0,
    ...overrides,
  };
}

function generateData(
  numPoints: number,
  trend: "up" | "down" | "random" = "random"
): DataRow[] {
  const data: DataRow[] = [];
  let price = 100;

  for (let i = 0; i < numPoints; i++) {
    // Generate price based on trend
    let change: number;
    if (trend === "up") {
      change = 0.001 + Math.random() * 0.005;
    } else if (trend === "down") {
      change = -0.001 - Math.random() * 0.005;
    } else {
      change = (Math.random() - 0.5) * 0.01;
    }
    price = price * (1 + change);

    // Create features that correlate with future direction
    const ret_1 = change;
    const rsi_14 = 50 + change * 1000; // RSI correlates with direction

    data.push({
      timestamp: new Date(Date.now() + i * 3600000),
      price,
      features: makeFeatures({ ret_1, rsi_14 }),
    });
  }

  return data;
}

// ============================================
// DATA PREPARATION TESTS
// ============================================

describe("prepareSamples", () => {
  it("creates labeled samples with correct target", () => {
    const data: DataRow[] = [
      { timestamp: new Date(1000), price: 100, features: makeFeatures() },
      { timestamp: new Date(2000), price: 110, features: makeFeatures() }, // Up
      { timestamp: new Date(3000), price: 105, features: makeFeatures() }, // Down
    ];

    const config: ModelConfig = {
      modelType: "logistic",
      features: ["ret_1", "rsi_14"],
      targetType: "direction",
      lookforward: 1,
    };

    const samples = prepareSamples(data, config);

    // Should have 2 samples (can't compute target for last one)
    expect(samples).toHaveLength(2);

    // First sample: price went from 100 to 110 = up = 1
    expect(samples[0].target).toBe(1);

    // Second sample: price went from 110 to 105 = down = 0
    expect(samples[1].target).toBe(0);
  });

  it("extracts correct features", () => {
    const data = generateData(10);
    const config: ModelConfig = {
      modelType: "logistic",
      features: ["ret_1", "vol_20", "rsi_14"],
      targetType: "direction",
      lookforward: 1,
    };

    const samples = prepareSamples(data, config);

    // Each sample should have 3 features
    expect(samples[0].features).toHaveLength(3);
    expect(samples[0].featureNames).toEqual(["ret_1", "vol_20", "rsi_14"]);
  });

  it("respects lookforward parameter", () => {
    const data = generateData(20);
    const config: ModelConfig = {
      modelType: "logistic",
      features: ["ret_1"],
      targetType: "direction",
      lookforward: 5,
    };

    const samples = prepareSamples(data, config);

    // Should have 15 samples (20 - 5 lookforward)
    expect(samples).toHaveLength(15);
  });
});

describe("normalizeFeatures", () => {
  it("normalizes to zero mean and unit variance", () => {
    const samples: LabeledSample[] = [
      { timestamp: new Date(), features: [10, 100], featureNames: ["a", "b"], target: 1, price: 100 },
      { timestamp: new Date(), features: [20, 200], featureNames: ["a", "b"], target: 0, price: 100 },
      { timestamp: new Date(), features: [30, 300], featureNames: ["a", "b"], target: 1, price: 100 },
    ];

    const { normalized, means, stds } = normalizeFeatures(samples);

    // Check means
    expect(means[0]).toBeCloseTo(20, 5);
    expect(means[1]).toBeCloseTo(200, 5);

    // Check that normalized features have ~zero mean
    const normMean0 = normalized.reduce((sum, s) => sum + s.features[0], 0) / normalized.length;
    const normMean1 = normalized.reduce((sum, s) => sum + s.features[1], 0) / normalized.length;
    expect(normMean0).toBeCloseTo(0, 5);
    expect(normMean1).toBeCloseTo(0, 5);
  });
});

describe("createWalkForwardSplits", () => {
  it("creates non-overlapping train/test splits", () => {
    const samples: LabeledSample[] = [];
    for (let i = 0; i < 200; i++) {
      samples.push({
        timestamp: new Date(i * 1000),
        features: [i],
        featureNames: ["x"],
        target: i % 2,
        price: 100,
      });
    }

    const splits = createWalkForwardSplits(samples, {
      trainRatio: 0.7,
      minTrainSize: 50,
      stepSize: 30,
    });

    expect(splits.length).toBeGreaterThan(0);

    // Check that train always comes before test (no lookahead)
    for (const split of splits) {
      const lastTrainTime = split.train[split.train.length - 1].timestamp.getTime();
      const firstTestTime = split.test[0].timestamp.getTime();
      expect(lastTrainTime).toBeLessThan(firstTestTime);
    }
  });

  it("train size grows with each fold", () => {
    const samples: LabeledSample[] = [];
    for (let i = 0; i < 300; i++) {
      samples.push({
        timestamp: new Date(i * 1000),
        features: [i],
        featureNames: ["x"],
        target: i % 2,
        price: 100,
      });
    }

    const splits = createWalkForwardSplits(samples, {
      trainRatio: 0.7,
      minTrainSize: 50,
      stepSize: 30,
    });

    // Each fold should have more training data than the previous
    for (let i = 1; i < splits.length; i++) {
      expect(splits[i].train.length).toBeGreaterThan(splits[i - 1].train.length);
    }
  });
});

// ============================================
// MODEL TESTS
// ============================================

describe("sigmoid", () => {
  it("returns 0.5 for input 0", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 5);
  });

  it("returns values between 0 and 1", () => {
    expect(sigmoid(-10)).toBeGreaterThan(0);
    expect(sigmoid(-10)).toBeLessThan(0.5);
    expect(sigmoid(10)).toBeGreaterThan(0.5);
    expect(sigmoid(10)).toBeLessThanOrEqual(1);
    // Extreme values still bounded
    expect(sigmoid(-500)).toBeGreaterThanOrEqual(0);
    expect(sigmoid(500)).toBeLessThanOrEqual(1);
  });
});

describe("LogisticRegression", () => {
  it("trains without errors", () => {
    const samples: LabeledSample[] = [];
    for (let i = 0; i < 100; i++) {
      samples.push({
        timestamp: new Date(),
        features: [i / 100, (i % 2) * 0.5],
        featureNames: ["x1", "x2"],
        target: i > 50 ? 1 : 0,
        price: 100,
      });
    }

    const { normalized, means, stds } = normalizeFeatures(samples);
    const config: ModelConfig = {
      modelType: "logistic",
      features: ["ret_1", "rsi_14"],
      targetType: "direction",
      lookforward: 1,
      epochs: 50,
    };

    const { trainedModel } = trainModel(config, normalized, means, stds);

    expect(trainedModel.weights).toHaveLength(2);
    expect(typeof trainedModel.bias).toBe("number");
  });

  it("learns a simple pattern", () => {
    // Create data where x1 > 0.5 means target = 1
    const samples: LabeledSample[] = [];
    for (let i = 0; i < 200; i++) {
      const x1 = Math.random();
      samples.push({
        timestamp: new Date(),
        features: [x1],
        featureNames: ["x1"],
        target: x1 > 0.5 ? 1 : 0,
        price: 100,
      });
    }

    const { normalized, means, stds } = normalizeFeatures(samples);
    const config: ModelConfig = {
      modelType: "logistic",
      features: ["ret_1"],
      targetType: "direction",
      lookforward: 1,
      epochs: 200,
      learningRate: 0.1,
    };

    const { model } = trainModel(config, normalized, means, stds);

    // Test on new data
    const testSamples: LabeledSample[] = [
      { timestamp: new Date(), features: [0.1], featureNames: ["x1"], target: 0, price: 100 },
      { timestamp: new Date(), features: [0.9], featureNames: ["x1"], target: 1, price: 100 },
    ];
    const testNorm = applyNormalization(testSamples, means, stds);
    const predictions = model.predict(testNorm);

    // Should predict 0 for x1=0.1 and 1 for x1=0.9
    expect(predictions[0].prediction).toBe(0);
    expect(predictions[1].prediction).toBe(1);
  });
});

// ============================================
// EVALUATION TESTS
// ============================================

describe("computeConfusionMatrix", () => {
  it("computes correct confusion matrix", () => {
    const predictions = [
      { timestamp: new Date(), probability: 0.8, prediction: 1, actual: 1 }, // TP
      { timestamp: new Date(), probability: 0.9, prediction: 1, actual: 1 }, // TP
      { timestamp: new Date(), probability: 0.7, prediction: 1, actual: 0 }, // FP
      { timestamp: new Date(), probability: 0.2, prediction: 0, actual: 0 }, // TN
      { timestamp: new Date(), probability: 0.3, prediction: 0, actual: 1 }, // FN
    ];

    const cm = computeConfusionMatrix(predictions);

    expect(cm.truePositive).toBe(2);
    expect(cm.trueNegative).toBe(1);
    expect(cm.falsePositive).toBe(1);
    expect(cm.falseNegative).toBe(1);
  });
});

describe("computeClassificationMetrics", () => {
  it("computes accuracy correctly", () => {
    const predictions = [
      { timestamp: new Date(), probability: 0.8, prediction: 1, actual: 1 },
      { timestamp: new Date(), probability: 0.2, prediction: 0, actual: 0 },
      { timestamp: new Date(), probability: 0.7, prediction: 1, actual: 0 },
      { timestamp: new Date(), probability: 0.3, prediction: 0, actual: 0 },
    ];

    const metrics = computeClassificationMetrics(predictions);

    // 3 out of 4 correct
    expect(metrics.accuracy).toBeCloseTo(0.75, 2);
  });

  it("computes precision and recall correctly", () => {
    const predictions = [
      { timestamp: new Date(), probability: 0.8, prediction: 1, actual: 1 }, // TP
      { timestamp: new Date(), probability: 0.9, prediction: 1, actual: 1 }, // TP
      { timestamp: new Date(), probability: 0.7, prediction: 1, actual: 0 }, // FP
      { timestamp: new Date(), probability: 0.3, prediction: 0, actual: 1 }, // FN
    ];

    const metrics = computeClassificationMetrics(predictions);

    // Precision = TP / (TP + FP) = 2 / 3
    expect(metrics.precision).toBeCloseTo(2 / 3, 2);

    // Recall = TP / (TP + FN) = 2 / 3
    expect(metrics.recall).toBeCloseTo(2 / 3, 2);
  });
});

describe("computeCalibration", () => {
  it("creates correct number of buckets", () => {
    const predictions = Array(100).fill(null).map((_, i) => ({
      timestamp: new Date(),
      probability: i / 100,
      prediction: i >= 50 ? 1 : 0,
      actual: i % 2,
    }));

    const calibration = computeCalibration(predictions, 10);
    expect(calibration).toHaveLength(10);
  });
});

// ============================================
// PIPELINE TESTS
// ============================================

describe("runWalkForwardTraining", () => {
  it("runs complete pipeline without errors", () => {
    const data = generateData(300, "random");

    const result = runWalkForwardTraining(
      data,
      {
        features: ["ret_1", "rsi_14"],
        epochs: 20,
      },
      {
        minTrainSize: 50,
        stepSize: 30,
      }
    );

    expect(result.folds.length).toBeGreaterThan(0);
    expect(result.allPredictions.length).toBeGreaterThan(0);
    expect(result.aggregateMetrics.accuracy).toBeGreaterThanOrEqual(0);
    expect(result.aggregateMetrics.accuracy).toBeLessThanOrEqual(1);
  });

  it("no lookahead: predictions only use past data", () => {
    const data = generateData(200);

    const result = runWalkForwardTraining(
      data,
      { features: ["ret_1"], epochs: 10 },
      { minTrainSize: 50, stepSize: 30 }
    );

    // For each fold, verify train data is before test data
    for (const fold of result.folds) {
      const lastTrainTime = fold.split.trainEnd.getTime();
      const firstTestTime = fold.split.testStart.getTime();
      expect(lastTrainTime).toBeLessThan(firstTestTime);
    }
  });
});
