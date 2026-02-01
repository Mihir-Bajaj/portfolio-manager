import { describe, it, expect } from "vitest";
import {
  calculateReturn,
  calculateVolatility,
  calculateRSI,
  calculateSMA,
  calculateATR,
  calculateVolumeZScore,
  computeFeatures,
} from "./index";
import type { OHLCVCandle } from "@/types";

// Helper to create test candles
function makeCandle(
  timestamp: Date,
  close: number,
  options: Partial<OHLCVCandle> = {}
): OHLCVCandle {
  return {
    timestamp,
    open: options.open ?? close,
    high: options.high ?? close * 1.02,
    low: options.low ?? close * 0.98,
    close,
    volume: options.volume ?? 1000,
  };
}

describe("calculateReturn", () => {
  it("calculates 1-period return correctly", () => {
    const closes = [100, 110]; // 10% return
    const ret = calculateReturn(closes, 1);
    expect(ret).toBeCloseTo(0.1, 6);
  });

  it("calculates multi-period return correctly", () => {
    const closes = [100, 105, 110, 115, 120]; // 20% over 4 periods
    const ret = calculateReturn(closes, 4);
    expect(ret).toBeCloseTo(0.2, 6);
  });

  it("returns null for insufficient data", () => {
    const closes = [100];
    const ret = calculateReturn(closes, 1);
    expect(ret).toBeNull();
  });

  it("handles negative returns", () => {
    const closes = [100, 90]; // -10% return
    const ret = calculateReturn(closes, 1);
    expect(ret).toBeCloseTo(-0.1, 6);
  });
});

describe("calculateVolatility", () => {
  it("returns null for insufficient data", () => {
    const closes = [100, 101, 102];
    const vol = calculateVolatility(closes, 5);
    expect(vol).toBeNull();
  });

  it("calculates volatility for stable prices", () => {
    // All same price = 0 volatility
    const closes = [100, 100, 100, 100, 100, 100];
    const vol = calculateVolatility(closes, 5);
    expect(vol).toBeCloseTo(0, 6);
  });

  it("returns higher volatility for varying prices", () => {
    const stableCloses = [100, 100.1, 100.2, 100.1, 100, 100.1];
    const volatileCloses = [100, 110, 95, 115, 90, 120];
    
    const stableVol = calculateVolatility(stableCloses, 5);
    const volatileVol = calculateVolatility(volatileCloses, 5);
    
    expect(volatileVol).toBeGreaterThan(stableVol!);
  });
});

describe("calculateRSI", () => {
  it("returns null for insufficient data", () => {
    const closes = Array(10).fill(100);
    const rsi = calculateRSI(closes, 14);
    expect(rsi).toBeNull();
  });

  it("returns 100 for all gains", () => {
    // Monotonically increasing prices
    const closes = Array.from({ length: 20 }, (_, i) => 100 + i);
    const rsi = calculateRSI(closes, 14);
    expect(rsi).toBe(100);
  });

  it("returns value between 0 and 100", () => {
    // Mixed gains and losses
    const closes = [100, 102, 99, 103, 98, 104, 97, 105, 96, 106, 95, 107, 94, 108, 93, 109];
    const rsi = calculateRSI(closes, 14);
    expect(rsi).toBeGreaterThanOrEqual(0);
    expect(rsi).toBeLessThanOrEqual(100);
  });
});

describe("calculateSMA", () => {
  it("calculates simple moving average correctly", () => {
    const values = [10, 20, 30, 40, 50];
    const sma = calculateSMA(values, 5);
    expect(sma).toBe(30); // (10+20+30+40+50)/5 = 30
  });

  it("uses only the last N values", () => {
    const values = [1, 2, 3, 10, 20, 30, 40, 50];
    const sma = calculateSMA(values, 5);
    expect(sma).toBe(30); // last 5: 10,20,30,40,50
  });

  it("returns null for insufficient data", () => {
    const values = [10, 20];
    const sma = calculateSMA(values, 5);
    expect(sma).toBeNull();
  });
});

describe("calculateATR", () => {
  it("returns null for insufficient data", () => {
    const candles = [makeCandle(new Date(), 100)];
    const atr = calculateATR(candles, 14);
    expect(atr).toBeNull();
  });

  it("calculates ATR for a dataset", () => {
    // Create candles with known true ranges
    const candles: OHLCVCandle[] = [];
    for (let i = 0; i < 20; i++) {
      candles.push({
        timestamp: new Date(Date.now() + i * 3600000),
        open: 100,
        high: 102, // TR = 2 (high - low)
        low: 100,
        close: 101,
        volume: 1000,
      });
    }
    const atr = calculateATR(candles, 14);
    expect(atr).toBeCloseTo(2, 1); // ATR should be ~2
  });
});

describe("calculateVolumeZScore", () => {
  it("returns 0 for constant volume", () => {
    const volumes = Array(20).fill(1000);
    const z = calculateVolumeZScore(volumes, 20);
    expect(z).toBe(0);
  });

  it("returns positive z-score for above-average volume", () => {
    const volumes = [...Array(19).fill(1000), 2000]; // last one is 2x
    const z = calculateVolumeZScore(volumes, 20);
    expect(z).toBeGreaterThan(0);
  });

  it("returns negative z-score for below-average volume", () => {
    const volumes = [...Array(19).fill(1000), 500]; // last one is 0.5x
    const z = calculateVolumeZScore(volumes, 20);
    expect(z).toBeLessThan(0);
  });
});

describe("computeFeatures", () => {
  it("returns null for insufficient candles", () => {
    const candles = Array.from({ length: 30 }, (_, i) =>
      makeCandle(new Date(Date.now() + i * 3600000), 100 + i)
    );
    const features = computeFeatures(candles);
    expect(features).toBeNull(); // need 51 candles (50 for MA + 1 for calculation)
  });

  it("computes all features for sufficient data", () => {
    // Create 60 candles with realistic price movement
    const candles: OHLCVCandle[] = [];
    let price = 100;
    for (let i = 0; i < 60; i++) {
      price += (Math.random() - 0.5) * 2; // random walk
      candles.push(makeCandle(new Date(Date.now() + i * 3600000), price));
    }

    const features = computeFeatures(candles);
    expect(features).not.toBeNull();
    
    if (features) {
      expect(typeof features.ret_1).toBe("number");
      expect(typeof features.ret_5).toBe("number");
      expect(typeof features.ret_20).toBe("number");
      expect(typeof features.vol_20).toBe("number");
      expect(typeof features.rsi_14).toBe("number");
      expect(typeof features.ma_10).toBe("number");
      expect(typeof features.ma_50).toBe("number");
      expect(typeof features.atr_14).toBe("number");
      expect(typeof features.volume_z).toBe("number");
    }
  });
});
