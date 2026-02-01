import { describe, it, expect } from "vitest";
import {
  validateOHLC,
  checkMonotonicTimestamps,
  findDuplicates,
  detectGaps,
  fillGaps,
  validateCandles,
} from "./validator";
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
    high: options.high ?? close * 1.01,
    low: options.low ?? close * 0.99,
    close,
    volume: options.volume ?? 1000,
  };
}

describe("validateOHLC", () => {
  it("returns no errors for valid candle", () => {
    const candle = makeCandle(new Date(), 100);
    const errors = validateOHLC(candle);
    expect(errors).toHaveLength(0);
  });

  it("detects when open is outside high-low range", () => {
    const candle = makeCandle(new Date(), 100, {
      open: 110, // outside high (101)
      high: 101,
      low: 99,
    });
    const errors = validateOHLC(candle);
    expect(errors.some((e) => e.type === "ohlc_sanity")).toBe(true);
  });

  it("detects when close is outside high-low range", () => {
    const candle: OHLCVCandle = {
      timestamp: new Date(),
      open: 100,
      high: 101,
      low: 99,
      close: 95, // below low
      volume: 1000,
    };
    const errors = validateOHLC(candle);
    expect(errors.some((e) => e.type === "ohlc_sanity")).toBe(true);
  });

  it("detects when low > high", () => {
    const candle: OHLCVCandle = {
      timestamp: new Date(),
      open: 100,
      high: 99,
      low: 101,
      close: 100,
      volume: 1000,
    };
    const errors = validateOHLC(candle);
    expect(errors.some((e) => e.message.includes("Low") && e.message.includes("High"))).toBe(true);
  });

  it("detects negative volume", () => {
    const candle = makeCandle(new Date(), 100, { volume: -100 });
    const errors = validateOHLC(candle);
    expect(errors.some((e) => e.message.includes("Volume"))).toBe(true);
  });
});

describe("checkMonotonicTimestamps", () => {
  it("returns no errors for monotonically increasing timestamps", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T02:00:00Z"), 102),
    ];
    const errors = checkMonotonicTimestamps(candles);
    expect(errors).toHaveLength(0);
  });

  it("detects non-monotonic timestamps", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T02:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 102), // goes back in time
    ];
    const errors = checkMonotonicTimestamps(candles);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].type).toBe("timestamp");
  });

  it("detects duplicate timestamps", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 102), // same timestamp
    ];
    const errors = checkMonotonicTimestamps(candles);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe("findDuplicates", () => {
  it("returns empty array when no duplicates", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
    ];
    const duplicates = findDuplicates(candles);
    expect(duplicates).toHaveLength(0);
  });

  it("finds duplicate timestamps", () => {
    const duplicateTime = new Date("2024-01-01T01:00:00Z");
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(duplicateTime, 101),
      makeCandle(duplicateTime, 102), // duplicate
    ];
    const duplicates = findDuplicates(candles);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].getTime()).toBe(duplicateTime.getTime());
  });
});

describe("detectGaps", () => {
  it("returns empty array when no gaps", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T02:00:00Z"), 102),
    ];
    const gaps = detectGaps(candles, "1h");
    expect(gaps).toHaveLength(0);
  });

  it("detects gaps in data", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      // Missing 02:00, 03:00
      makeCandle(new Date("2024-01-01T04:00:00Z"), 104),
    ];
    const gaps = detectGaps(candles, "1h");
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps[0].expectedCandles).toBe(2); // missing 2 candles
  });
});

describe("fillGaps", () => {
  it("returns original array when no gaps", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
    ];
    const { filled, syntheticCount } = fillGaps(candles, "1h");
    expect(filled).toHaveLength(2);
    expect(syntheticCount).toBe(0);
  });

  it("fills gaps with synthetic candles", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      // Missing 01:00
      makeCandle(new Date("2024-01-01T02:00:00Z"), 102),
    ];
    const { filled, syntheticCount } = fillGaps(candles, "1h");
    expect(filled).toHaveLength(3);
    expect(syntheticCount).toBe(1);
    
    // Synthetic candle should have previous close
    const synthetic = filled[1];
    expect(synthetic.close).toBe(100);
    expect(synthetic.volume).toBe(0);
  });
});

describe("validateCandles", () => {
  it("validates a clean dataset", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T02:00:00Z"), 102),
    ];
    const { summary } = validateCandles(candles, "1h");
    expect(summary.invalidCount).toBe(0);
    expect(summary.gapCount).toBe(0);
    expect(summary.duplicateCount).toBe(0);
  });

  it("counts all issues correctly", () => {
    const candles = [
      makeCandle(new Date("2024-01-01T00:00:00Z"), 100),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101),
      makeCandle(new Date("2024-01-01T01:00:00Z"), 101), // duplicate
      // Gap to 04:00
      makeCandle(new Date("2024-01-01T04:00:00Z"), 104),
    ];
    const { summary } = validateCandles(candles, "1h");
    expect(summary.duplicateCount).toBeGreaterThan(0);
    expect(summary.gapCount).toBeGreaterThan(0);
  });
});
