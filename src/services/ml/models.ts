/**
 * ML Models
 * 
 * Simple implementations of logistic regression and ridge regression
 * for direction classification and volatility prediction.
 */

import type { LabeledSample, TrainedModel, ModelConfig, Prediction } from "./types";

/**
 * Sigmoid activation function
 */
export function sigmoid(x: number): number {
  // Clip to prevent overflow
  const clipped = Math.max(-500, Math.min(500, x));
  return 1 / (1 + Math.exp(-clipped));
}

/**
 * Logistic Regression with Gradient Descent
 * 
 * Binary classification: P(y=1|x) = sigmoid(w·x + b)
 * Loss: Binary Cross-Entropy with L2 regularization
 */
export class LogisticRegression {
  private weights: number[] = [];
  private bias: number = 0;
  private featureMeans: number[] = [];
  private featureStds: number[] = [];
  private config: ModelConfig;

  constructor(config: ModelConfig) {
    this.config = config;
  }

  /**
   * Train the model using mini-batch gradient descent
   */
  train(
    samples: LabeledSample[],
    means: number[],
    stds: number[]
  ): TrainedModel {
    const {
      learningRate = 0.01,
      regularization = 0.001,
      epochs = 100,
    } = this.config;

    this.featureMeans = means;
    this.featureStds = stds;

    const numFeatures = samples[0].features.length;
    
    // Initialize weights (Xavier initialization)
    this.weights = new Array(numFeatures).fill(0).map(
      () => (Math.random() - 0.5) * Math.sqrt(2 / numFeatures)
    );
    this.bias = 0;

    // Training loop
    for (let epoch = 0; epoch < epochs; epoch++) {
      // Compute gradients over all samples (batch gradient descent)
      const gradWeights = new Array(numFeatures).fill(0);
      let gradBias = 0;
      let totalLoss = 0;

      for (const sample of samples) {
        // Forward pass
        const z = this.dotProduct(sample.features, this.weights) + this.bias;
        const prediction = sigmoid(z);
        const error = prediction - sample.target;

        // Accumulate loss (binary cross-entropy)
        const eps = 1e-15;
        const loss = -(
          sample.target * Math.log(prediction + eps) +
          (1 - sample.target) * Math.log(1 - prediction + eps)
        );
        totalLoss += loss;

        // Accumulate gradients
        for (let i = 0; i < numFeatures; i++) {
          gradWeights[i] += error * sample.features[i];
        }
        gradBias += error;
      }

      // Average gradients and add regularization
      const n = samples.length;
      for (let i = 0; i < numFeatures; i++) {
        gradWeights[i] = gradWeights[i] / n + regularization * this.weights[i];
      }
      gradBias /= n;

      // Update weights
      for (let i = 0; i < numFeatures; i++) {
        this.weights[i] -= learningRate * gradWeights[i];
      }
      this.bias -= learningRate * gradBias;

      // Log progress every 10 epochs
      if ((epoch + 1) % 20 === 0 || epoch === 0) {
        const avgLoss = totalLoss / n;
        // console.log(`Epoch ${epoch + 1}/${epochs}, Loss: ${avgLoss.toFixed(4)}`);
      }
    }

    return {
      config: this.config,
      weights: [...this.weights],
      bias: this.bias,
      featureMeans: this.featureMeans,
      featureStds: this.featureStds,
      trainedAt: new Date(),
    };
  }

  /**
   * Make predictions on new samples
   */
  predict(samples: LabeledSample[]): Prediction[] {
    return samples.map((sample) => {
      // Normalize features using training normalization params
      const normalizedFeatures = sample.features.map(
        (f, i) => (f - this.featureMeans[i]) / this.featureStds[i]
      );

      const z = this.dotProduct(normalizedFeatures, this.weights) + this.bias;
      const probability = sigmoid(z);

      return {
        timestamp: sample.timestamp,
        probability,
        prediction: probability >= 0.5 ? 1 : 0,
        actual: sample.target,
      };
    });
  }

  /**
   * Predict from raw (unnormalized) features
   */
  predictRaw(features: number[], timestamp: Date): Prediction {
    const normalizedFeatures = features.map(
      (f, i) => (f - this.featureMeans[i]) / this.featureStds[i]
    );

    const z = this.dotProduct(normalizedFeatures, this.weights) + this.bias;
    const probability = sigmoid(z);

    return {
      timestamp,
      probability,
      prediction: probability >= 0.5 ? 1 : 0,
    };
  }

  /**
   * Load a trained model
   */
  loadModel(model: TrainedModel): void {
    this.weights = [...model.weights];
    this.bias = model.bias;
    this.featureMeans = [...model.featureMeans];
    this.featureStds = [...model.featureStds];
    this.config = model.config;
  }

  /**
   * Get feature importance (absolute weight values)
   */
  getFeatureImportance(): { feature: string; importance: number }[] {
    return this.config.features.map((name, i) => ({
      feature: name,
      importance: Math.abs(this.weights[i]),
    })).sort((a, b) => b.importance - a.importance);
  }

  /**
   * Get model coefficients for interpretability
   */
  getCoefficients(): { feature: string; coefficient: number }[] {
    return this.config.features.map((name, i) => ({
      feature: name,
      coefficient: this.weights[i],
    }));
  }

  private dotProduct(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
}

/**
 * Factory function to create and train a model
 */
export function trainModel(
  config: ModelConfig,
  samples: LabeledSample[],
  means: number[],
  stds: number[]
): { model: LogisticRegression; trainedModel: TrainedModel } {
  const model = new LogisticRegression(config);
  const trainedModel = model.train(samples, means, stds);
  return { model, trainedModel };
}

/**
 * Load a model from saved state
 */
export function loadModel(trainedModel: TrainedModel): LogisticRegression {
  const model = new LogisticRegression(trainedModel.config);
  model.loadModel(trainedModel);
  return model;
}
