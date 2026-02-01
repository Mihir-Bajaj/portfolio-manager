import { describe, it, expect } from "vitest";
import {
  calculateVolTargetSize,
  calculateMultiAssetVolTargetSizes,
  calculatePortfolioVolatility,
  getRegimeMultiplier,
} from "./volatility-target";
import {
  calculateDrawdownMultiplier,
  calculateCurrentDrawdown,
  getDrawdownRiskStatus,
} from "./drawdown";
import {
  calculateKellySize,
  calculateEdge,
  calculateKellyFromTrades,
  adjustKellyForConfidence,
} from "./kelly";
import {
  explainPositionSize,
  formatExplanation,
} from "./explainer";
import type { SizingInput, PositionSize } from "./types";
import { DEFAULT_VOL_TARGET_CONFIG, DEFAULT_DRAWDOWN_CONFIG, DEFAULT_KELLY_CONFIG } from "./types";

// ============================================
// VOLATILITY TARGETING TESTS
// ============================================

describe("calculateVolTargetSize", () => {
  it("produces correct size for exact target vol", () => {
    const size = calculateVolTargetSize(0.15, DEFAULT_VOL_TARGET_CONFIG);
    expect(size).toBeCloseTo(1.0, 2); // 15% / 15% = 1.0
  });

  it("reduces size for high volatility assets", () => {
    const size = calculateVolTargetSize(0.30, DEFAULT_VOL_TARGET_CONFIG);
    expect(size).toBeCloseTo(0.5, 2); // 15% / 30% = 0.5
  });

  it("increases size for low volatility assets (up to max leverage)", () => {
    const size = calculateVolTargetSize(0.075, DEFAULT_VOL_TARGET_CONFIG);
    expect(size).toBeCloseTo(1.0, 2); // Would be 2.0 but capped at maxLeverage=1.0
  });

  it("returns 0 for zero volatility", () => {
    const size = calculateVolTargetSize(0, DEFAULT_VOL_TARGET_CONFIG);
    expect(size).toBe(0);
  });

  it("respects max leverage cap", () => {
    const config = { ...DEFAULT_VOL_TARGET_CONFIG, maxLeverage: 0.5 };
    const size = calculateVolTargetSize(0.05, config);
    expect(size).toBeLessThanOrEqual(0.5);
  });
});

describe("calculateMultiAssetVolTargetSizes", () => {
  it("produces sizes for multiple assets", () => {
    const inputs: SizingInput[] = [
      { symbol: "BTC", currentVolatility: 0.50, currentDrawdown: 0 },
      { symbol: "ETH", currentVolatility: 0.75, currentDrawdown: 0 },
    ];

    const sizes = calculateMultiAssetVolTargetSizes(inputs);

    expect(sizes).toHaveLength(2);
    expect(sizes[0].symbol).toBe("BTC");
    expect(sizes[1].symbol).toBe("ETH");
    
    // BTC should have larger position (lower vol)
    expect(sizes[0].adjustedSize).toBeGreaterThan(sizes[1].adjustedSize);
  });

  it("normalizes sizes when total exceeds max leverage", () => {
    const inputs: SizingInput[] = [
      { symbol: "A", currentVolatility: 0.05, currentDrawdown: 0 },
      { symbol: "B", currentVolatility: 0.05, currentDrawdown: 0 },
    ];

    const sizes = calculateMultiAssetVolTargetSizes(inputs, DEFAULT_VOL_TARGET_CONFIG, true);
    const total = sizes.reduce((sum, s) => sum + s.adjustedSize, 0);

    expect(total).toBeLessThanOrEqual(DEFAULT_VOL_TARGET_CONFIG.maxLeverage);
  });
});

describe("calculatePortfolioVolatility", () => {
  it("calculates correctly with correlation matrix", () => {
    const sizes = [0.5, 0.5];
    const vols = [0.20, 0.20];
    const corr = [[1, 0.5], [0.5, 1]];

    const portVol = calculatePortfolioVolatility(sizes, vols, corr);

    // Portfolio variance = 0.5^2 * 0.2^2 + 0.5^2 * 0.2^2 + 2 * 0.5 * 0.5 * 0.2 * 0.2 * 0.5
    // = 0.01 + 0.01 + 0.01 = 0.03
    // Portfolio vol = sqrt(0.03) ≈ 0.173
    expect(portVol).toBeCloseTo(0.173, 2);
  });

  it("returns conservative estimate without correlation", () => {
    const sizes = [0.5, 0.5];
    const vols = [0.20, 0.20];

    const portVol = calculatePortfolioVolatility(sizes, vols);

    // Without correlation, assumes perfect correlation = sum of weighted vols
    expect(portVol).toBeCloseTo(0.20, 2);
  });
});

