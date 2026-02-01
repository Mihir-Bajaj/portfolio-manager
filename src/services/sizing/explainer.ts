/**
 * Position Sizing Explainer
 * 
 * Generates human-readable explanations for position sizing decisions.
 * "Why this size?" is crucial for building user trust and understanding.
 */

import type { 
  SizingInput, 
  PositionSize, 
  SizingExplanation, 
  SizingFactor,
  VolatilityTargetConfig,
  DrawdownConfig,
  KellyConfig,
} from "./types";
import { DEFAULT_VOL_TARGET_CONFIG, DEFAULT_DRAWDOWN_CONFIG, DEFAULT_KELLY_CONFIG } from "./types";

/**
 * Generate explanation for a position size
 */
export function explainPositionSize(
  input: SizingInput,
  result: PositionSize,
  configs: {
    volTarget?: VolatilityTargetConfig;
    drawdown?: DrawdownConfig;
    kelly?: KellyConfig;
  } = {}
): SizingExplanation {
  const factors: SizingFactor[] = [];
  const volConfig = configs.volTarget || DEFAULT_VOL_TARGET_CONFIG;
  const ddConfig = configs.drawdown || DEFAULT_DRAWDOWN_CONFIG;

  // Factor 1: Volatility
  const volImpact = input.currentVolatility > volConfig.targetVolatility 
    ? "decrease" 
    : input.currentVolatility < volConfig.targetVolatility * 0.5 
      ? "increase" 
      : "neutral";

  factors.push({
    name: "Asset Volatility",
    value: `${(input.currentVolatility * 100).toFixed(1)}% annualized`,
    impact: volImpact,
    description: volImpact === "decrease"
      ? `High volatility (${(input.currentVolatility * 100).toFixed(0)}%) vs ${(volConfig.targetVolatility * 100).toFixed(0)}% target → smaller position`
      : volImpact === "increase"
        ? `Low volatility allows larger position to hit vol target`
        : `Volatility near target level`,
  });

  // Factor 2: Drawdown
  if (input.currentDrawdown > 0) {
    const ddImpact = input.currentDrawdown >= ddConfig.threshold1 ? "decrease" : "neutral";
    factors.push({
      name: "Current Drawdown",
      value: `${(input.currentDrawdown * 100).toFixed(1)}%`,
      impact: ddImpact,
      description: ddImpact === "decrease"
        ? `Drawdown exceeds ${(ddConfig.threshold1 * 100).toFixed(0)}% threshold → size reduced to ${(result.adjustments.drawdownMultiplier * 100).toFixed(0)}%`
        : `Drawdown within normal range`,
    });
  }

  // Factor 3: Regime
  if (input.regime) {
    const regimeImpact = input.regime === "risk_off" 
      ? "decrease" 
      : input.regime === "chop" 
        ? "decrease" 
        : "neutral";
    
    const regimeDesc: Record<string, string> = {
      risk_on: "Favorable market conditions → full position size",
      chop: "Choppy market → reduced position size",
      risk_off: "Risk-off environment → significantly reduced size",
    };

    factors.push({
      name: "Market Regime",
      value: input.regime.replace("_", " ").toUpperCase(),
      impact: regimeImpact,
      description: regimeDesc[input.regime],
    });
  }

  // Factor 4: Cap applied
  if (result.adjustments.capApplied) {
    factors.push({
      name: "Position Cap",
      value: `${(volConfig.maxLeverage * 100).toFixed(0)}% max`,
      impact: "decrease",
      description: "Raw size exceeded maximum allowed position → capped",
    });
  }

  // Factor 5: Kelly edge (if applicable)
  if (result.method === "kelly" && input.winRate && input.avgWin && input.avgLoss) {
    const edge = input.winRate * input.avgWin - (1 - input.winRate) * input.avgLoss;
    factors.push({
      name: "Edge (Expected Value)",
      value: `${(edge * 100).toFixed(2)}% per trade`,
      impact: edge > 0.02 ? "increase" : edge > 0 ? "neutral" : "decrease",
      description: edge > 0 
        ? `Positive edge of ${(edge * 100).toFixed(2)}% → Kelly sizing applies`
        : `Insufficient edge → no position`,
    });
  }

  // Factor 6: Model confidence
  if (input.modelConfidence !== undefined) {
    const confImpact = input.modelConfidence > 0.7 
      ? "increase" 
      : input.modelConfidence < 0.5 
        ? "decrease" 
        : "neutral";
    
    factors.push({
      name: "Model Confidence",
      value: `${(input.modelConfidence * 100).toFixed(0)}%`,
      impact: confImpact,
      description: confImpact === "decrease"
        ? "Low model confidence → reduced position or no trade"
        : confImpact === "increase"
          ? "High model confidence → sizing at full calculated level"
          : "Moderate confidence → standard sizing",
    });
  }

  // Generate summary
  const summary = generateSummary(input, result, factors);

  return {
    symbol: input.symbol,
    finalSize: result.adjustedSize,
    factors,
    summary,
  };
}

