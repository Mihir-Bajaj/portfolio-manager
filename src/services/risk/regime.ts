/**
 * Regime Detection
 * 
 * Uses KMeans clustering to identify market regimes:
 * - Risk-on: Trending up, low volatility
 * - Risk-off: Trending down, high volatility
 * - Chop: Sideways, medium volatility
 */

import { kmeans } from "ml-kmeans";
import type { RegimeState, RegimeType, RegimeConfig } from "./types";
import { DEFAULT_REGIME_CONFIG } from "./types";

export interface RegimeFeatures {
  timestamp: Date;
  avgReturn: number;    // Average return over lookback
  volatility: number;   // Volatility over lookback
  drawdown: number;     // Current drawdown from peak
  price: number;
}

/**
 * Calculate regime features from price series
 */
export function calculateRegimeFeatures(
  prices: number[],
  timestamps: Date[],
  lookbackWindow: number = 20
): RegimeFeatures[] {
  const features: RegimeFeatures[] = [];

  // Calculate returns
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
  }

  // Track peak for drawdown
  let peak = prices[0];

  for (let i = lookbackWindow; i < prices.length; i++) {
    const windowReturns = returns.slice(i - lookbackWindow, i);
    
    // Average return
    const avgReturn = windowReturns.reduce((a, b) => a + b, 0) / lookbackWindow;
    
    // Volatility (std of returns)
    const mean = avgReturn;
    const variance = windowReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / lookbackWindow;
    const volatility = Math.sqrt(variance);
    
    // Drawdown
    peak = Math.max(peak, prices[i]);
    const drawdown = (peak - prices[i]) / peak;

    features.push({
      timestamp: timestamps[i],
      avgReturn,
      volatility,
      drawdown,
      price: prices[i],
    });
  }

  return features;
}

/**
 * Normalize features for clustering
 */
function normalizeFeatures(features: RegimeFeatures[]): {
  normalized: number[][];
  means: number[];
  stds: number[];
} {
  if (features.length === 0) {
    return { normalized: [], means: [], stds: [] };
  }

  // Extract feature vectors
  const vectors = features.map((f) => [f.avgReturn, f.volatility, f.drawdown]);

  // Calculate means
  const means = [0, 0, 0];
  for (const v of vectors) {
    means[0] += v[0];
    means[1] += v[1];
    means[2] += v[2];
  }
  means[0] /= vectors.length;
  means[1] /= vectors.length;
  means[2] /= vectors.length;

  // Calculate stds
  const stds = [0, 0, 0];
  for (const v of vectors) {
    stds[0] += (v[0] - means[0]) ** 2;
    stds[1] += (v[1] - means[1]) ** 2;
    stds[2] += (v[2] - means[2]) ** 2;
  }
  stds[0] = Math.sqrt(stds[0] / vectors.length) || 1;
  stds[1] = Math.sqrt(stds[1] / vectors.length) || 1;
  stds[2] = Math.sqrt(stds[2] / vectors.length) || 1;

  // Normalize
  const normalized = vectors.map((v) => [
    (v[0] - means[0]) / stds[0],
    (v[1] - means[1]) / stds[1],
    (v[2] - means[2]) / stds[2],
  ]);

  return { normalized, means, stds };
}

/**
 * Label clusters as regime types based on their characteristics
 */
function labelClusters(
  centroids: number[][],
  means: number[],
  stds: number[]
): RegimeType[] {
  // Denormalize centroids to interpret them
  const denormalized = centroids.map((c) => ({
    avgReturn: c[0] * stds[0] + means[0],
    volatility: c[1] * stds[1] + means[1],
    drawdown: c[2] * stds[2] + means[2],
  }));

  // Sort by average return to identify regimes
  const indexed = denormalized.map((c, i) => ({ ...c, index: i }));
  indexed.sort((a, b) => b.avgReturn - a.avgReturn);

  const labels: RegimeType[] = new Array(centroids.length);

  // Highest return = risk_on
  labels[indexed[0].index] = "risk_on";
  
  // Lowest return = risk_off
  labels[indexed[indexed.length - 1].index] = "risk_off";
  
  // Middle = chop
  if (indexed.length > 2) {
    labels[indexed[1].index] = "chop";
  }

  return labels;
}