describe("getRegimeMultiplier", () => {
  it("returns 1.0 for risk_on", () => {
    expect(getRegimeMultiplier("risk_on")).toBe(1.0);
  });

  it("returns 0.5 for chop", () => {
    expect(getRegimeMultiplier("chop")).toBe(0.5);
  });

  it("returns 0.25 for risk_off", () => {
    expect(getRegimeMultiplier("risk_off")).toBe(0.25);
  });
});

// ============================================
// DRAWDOWN TESTS
// ============================================

describe("calculateDrawdownMultiplier", () => {
  it("returns 1.0 for no drawdown", () => {
    expect(calculateDrawdownMultiplier(0)).toBe(1.0);
  });

  it("returns reduced multiplier at threshold1", () => {
    const mult = calculateDrawdownMultiplier(0.10); // 10%
    expect(mult).toBeCloseTo(0.5, 2);
  });

  it("returns further reduced at threshold2", () => {
    const mult = calculateDrawdownMultiplier(0.20); // 20%
    expect(mult).toBeCloseTo(0.25, 2);
  });

  it("returns 0 at max threshold", () => {
    expect(calculateDrawdownMultiplier(0.30)).toBe(0);
  });

  it("returns 0 beyond max threshold", () => {
    expect(calculateDrawdownMultiplier(0.50)).toBe(0);
  });

  it("interpolates between thresholds", () => {
    const mult = calculateDrawdownMultiplier(0.15); // Halfway between 10% and 20%
    expect(mult).toBeGreaterThan(0.25);
    expect(mult).toBeLessThan(0.5);
  });
});

describe("calculateCurrentDrawdown", () => {
  it("returns 0 for flat equity", () => {
    expect(calculateCurrentDrawdown([100, 100, 100])).toBe(0);
  });

  it("returns 0 for continuously rising equity", () => {
    expect(calculateCurrentDrawdown([100, 110, 120])).toBe(0);
  });

  it("calculates correct drawdown", () => {
    const dd = calculateCurrentDrawdown([100, 110, 99]); // Peak 110, current 99
    expect(dd).toBeCloseTo((110 - 99) / 110, 4);
  });
});

describe("getDrawdownRiskStatus", () => {
  it("returns normal for low drawdown", () => {
    const status = getDrawdownRiskStatus(0.02);
    expect(status.status).toBe("normal");
    expect(status.multiplier).toBe(1.0);
  });

  it("returns warning at threshold1", () => {
    const status = getDrawdownRiskStatus(0.12);
    expect(status.status).toBe("warning");
    expect(status.multiplier).toBeLessThan(0.5);
  });

  it("returns stopped at max threshold", () => {
    const status = getDrawdownRiskStatus(0.35);
    expect(status.status).toBe("stopped");
    expect(status.multiplier).toBe(0);
  });
});

// ============================================
// KELLY TESTS
// ============================================

describe("calculateKellySize", () => {
  it("returns 0 for no edge", () => {
    // 50% win rate with 1:1 payout = no edge
    const size = calculateKellySize(0.5, 0.01, 0.01);
    expect(size).toBe(0);
  });

  it("returns positive size for positive edge", () => {
    // 65% win rate with 2:1 payout = strong positive edge
    // Edge = 0.65 * 0.04 - 0.35 * 0.02 = 0.026 - 0.007 = 0.019 > minEdge
    const size = calculateKellySize(0.65, 0.04, 0.02);
    expect(size).toBeGreaterThan(0);
  });

  it("respects max position cap", () => {
    // Very high edge scenario
    const size = calculateKellySize(0.9, 0.10, 0.01, DEFAULT_KELLY_CONFIG);
    expect(size).toBeLessThanOrEqual(DEFAULT_KELLY_CONFIG.maxPosition);
  });

  it("applies half-Kelly when configured", () => {
    const fullConfig = { ...DEFAULT_KELLY_CONFIG, halfKelly: false, minEdge: 0, maxPosition: 1.0 };
    const halfConfig = { ...DEFAULT_KELLY_CONFIG, halfKelly: true, minEdge: 0, maxPosition: 1.0 };

    // 70% win rate with 2:1 payout = strong edge
    const fullSize = calculateKellySize(0.7, 0.04, 0.02, fullConfig);
    const halfSize = calculateKellySize(0.7, 0.04, 0.02, halfConfig);

    expect(fullSize).toBeGreaterThan(0);
    expect(halfSize).toBeGreaterThan(0);
    expect(halfSize).toBeLessThan(fullSize);
    expect(halfSize).toBeCloseTo(fullSize / 2, 5);
  });
});

