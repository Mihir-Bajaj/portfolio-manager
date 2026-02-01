/**
 * Risk Analysis Script
 * 
 * Demonstrates the risk module on seeded data.
 * Run with: npx tsx scripts/analyze-risk.ts
 */

import { PrismaClient } from "@prisma/client";
import { getCandles } from "../src/services/data/repository";
import {
  forecastVolatilitySeries,
  detectRegimes,
  getRegimeStats,
  detectRegimeFlips,
  getCurrentRegime,
  calculateVaR,
  formatVaRResult,
  calculateReturns,
} from "../src/services/risk";

const prisma = new PrismaClient();

const SYMBOLS = ["BTC", "ETH"];
const TIMEFRAME = "1h";

async function main() {
  console.log("📊 Portfolio Copilot - Risk Analysis\n");
  console.log("=".repeat(60));

  for (const symbol of SYMBOLS) {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`RISK ANALYSIS: ${symbol}`);
    console.log("=".repeat(60));

    // Load data
    const candles = await getCandles(symbol, TIMEFRAME, { validOnly: true });
    
    if (candles.length < 100) {
      console.log(`  ❌ Not enough data for ${symbol}. Run 'npm run db:seed' first.`);
      continue;
    }

    const prices = candles.map((c) => c.close);
    const timestamps = candles.map((c) => c.timestamp);
    const returns = calculateReturns(prices);

    console.log(`  Data points: ${candles.length}`);
    console.log(`  Date range: ${timestamps[0].toISOString().slice(0, 10)} to ${timestamps[timestamps.length - 1].toISOString().slice(0, 10)}`);

    // ========================================
    // VOLATILITY FORECAST
    // ========================================
    console.log("\n📈 VOLATILITY FORECAST (EWMA)");
    console.log("-".repeat(40));

    const volForecasts = forecastVolatilitySeries(prices, timestamps);
    
    if (volForecasts.length > 0) {
      const latest = volForecasts[volForecasts.length - 1];
      console.log(`  Current Forecast: ${(latest.forecastVol * 100).toFixed(1)}% annualized`);
      console.log(`  95% Confidence: [${(latest.lowerBand * 100).toFixed(1)}%, ${(latest.upperBand * 100).toFixed(1)}%]`);

      // Historical range
      const allVols = volForecasts.map((f) => f.forecastVol);
      const minVol = Math.min(...allVols);
      const maxVol = Math.max(...allVols);
      const avgVol = allVols.reduce((a, b) => a + b) / allVols.length;
      
      console.log(`  Period Range: ${(minVol * 100).toFixed(1)}% - ${(maxVol * 100).toFixed(1)}%`);
      console.log(`  Period Average: ${(avgVol * 100).toFixed(1)}%`);
    }

    // ========================================
    // REGIME DETECTION
    // ========================================
    console.log("\n🎯 REGIME DETECTION (KMeans)");
    console.log("-".repeat(40));

    const regimes = detectRegimes(prices, timestamps);
    const currentRegime = getCurrentRegime(regimes);
    const stats = getRegimeStats(regimes);
    const flips = detectRegimeFlips(regimes);

    if (currentRegime) {
      console.log(`  Current Regime: ${currentRegime.regime.toUpperCase()}`);
      console.log(`  Confidence: ${(currentRegime.confidence * 100).toFixed(0)}%`);
      console.log(`  Features:`);
      console.log(`    - Avg Return: ${(currentRegime.features.avgReturn * 100).toFixed(2)}%`);
      console.log(`    - Volatility: ${(currentRegime.features.volatility * 100).toFixed(2)}%`);
      console.log(`    - Drawdown: ${(currentRegime.features.drawdown * 100).toFixed(2)}%`);
    }

    console.log("\n  Regime Distribution:");
    for (const stat of stats) {
      const bar = "█".repeat(Math.round(stat.percentage * 30));
      console.log(`    ${stat.regime.padEnd(10)} ${(stat.percentage * 100).toFixed(0).padStart(3)}% ${bar}`);
    }

    console.log(`\n  Regime Flips: ${flips.length} transitions`);
    if (flips.length > 0) {
      const recentFlips = flips.slice(-3);
      for (const flip of recentFlips) {
        console.log(`    ${flip.timestamp.toISOString().slice(0, 16)}: ${flip.from} → ${flip.to}`);
      }
    }

    // ========================================
    // VALUE AT RISK
    // ========================================
    console.log("\n⚠️  VALUE AT RISK");
    console.log("-".repeat(40));

    const varResult = calculateVaR(returns, new Date(), "historical");
    const formatted = formatVaRResult(varResult, 10000);

    console.log(`  Method: ${varResult.method}`);
    console.log(`  VaR (95%): ${formatted["VaR (95%)"]} | $${formatted["VaR (95%) $"]}`);
    console.log(`  VaR (99%): ${formatted["VaR (99%)"]} | $${formatted["VaR (99%) $"]}`);
    console.log(`  CVaR (95%): ${formatted["CVaR (95%)"]} | Expected loss if VaR breached`);
    console.log(`  CVaR (99%): ${formatted["CVaR (99%)"]}`);

    // Interpretation
    console.log("\n  📝 Interpretation:");
    console.log(`    - 95% of the time, hourly loss will not exceed ${formatted["VaR (95%)"]}`);
    console.log(`    - On a $10,000 portfolio, max expected loss: ${formatted["VaR (95%) $"]}`);
  }

  // ========================================
  // SUMMARY
  // ========================================
  console.log("\n" + "=".repeat(60));
  console.log("RISK SUMMARY");
  console.log("=".repeat(60));

  // Load both for comparison
  const btcCandles = await getCandles("BTC", TIMEFRAME, { validOnly: true });
  const ethCandles = await getCandles("ETH", TIMEFRAME, { validOnly: true });

  if (btcCandles.length > 0 && ethCandles.length > 0) {
    const btcReturns = calculateReturns(btcCandles.map((c) => c.close));
    const ethReturns = calculateReturns(ethCandles.map((c) => c.close));

    // Simple correlation
    const minLen = Math.min(btcReturns.length, ethReturns.length);
    let sum = 0, sumBtc = 0, sumEth = 0, sumBtcSq = 0, sumEthSq = 0;
    for (let i = 0; i < minLen; i++) {
      sum += btcReturns[i] * ethReturns[i];
      sumBtc += btcReturns[i];
      sumEth += ethReturns[i];
      sumBtcSq += btcReturns[i] ** 2;
      sumEthSq += ethReturns[i] ** 2;
    }
    const correlation = (minLen * sum - sumBtc * sumEth) / 
      Math.sqrt((minLen * sumBtcSq - sumBtc ** 2) * (minLen * sumEthSq - sumEth ** 2));

    console.log(`\n  BTC-ETH Correlation: ${correlation.toFixed(3)}`);
    
    if (correlation > 0.8) {
      console.log("  ⚠️  High correlation - limited diversification benefit");
    } else if (correlation > 0.5) {
      console.log("  📊 Moderate correlation - some diversification benefit");
    } else {
      console.log("  ✅ Low correlation - good diversification");
    }
  }

  console.log("\n✅ Risk analysis complete!\n");
}

main()
  .catch((error) => {
    console.error("❌ Analysis failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