/**
 * Run KMeans clustering to detect regimes
 */
export function detectRegimes(
  prices: number[],
  timestamps: Date[],
  config: RegimeConfig = DEFAULT_REGIME_CONFIG
): RegimeState[] {
  const features = calculateRegimeFeatures(prices, timestamps, config.lookbackWindow);

  if (features.length < config.minSamples) {
    // Not enough data - return all as "chop"
    return features.map((f) => ({
      timestamp: f.timestamp,
      regime: "chop" as RegimeType,
      confidence: 0.5,
      features: {
        avgReturn: f.avgReturn,
        volatility: f.volatility,
        drawdown: f.drawdown,
      },
    }));
  }

  // Normalize features
  const { normalized, means, stds } = normalizeFeatures(features);

  // Run KMeans
  const result = kmeans(normalized, config.numClusters, {
    initialization: "kmeans++",
    maxIterations: 100,
  });

  // Label clusters
  const clusterLabels = labelClusters(result.centroids, means, stds);

  // Map each point to its regime
  const regimeStates: RegimeState[] = [];

  for (let i = 0; i < features.length; i++) {
    const cluster = result.clusters[i];
    const regime = clusterLabels[cluster];

    // Calculate confidence based on distance to centroid
    const point = normalized[i];
    const centroid = result.centroids[cluster];
    const distance = Math.sqrt(
      (point[0] - centroid[0]) ** 2 +
      (point[1] - centroid[1]) ** 2 +
      (point[2] - centroid[2]) ** 2
    );
    
    // Convert distance to confidence (higher distance = lower confidence)
    const confidence = Math.max(0.1, 1 - distance / 3);

    regimeStates.push({
      timestamp: features[i].timestamp,
      regime,
      confidence,
      features: {
        avgReturn: features[i].avgReturn,
        volatility: features[i].volatility,
        drawdown: features[i].drawdown,
      },
    });
  }

  return regimeStates;
}

/**
 * Get the current regime
 */
export function getCurrentRegime(regimeStates: RegimeState[]): RegimeState | null {
  if (regimeStates.length === 0) return null;
  return regimeStates[regimeStates.length - 1];
}

/**
 * Detect regime flips (transitions)
 */
export function detectRegimeFlips(
  regimeStates: RegimeState[]
): { timestamp: Date; from: RegimeType; to: RegimeType }[] {
  const flips: { timestamp: Date; from: RegimeType; to: RegimeType }[] = [];

  for (let i = 1; i < regimeStates.length; i++) {
    if (regimeStates[i].regime !== regimeStates[i - 1].regime) {
      flips.push({
        timestamp: regimeStates[i].timestamp,
        from: regimeStates[i - 1].regime,
        to: regimeStates[i].regime,
      });
    }
  }

  return flips;
}

/**
 * Get regime statistics
 */
export function getRegimeStats(regimeStates: RegimeState[]): {
  regime: RegimeType;
  count: number;
  percentage: number;
  avgVolatility: number;
  avgReturn: number;
}[] {
  const stats = new Map<RegimeType, { count: number; totalVol: number; totalRet: number }>();

  for (const state of regimeStates) {
    const existing = stats.get(state.regime) || { count: 0, totalVol: 0, totalRet: 0 };
    stats.set(state.regime, {
      count: existing.count + 1,
      totalVol: existing.totalVol + state.features.volatility,
      totalRet: existing.totalRet + state.features.avgReturn,
    });
  }

  const total = regimeStates.length;
  const result: ReturnType<typeof getRegimeStats> = [];

  for (const [regime, data] of stats) {
    result.push({
      regime,
      count: data.count,
      percentage: data.count / total,
      avgVolatility: data.totalVol / data.count,
      avgReturn: data.totalRet / data.count,
    });
  }

  return result.sort((a, b) => b.count - a.count);
}
