/**
 * Position Sizing Demo Script
 * 
 * Calculates position sizes using vol targeting, Kelly, and drawdown adjustments.
 * Run with: npx tsx scripts/calculate-sizes.ts
 */

import { PrismaClient } from "@prisma/client";
import { getCandles } from "../src/services/data/repository";
import { calculateReturns, forecastVolatility } from "../src/services/risk/volatility";
import { detectRegimes, getCurrentRegime } from "../src/services/risk/regime";
import {
  calculateVolTargetSize,
  calculateMultiAssetVolTargetSizes,
  getRegimeMultiplier,
  calculateDrawdownMultiplier,
  calculateKellyFromTrades,
  explainPositionSize,
  formatExplanation,
  DEFAULT_VOL_TARGET_CONFIG,
  DEFAULT_DRAWDOWN_CONFIG,
} from "../src/services/sizing";
import type { SizingInput, PositionSize } from "../src/services/sizing";

const prisma = new PrismaClient();

const SYMBOLS = ["BTC", "ETH"];
const TIMEFRAME = "1h";
const PORTFOLIO_VALUE = 10000;

// Simulated equity curve (for drawdown demo)
const SIMULATED_EQUITY = [
  10000, 10200, 10350, 10100, 9800, 9600, 9500, 9700, 9900, 10100,
];