describe("calculateEdge", () => {
  it("returns 0 for fair game", () => {
    expect(calculateEdge(0.5, 0.01, 0.01)).toBe(0);
  });

  it("returns positive for edge", () => {
    const edge = calculateEdge(0.6, 0.02, 0.02);
    expect(edge).toBeGreaterThan(0);
  });

  it("returns negative for negative edge", () => {
    const edge = calculateEdge(0.4, 0.02, 0.02);
    expect(edge).toBeLessThan(0);
  });
});

describe("calculateKellyFromTrades", () => {
  it("calculates Kelly from trade history", () => {
    const trades = [
      { pnl: 0.02 },
      { pnl: 0.03 },
      { pnl: -0.01 },
      { pnl: 0.02 },
      { pnl: -0.02 },
    ];

    const result = calculateKellyFromTrades(trades);

    expect(result.winRate).toBeCloseTo(0.6, 2);
    expect(result.avgWin).toBeGreaterThan(0);
    expect(result.avgLoss).toBeGreaterThan(0);
    expect(result.edge).toBeGreaterThan(0);
  });
});

describe("adjustKellyForConfidence", () => {
  it("returns 0 for low confidence", () => {
    expect(adjustKellyForConfidence(0.10, 0.3, 0.5)).toBe(0);
  });

  it("returns full size for high confidence", () => {
    expect(adjustKellyForConfidence(0.10, 1.0, 0.5)).toBeCloseTo(0.10, 4);
  });

  it("scales linearly with confidence", () => {
    const size = adjustKellyForConfidence(0.10, 0.75, 0.5);
    expect(size).toBeCloseTo(0.05, 2); // 75% is halfway from 50% to 100%
  });
});

// ============================================
// EXPLAINER TESTS
// ============================================

describe("explainPositionSize", () => {
  it("generates explanation with factors", () => {
    const input: SizingInput = {
      symbol: "BTC",
      currentVolatility: 0.50,
      currentDrawdown: 0.05,
      regime: "risk_on",
    };

    const result: PositionSize = {
      symbol: "BTC",
      rawSize: 0.30,
      adjustedSize: 0.28,
      method: "vol_target",
      adjustments: {
        drawdownMultiplier: 0.95,
        regimeMultiplier: 1.0,
        capApplied: false,
      },
    };

    const explanation = explainPositionSize(input, result);

    expect(explanation.symbol).toBe("BTC");
    expect(explanation.finalSize).toBe(0.28);
    expect(explanation.factors.length).toBeGreaterThan(0);
    expect(explanation.summary).toBeTruthy();
  });

  it("includes regime factor when present", () => {
    const input: SizingInput = {
      symbol: "ETH",
      currentVolatility: 0.75,
      currentDrawdown: 0,
      regime: "risk_off",
    };

    const result: PositionSize = {
      symbol: "ETH",
      rawSize: 0.20,
      adjustedSize: 0.05,
      method: "vol_target",
      adjustments: {
        drawdownMultiplier: 1.0,
        regimeMultiplier: 0.25,
        capApplied: false,
      },
    };

    const explanation = explainPositionSize(input, result);
    const regimeFactor = explanation.factors.find((f) => f.name === "Market Regime");

    expect(regimeFactor).toBeDefined();
    expect(regimeFactor?.impact).toBe("decrease");
  });
});

describe("formatExplanation", () => {
  it("produces readable output", () => {
    const explanation = {
      symbol: "BTC",
      finalSize: 0.25,
      factors: [
        {
          name: "Asset Volatility",
          value: "50% annualized",
          impact: "decrease" as const,
          description: "High volatility reduces position size",
        },
      ],
      summary: "Position: 25% of portfolio.",
    };

    const output = formatExplanation(explanation);

    expect(output).toContain("BTC");
    expect(output).toContain("25");
    expect(output).toContain("Volatility");
  });
});

// ============================================
// INTEGRATION TESTS
// ============================================

describe("Size caps are enforced", () => {
  it("enforces max leverage in vol targeting", () => {
    const config = { ...DEFAULT_VOL_TARGET_CONFIG, maxLeverage: 0.5 };
    const size = calculateVolTargetSize(0.01, config); // Very low vol would want 15x
    expect(size).toBeLessThanOrEqual(0.5);
  });

  it("enforces max position in Kelly", () => {
    const config = { ...DEFAULT_KELLY_CONFIG, maxPosition: 0.10 };
    // High edge scenario
    const size = calculateKellySize(0.8, 0.10, 0.02, config);
    expect(size).toBeLessThanOrEqual(0.10);
  });
});
