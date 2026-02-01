/**
 * Baseline Trading Strategies
 * 
 * Simple, interpretable strategies for establishing baselines.
 */

import type { Strategy, Signal, StrategyContext } from "./types";

// ============================================
// MA CROSSOVER STRATEGY
// ============================================

export interface MACrossoverConfig {
  fastPeriod: number;  // e.g., 10
  slowPeriod: number;  // e.g., 50
}

/**
 * Moving Average Crossover Strategy
 * 
 * - Long when fast MA > slow MA
 * - Short when fast MA < slow MA (optional)
 * - Uses pre-computed ma_10 and ma_50 from features
 */
export class MACrossoverStrategy implements Strategy {
  name = "MA Crossover";
  private config: MACrossoverConfig;
  private longOnly: boolean;
  private previousSignal: Signal = "flat";

  constructor(config: Partial<MACrossoverConfig> = {}, longOnly: boolean = false) {
    this.config = {
      fastPeriod: config.fastPeriod ?? 10,
      slowPeriod: config.slowPeriod ?? 50,
    };
    this.longOnly = longOnly;
    this.name = `MA Crossover (${this.config.fastPeriod}/${this.config.slowPeriod})`;
  }

  generateSignal(ctx: StrategyContext): Signal {
    const { features } = ctx;
    
    // Use pre-computed MAs from feature set
    const fastMA = features.ma_10;
    const slowMA = features.ma_50;

    let signal: Signal;

    if (fastMA > slowMA) {
      signal = "long";
    } else if (fastMA < slowMA) {
      signal = this.longOnly ? "flat" : "short";
    } else {
      signal = this.previousSignal; // Stay in current position
    }

    this.previousSignal = signal;
    return signal;
  }

  reset(): void {
    this.previousSignal = "flat";
  }
}

// ============================================
// RSI MEAN REVERSION STRATEGY
// ============================================

export interface RSIStrategyConfig {
  oversoldThreshold: number;   // e.g., 30
  overboughtThreshold: number; // e.g., 70
  exitMiddle: number;          // e.g., 50
}

/**
 * RSI Mean Reversion Strategy
 * 
 * - Long when RSI < oversold threshold (expecting bounce)
 * - Short when RSI > overbought threshold (expecting pullback)
 * - Exit when RSI crosses middle threshold
 */
export class RSIMeanReversionStrategy implements Strategy {
  name = "RSI Mean Reversion";
  private config: RSIStrategyConfig;
  private longOnly: boolean;

  constructor(config: Partial<RSIStrategyConfig> = {}, longOnly: boolean = false) {
    this.config = {
      oversoldThreshold: config.oversoldThreshold ?? 30,
      overboughtThreshold: config.overboughtThreshold ?? 70,
      exitMiddle: config.exitMiddle ?? 50,
    };
    this.longOnly = longOnly;
    this.name = `RSI Mean Reversion (${this.config.oversoldThreshold}/${this.config.overboughtThreshold})`;
  }

  generateSignal(ctx: StrategyContext): Signal {
    const { features, position } = ctx;
    const rsi = features.rsi_14;

    // Entry signals
    if (rsi < this.config.oversoldThreshold) {
      return "long";
    }
    
    if (rsi > this.config.overboughtThreshold) {
      return this.longOnly ? "flat" : "short";
    }

    // Exit signals - return to middle
    if (position.side === "long" && rsi > this.config.exitMiddle) {
      return "flat";
    }
    
    if (position.side === "short" && rsi < this.config.exitMiddle) {
      return "flat";
    }

    // Hold current position
    return position.side;
  }

  reset(): void {
    // No state to reset
  }
}

// ============================================
// MOMENTUM STRATEGY
// ============================================

export interface MomentumConfig {
  lookbackPeriod: 1 | 5 | 20;  // Use ret_1, ret_5, or ret_20
  threshold: number;           // Minimum return to trigger signal
}

/**
 * Simple Momentum Strategy
 * 
 * - Long when recent return > threshold
 * - Short when recent return < -threshold
 */
export class MomentumStrategy implements Strategy {
  name = "Momentum";
  private config: MomentumConfig;
  private longOnly: boolean;