async function main() {
  console.log("📊 Portfolio Copilot - Position Sizing\n");
  console.log("=".repeat(60));
  console.log(`Portfolio Value: $${PORTFOLIO_VALUE.toLocaleString()}`);
  console.log(`Target Volatility: ${(DEFAULT_VOL_TARGET_CONFIG.targetVolatility * 100)}%`);
  console.log("=".repeat(60));

  const inputs: SizingInput[] = [];

  // Collect data for each symbol
  for (const symbol of SYMBOLS) {
    console.log(`\n📈 Analyzing ${symbol}...`);

    const candles = await getCandles(symbol, TIMEFRAME, { validOnly: true });

    if (candles.length < 100) {
      console.log(`  ❌ Not enough data. Run 'npm run db:seed' first.`);
      continue;
    }

    const prices = candles.map((c) => c.close);
    const timestamps = candles.map((c) => c.timestamp);

    // Get volatility
    const volForecast = forecastVolatility(prices, new Date());
    const annualizedVol = volForecast?.forecastVol || 0.50;

    // Get regime
    const regimes = detectRegimes(prices, timestamps);
    const currentRegime = getCurrentRegime(regimes);

    // Calculate current drawdown
    const peak = Math.max(...SIMULATED_EQUITY);
    const current = SIMULATED_EQUITY[SIMULATED_EQUITY.length - 1];
    const drawdown = (peak - current) / peak;

    console.log(`  Volatility: ${(annualizedVol * 100).toFixed(1)}%`);
    console.log(`  Regime: ${currentRegime?.regime || "unknown"}`);
    console.log(`  Drawdown: ${(drawdown * 100).toFixed(1)}%`);

    inputs.push({
      symbol,
      currentVolatility: annualizedVol,
      currentDrawdown: drawdown,
      regime: currentRegime?.regime,
    });
  }

  if (inputs.length === 0) {
    console.log("\n❌ No data available. Run 'npm run db:seed' first.");
    return;
  }

  // ========================================
  // VOLATILITY TARGETING
  // ========================================
  console.log("\n" + "=".repeat(60));
  console.log("METHOD 1: VOLATILITY TARGETING");
  console.log("=".repeat(60));

  const volTargetSizes = calculateMultiAssetVolTargetSizes(inputs);

  for (const size of volTargetSizes) {
    const dollarSize = size.adjustedSize * PORTFOLIO_VALUE;
    console.log(`\n  ${size.symbol}:`);
    console.log(`    Raw Size: ${(size.rawSize * 100).toFixed(1)}%`);
    console.log(`    Adjusted Size: ${(size.adjustedSize * 100).toFixed(1)}%`);
    console.log(`    Dollar Amount: $${dollarSize.toFixed(0)}`);
  }

  // ========================================
  // WITH DRAWDOWN ADJUSTMENT
  // ========================================
  console.log("\n" + "=".repeat(60));
  console.log("METHOD 2: VOL TARGET + DRAWDOWN ADJUSTMENT");
  console.log("=".repeat(60));

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i];
    const baseSize = volTargetSizes[i];
    
    const ddMultiplier = calculateDrawdownMultiplier(input.currentDrawdown);
    const regimeMultiplier = getRegimeMultiplier(input.regime);
    
    const adjustedSize = baseSize.adjustedSize * ddMultiplier * regimeMultiplier;
    const dollarSize = adjustedSize * PORTFOLIO_VALUE;

    console.log(`\n  ${input.symbol}:`);
    console.log(`    Base Size: ${(baseSize.adjustedSize * 100).toFixed(1)}%`);
    console.log(`    Drawdown Multiplier: ${(ddMultiplier * 100).toFixed(0)}%`);
    console.log(`    Regime Multiplier: ${(regimeMultiplier * 100).toFixed(0)}%`);
    console.log(`    Final Size: ${(adjustedSize * 100).toFixed(1)}%`);
    console.log(`    Dollar Amount: $${dollarSize.toFixed(0)}`);
  }

  // ========================================
  // KELLY CRITERION (from simulated trades)
  // ========================================
  console.log("\n" + "=".repeat(60));
  console.log("METHOD 3: KELLY CRITERION");
  console.log("=".repeat(60));

  // Simulated trade history for demo
  const simulatedTrades = [
    { pnl: 0.025 }, { pnl: -0.015 }, { pnl: 0.018 }, { pnl: 0.032 },
    { pnl: -0.022 }, { pnl: 0.015 }, { pnl: -0.012 }, { pnl: 0.028 },
    { pnl: 0.019 }, { pnl: -0.018 },
  ];

  const kellyResult = calculateKellyFromTrades(simulatedTrades);

  console.log(`\n  Trade Statistics (simulated):`);
  console.log(`    Win Rate: ${(kellyResult.winRate * 100).toFixed(0)}%`);
  console.log(`    Avg Win: ${(kellyResult.avgWin * 100).toFixed(2)}%`);
  console.log(`    Avg Loss: ${(kellyResult.avgLoss * 100).toFixed(2)}%`);
  console.log(`    Edge: ${(kellyResult.edge * 100).toFixed(2)}%`);
  console.log(`    Kelly Size (half): ${(kellyResult.kellySize * 100).toFixed(1)}%`);
  console.log(`    Dollar Amount: $${(kellyResult.kellySize * PORTFOLIO_VALUE).toFixed(0)}`);

  // ========================================
  // EXPLANATION DEMO
  // ========================================
  console.log("\n" + "=".repeat(60));
  console.log("POSITION SIZING EXPLANATION");
  console.log("=".repeat(60));

  // Generate explanation for first asset
  if (inputs.length > 0 && volTargetSizes.length > 0) {
    const input = inputs[0];
    const ddMultiplier = calculateDrawdownMultiplier(input.currentDrawdown);
    const regimeMultiplier = getRegimeMultiplier(input.regime);

    const result: PositionSize = {
      symbol: input.symbol,
      rawSize: volTargetSizes[0].rawSize,
      adjustedSize: volTargetSizes[0].adjustedSize * ddMultiplier * regimeMultiplier,
      method: "vol_target",
      adjustments: {
        drawdownMultiplier: ddMultiplier,
        regimeMultiplier,
        capApplied: volTargetSizes[0].adjustments.capApplied,
      },
    };

    const explanation = explainPositionSize(input, result);
    console.log(formatExplanation(explanation));
  }

  // ========================================
  // SUMMARY TABLE
  // ========================================
  console.log("=".repeat(60));
  console.log("POSITION SUMMARY");
  console.log("=".repeat(60));
  console.log("\n  Symbol   Vol Target   + Adjustments   Kelly");
  console.log("  " + "-".repeat(50));

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i];
    const baseSize = volTargetSizes[i].adjustedSize;
    const ddMult = calculateDrawdownMultiplier(input.currentDrawdown);
    const regMult = getRegimeMultiplier(input.regime);
    const adjusted = baseSize * ddMult * regMult;

    console.log(
      `  ${input.symbol.padEnd(8)} ` +
      `${(baseSize * 100).toFixed(1).padStart(6)}%     ` +
      `${(adjusted * 100).toFixed(1).padStart(8)}%       ` +
      `${(kellyResult.kellySize * 100).toFixed(1)}%`
    );
  }

  console.log("\n✅ Position sizing complete!\n");
}

main()
  .catch((error) => {
    console.error("❌ Sizing failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
