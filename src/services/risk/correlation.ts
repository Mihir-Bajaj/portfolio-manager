/**
 * Correlation Analysis
 * 
 * Rolling correlation matrices and diversification scoring.
 */

import type { CorrelationMatrix, DiversificationScore } from "./types";

/**
 * Calculate Pearson correlation between two series
 */
export function calculateCorrelation(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 2) return 0;

  const n = x.length;
  
  // Calculate means
  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;

  // Calculate correlation components
  let numerator = 0;
  let denomX = 0;
  let denomY = 0;

  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    numerator += dx * dy;
    denomX += dx * dx;
    denomY += dy * dy;
  }

  const denominator = Math.sqrt(denomX * denomY);
  if (denominator === 0) return 0;

  return numerator / denominator;
}

/**
 * Calculate returns from price series (for correlation)
 */
function calculateReturnsForCorr(prices: number[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
  }
  return returns;
}

/**
 * Calculate correlation matrix for multiple assets
 */
export function calculateCorrelationMatrix(
  priceData: Map<string, number[]>,
  timestamp: Date
): CorrelationMatrix {
  const symbols = Array.from(priceData.keys());
  const n = symbols.length;

  // Calculate returns for each asset
  const returns = new Map<string, number[]>();
  for (const [symbol, prices] of priceData) {
    returns.set(symbol, calculateReturnsForCorr(prices));
  }

  // Build correlation matrix
  const matrix: number[][] = [];
  let sumCorrelation = 0;
  let pairCount = 0;

  for (let i = 0; i < n; i++) {
    matrix[i] = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        matrix[i][j] = 1;
      } else {
        const returnsI = returns.get(symbols[i]) || [];
        const returnsJ = returns.get(symbols[j]) || [];
        
        // Use minimum overlapping length
        const minLen = Math.min(returnsI.length, returnsJ.length);
        const corr = calculateCorrelation(
          returnsI.slice(-minLen),
          returnsJ.slice(-minLen)
        );
        
        matrix[i][j] = corr;
        
        if (i < j) {
          sumCorrelation += corr;
          pairCount++;
        }
      }
    }
  }

  const avgCorrelation = pairCount > 0 ? sumCorrelation / pairCount : 0;

  return {
    timestamp,
    symbols,
    matrix,
    avgCorrelation,
  };
}

/**
 * Calculate rolling correlation matrices
 */
export function calculateRollingCorrelations(
  priceData: Map<string, { timestamp: Date; price: number }[]>,
  windowSize: number = 30 * 24 // 30 days of hourly data
): CorrelationMatrix[] {
  const results: CorrelationMatrix[] = [];
  const symbols = Array.from(priceData.keys());

  if (symbols.length < 2) return results;

  // Find the common date range
  const allData = symbols.map((s) => priceData.get(s) || []);
  const minLength = Math.min(...allData.map((d) => d.length));

  if (minLength < windowSize) return results;

  // Calculate correlation for each window
  for (let i = windowSize; i <= minLength; i += 24) { // Step by 1 day
    const windowData = new Map<string, number[]>();
    
    for (const symbol of symbols) {
      const data = priceData.get(symbol) || [];
      const windowPrices = data.slice(i - windowSize, i).map((d) => d.price);
      windowData.set(symbol, windowPrices);
    }

    const timestamp = allData[0][i - 1]?.timestamp || new Date();
    const matrix = calculateCorrelationMatrix(windowData, timestamp);
    results.push(matrix);
  }

  return results;
}

/**
 * Calculate diversification score
 * Higher score = better diversification (lower correlations)
 */
export function calculateDiversificationScore(
  currentMatrix: CorrelationMatrix,
  previousMatrix?: CorrelationMatrix,
  spikeThreshold: number = 0.2 // Alert if correlation increases by this much
): DiversificationScore {
  // Diversification score = 1 - average correlation
  // Higher is better (lower correlations = more diversification)
  const score = Math.max(0, 1 - currentMatrix.avgCorrelation);

  // Calculate change from previous
  const correlationChange = previousMatrix
    ? currentMatrix.avgCorrelation - previousMatrix.avgCorrelation
    : 0;

  // Alert if correlation spiked
  const alert = correlationChange > spikeThreshold;

  return {
    timestamp: currentMatrix.timestamp,
    score,
    avgCorrelation: currentMatrix.avgCorrelation,
    correlationChange,
    alert,
  };
}

/**
 * Detect correlation spikes
 */
export function detectCorrelationSpikes(
  matrices: CorrelationMatrix[],
  threshold: number = 0.2
): { timestamp: Date; change: number; from: number; to: number }[] {
  const spikes: { timestamp: Date; change: number; from: number; to: number }[] = [];

  for (let i = 1; i < matrices.length; i++) {
    const change = matrices[i].avgCorrelation - matrices[i - 1].avgCorrelation;
    
    if (change > threshold) {
      spikes.push({
        timestamp: matrices[i].timestamp,
        change,
        from: matrices[i - 1].avgCorrelation,
        to: matrices[i].avgCorrelation,
      });
    }
  }

  return spikes;
}

/**
 * Format correlation matrix for display
 */
export function formatCorrelationMatrix(matrix: CorrelationMatrix): string {
  const { symbols, matrix: m } = matrix;
  const n = symbols.length;

  // Header
  let output = "        " + symbols.map((s) => s.padStart(8)).join("") + "\n";

  // Rows
  for (let i = 0; i < n; i++) {
    output += symbols[i].padEnd(8);
    for (let j = 0; j < n; j++) {
      output += m[i][j].toFixed(2).padStart(8);
    }
    output += "\n";
  }

  return output;
}
