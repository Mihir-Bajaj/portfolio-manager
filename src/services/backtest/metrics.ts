/**
 * Backtest Metrics Calculation
 * 
 * Calculates performance metrics from backtest results.
 */

import type { Trade, EquityPoint, BacktestConfig, BacktestMetrics } from "./types";

/**
 * Calculate all backtest metrics
 */
export function calculateMetrics(
  trades: Trade[],
  equityCurve: EquityPoint[],
  config: BacktestConfig
): BacktestMetrics {
  const initialEquity = config.initialCapital;
  const finalEquity = equityCurve.length > 0 
    ? equityCurve[equityCurve.length - 1].equity 
    : initialEquity;

  // Total return
  const totalReturn = (finalEquity - initialEquity) / initialEquity;

  // Calculate returns series for Sharpe
  const returns = calculateReturns(equityCurve);
  
  // Annualized return (assuming hourly data, ~8760 hours/year)
  const hoursInYear = 8760;
  const numBars = equityCurve.length;
  const annualizedReturn = numBars > 0 
    ? Math.pow(1 + totalReturn, hoursInYear / numBars) - 1 
    : 0;

  // Sharpe ratio (annualized, assuming hourly)
  const sharpeRatio = calculateSharpe(returns, hoursInYear);

  // Max drawdown
  const { maxDrawdown, maxDrawdownDuration } = calculateMaxDrawdown(equityCurve);

  // Trade statistics
  const tradeStats = calculateTradeStats(trades);

  return {
    totalReturn,
    annualizedReturn,
    sharpeRatio,
    maxDrawdown,
    maxDrawdownDuration,
    ...tradeStats,
  };
}

/**
 * Calculate period-over-period returns from equity curve
 */
export function calculateReturns(equityCurve: EquityPoint[]): number[] {
  const returns: number[] = [];
  
  for (let i = 1; i < equityCurve.length; i++) {
    const prevEquity = equityCurve[i - 1].equity;
    const currEquity = equityCurve[i].equity;
    
    if (prevEquity > 0) {
      returns.push((currEquity - prevEquity) / prevEquity);
    } else {
      returns.push(0);
    }
  }
  
  return returns;
}

/**
 * Calculate Sharpe ratio
 */
export function calculateSharpe(returns: number[], periodsPerYear: number): number {
  if (returns.length < 2) return 0;

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  const std = Math.sqrt(variance);

  if (std === 0) return 0;

  // Annualize
  const annualizedMean = mean * periodsPerYear;
  const annualizedStd = std * Math.sqrt(periodsPerYear);

  return annualizedMean / annualizedStd;
}

/**
 * Calculate maximum drawdown and duration
 */
export function calculateMaxDrawdown(equityCurve: EquityPoint[]): {
  maxDrawdown: number;
  maxDrawdownDuration: number;
} {
  if (equityCurve.length === 0) {
    return { maxDrawdown: 0, maxDrawdownDuration: 0 };
  }

  let maxDrawdown = 0;
  let maxDrawdownDuration = 0;
  let currentDrawdownStart = 0;
  let peak = equityCurve[0].equity;

  for (let i = 0; i < equityCurve.length; i++) {
    const equity = equityCurve[i].equity;

    if (equity > peak) {
      peak = equity;
      currentDrawdownStart = i;
    }

    const drawdown = (peak - equity) / peak;
    
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }

    const duration = i - currentDrawdownStart;
    if (duration > maxDrawdownDuration && drawdown > 0) {
      maxDrawdownDuration = duration;
    }
  }

  return { maxDrawdown, maxDrawdownDuration };
}

/**
 * Calculate trade statistics
 */
export function calculateTradeStats(trades: Trade[]): {
  winRate: number;
  profitFactor: number;
  totalTrades: number;
  avgTradeReturn: number;
  avgWin: number;
  avgLoss: number;
  longTrades: number;
  shortTrades: number;
} {
  // Filter to just closing trades (sells)
  const closingTrades = trades.filter((t) => t.side === "sell");
  
  if (closingTrades.length === 0) {
    return {
      winRate: 0,
      profitFactor: 0,
      totalTrades: 0,
      avgTradeReturn: 0,
      avgWin: 0,
      avgLoss: 0,
      longTrades: 0,
      shortTrades: 0,
    };
  }

  // Calculate P&L for each round-trip trade
  const tradePnLs: number[] = [];
  let longTrades = 0;
  let shortTrades = 0;

  for (let i = 0; i < trades.length; i++) {
    const trade = trades[i];
    
    if (trade.side === "buy") {
      // Find the matching sell
      const sellTrade = trades.slice(i + 1).find((t) => t.side === "sell");
      if (sellTrade) {
        const pnl = (sellTrade.price - trade.price) * trade.quantity - trade.fee - sellTrade.fee;
        tradePnLs.push(pnl);
        
        if (trade.reason.includes("long")) {
          longTrades++;
        } else if (trade.reason.includes("short")) {
          shortTrades++;
        }
      }
    }
  }

  if (tradePnLs.length === 0) {
    return {
      winRate: 0,
      profitFactor: 0,
      totalTrades: 0,
      avgTradeReturn: 0,
      avgWin: 0,
      avgLoss: 0,
      longTrades: 0,
      shortTrades: 0,
    };
  }

  const wins = tradePnLs.filter((p) => p > 0);
  const losses = tradePnLs.filter((p) => p < 0);

  const grossProfit = wins.reduce((a, b) => a + b, 0);
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));

  const winRate = wins.length / tradePnLs.length;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
  const avgTradeReturn = tradePnLs.reduce((a, b) => a + b, 0) / tradePnLs.length;
  const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
  const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;

  return {
    winRate,
    profitFactor,
    totalTrades: tradePnLs.length,
    avgTradeReturn,
    avgWin,
    avgLoss,
    longTrades,
    shortTrades,
  };
}

/**
 * Format metrics for display
 */
export function formatMetrics(metrics: BacktestMetrics): Record<string, string> {
  return {
    "Total Return": `${(metrics.totalReturn * 100).toFixed(2)}%`,
    "Annualized Return": `${(metrics.annualizedReturn * 100).toFixed(2)}%`,
    "Sharpe Ratio": metrics.sharpeRatio.toFixed(2),
    "Max Drawdown": `${(metrics.maxDrawdown * 100).toFixed(2)}%`,
    "Max DD Duration": `${metrics.maxDrawdownDuration} bars`,
    "Win Rate": `${(metrics.winRate * 100).toFixed(1)}%`,
    "Profit Factor": metrics.profitFactor === Infinity ? "∞" : metrics.profitFactor.toFixed(2),
    "Total Trades": String(metrics.totalTrades),
    "Avg Trade": `$${metrics.avgTradeReturn.toFixed(2)}`,
    "Avg Win": `$${metrics.avgWin.toFixed(2)}`,
    "Avg Loss": `$${metrics.avgLoss.toFixed(2)}`,
  };
}