/**
 * Generate a concise summary string
 */
function generateSummary(
  input: SizingInput,
  result: PositionSize,
  factors: SizingFactor[]
): string {
  const parts: string[] = [];

  // Start with the result
  parts.push(`Position: ${(result.adjustedSize * 100).toFixed(1)}% of portfolio`);

  // Method
  const methodNames = {
    vol_target: "volatility targeting",
    kelly: "Kelly criterion",
    fixed: "fixed sizing",
  };
  parts.push(`Method: ${methodNames[result.method]}`);

  // Key factors
  const decreaseFactors = factors.filter((f) => f.impact === "decrease");
  const increaseFactors = factors.filter((f) => f.impact === "increase");

  if (decreaseFactors.length > 0) {
    const names = decreaseFactors.map((f) => f.name.toLowerCase()).join(", ");
    parts.push(`Reduced due to: ${names}`);
  }

  if (increaseFactors.length > 0) {
    const names = increaseFactors.map((f) => f.name.toLowerCase()).join(", ");
    parts.push(`Favorable: ${names}`);
  }

  return parts.join(". ") + ".";
}

/**
 * Generate comparison explanation between two sizing methods
 */
export function compareMethodsExplanation(
  volTargetSize: number,
  kellySize: number,
  input: SizingInput
): string {
  const diff = Math.abs(volTargetSize - kellySize);
  const larger = volTargetSize > kellySize ? "Vol Target" : "Kelly";
  const smaller = volTargetSize > kellySize ? "Kelly" : "Vol Target";

  if (diff < 0.01) {
    return "Both methods agree on similar position size.";
  }

  let explanation = `${larger} suggests ${(Math.max(volTargetSize, kellySize) * 100).toFixed(1)}%, `;
  explanation += `${smaller} suggests ${(Math.min(volTargetSize, kellySize) * 100).toFixed(1)}%. `;

  if (volTargetSize > kellySize) {
    explanation += "Kelly is more conservative due to edge calculations. ";
    explanation += "Using Kelly (more conservative) is recommended.";
  } else {
    explanation += "Vol Target is more conservative due to high asset volatility. ";
    explanation += "Using Vol Target (more conservative) is recommended.";
  }

  return explanation;
}

/**
 * Format explanation for display
 */
export function formatExplanation(explanation: SizingExplanation): string {
  let output = `\n📊 Position Sizing: ${explanation.symbol}\n`;
  output += `${"=".repeat(40)}\n\n`;
  output += `Final Size: ${(explanation.finalSize * 100).toFixed(1)}% of portfolio\n\n`;
  output += `Factors:\n`;

  for (const factor of explanation.factors) {
    const icon = factor.impact === "increase" ? "↑" : factor.impact === "decrease" ? "↓" : "→";
    output += `  ${icon} ${factor.name}: ${factor.value}\n`;
    output += `     ${factor.description}\n`;
  }

  output += `\n${explanation.summary}\n`;

  return output;
}