  constructor(config: Partial<MomentumConfig> = {}, longOnly: boolean = false) {
    this.config = {
      lookbackPeriod: config.lookbackPeriod ?? 20,
      threshold: config.threshold ?? 0.02, // 2% default
    };
    this.longOnly = longOnly;
    this.name = `Momentum (${this.config.lookbackPeriod}-bar, ${this.config.threshold * 100}%)`;
  }

  generateSignal(ctx: StrategyContext): Signal {
    const { features } = ctx;
    
    // Get the appropriate return based on lookback
    let ret: number;
    switch (this.config.lookbackPeriod) {
      case 1:
        ret = features.ret_1;
        break;
      case 5:
        ret = features.ret_5;
        break;
      case 20:
        ret = features.ret_20;
        break;
      default:
        ret = features.ret_20;
    }

    if (ret > this.config.threshold) {
      return "long";
    }
    
    if (ret < -this.config.threshold) {
      return this.longOnly ? "flat" : "short";
    }

    return "flat";
  }

  reset(): void {
    // No state to reset
  }
}

// ============================================
// VOLATILITY BREAKOUT STRATEGY
// ============================================

export interface VolatilityBreakoutConfig {
  atrMultiplier: number;  // e.g., 1.5
  volumeThreshold: number; // z-score threshold
}

/**
 * Volatility Breakout Strategy
 * 
 * - Long when price moves up more than ATR * multiplier AND volume is elevated
 * - Short when price moves down more than ATR * multiplier AND volume is elevated
 */
export class VolatilityBreakoutStrategy implements Strategy {
  name = "Volatility Breakout";
  private config: VolatilityBreakoutConfig;
  private longOnly: boolean;
  private lastPrice: number = 0;

  constructor(config: Partial<VolatilityBreakoutConfig> = {}, longOnly: boolean = false) {
    this.config = {
      atrMultiplier: config.atrMultiplier ?? 1.5,
      volumeThreshold: config.volumeThreshold ?? 1.0, // 1 std above mean
    };
    this.longOnly = longOnly;
    this.name = `Vol Breakout (ATR*${this.config.atrMultiplier})`;
  }

  generateSignal(ctx: StrategyContext): Signal {
    const { features, price } = ctx;
    
    if (this.lastPrice === 0) {
      this.lastPrice = price;
      return "flat";
    }

    const priceChange = price - this.lastPrice;
    const breakoutThreshold = features.atr_14 * this.config.atrMultiplier;
    const volumeElevated = features.volume_z > this.config.volumeThreshold;

    this.lastPrice = price;

    if (priceChange > breakoutThreshold && volumeElevated) {
      return "long";
    }
    
    if (priceChange < -breakoutThreshold && volumeElevated) {
      return this.longOnly ? "flat" : "short";
    }

    // No breakout - stay flat
    return "flat";
  }

  reset(): void {
    this.lastPrice = 0;
  }
}

// ============================================
// BUY AND HOLD (BENCHMARK)
// ============================================

/**
 * Buy and Hold Strategy (Benchmark)
 * 
 * Simply goes long and stays long.
 */
export class BuyAndHoldStrategy implements Strategy {
  name = "Buy & Hold";

  generateSignal(_ctx: StrategyContext): Signal {
    return "long";
  }

  reset(): void {
    // No state to reset
  }
}

// ============================================
// STRATEGY FACTORY
// ============================================

export type StrategyType = 
  | "ma_crossover" 
  | "rsi_mean_reversion" 
  | "momentum" 
  | "volatility_breakout" 
  | "buy_and_hold";

export function createStrategy(
  type: StrategyType,
  config: Record<string, unknown> = {},
  longOnly: boolean = false
): Strategy {
  switch (type) {
    case "ma_crossover":
      return new MACrossoverStrategy(config as Partial<MACrossoverConfig>, longOnly);
    case "rsi_mean_reversion":
      return new RSIMeanReversionStrategy(config as Partial<RSIStrategyConfig>, longOnly);
    case "momentum":
      return new MomentumStrategy(config as Partial<MomentumConfig>, longOnly);
    case "volatility_breakout":
      return new VolatilityBreakoutStrategy(config as Partial<VolatilityBreakoutConfig>, longOnly);
    case "buy_and_hold":
      return new BuyAndHoldStrategy();
    default:
      throw new Error(`Unknown strategy type: ${type}`);
  }
}
