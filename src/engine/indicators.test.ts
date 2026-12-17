import { describe, expect, it } from "vitest";
import { ema, EMA_PERIODS, macd, MACD_PARAMS } from "./indicators";

describe("EMA", () => {
  it("seeds with the SMA and then applies the standard multiplier", () => {
    const series = ema([1, 2, 3, 4, 5, 6], 3);
    expect(series.slice(0, 2)).toEqual([null, null]);
    expect(series[2]).toBeCloseTo(2, 10);
    expect(series[3]).toBeCloseTo(3, 10);
    expect(series[4]).toBeCloseTo(4, 10);
    expect(series[5]).toBeCloseTo(5, 10);
  });

  it("keeps the configured gold lengths", () => {
    expect(EMA_PERIODS).toEqual({ fast: 21, mid: 34, slow: 89 });
    expect(MACD_PARAMS).toEqual({ fast: 12, slow: 26, signal: 9 });
  });
});

describe("MACD", () => {
  it("is null until both EMAs exist, and the signal waits for its own SMA seed", () => {
    const closes = [10, 12, 11, 13, 15, 14, 16, 18, 17, 19, 22, 21, 24, 23, 26, 28, 27, 30, 29, 33];
    const { macd: line, signal } = macd(closes, 3, 5, 3);
    expect(line.slice(0, 4)).toEqual([null, null, null, null]);
    expect(line[4]).toBeCloseTo(1.3, 8);
    expect(signal[4]).toBeNull();
    expect(signal[5]).toBeNull();
    expect(line[6]).toBeCloseTo(1.00833333, 6);
    expect(signal[6]).toBeCloseTo(1.08611111, 6);
    expect(line[10]).toBeCloseTo(1.338741, 5);
    expect(signal[10]).toBeCloseTo(1.16619727, 5);
    expect(line[19]).toBeCloseTo(1.38365019, 5);
    expect(signal[19]).toBeCloseTo(1.25103535, 5);
  });

  it("produces a finite MACD and signal on the last bar of a long close series", () => {
    const closes = Array.from({ length: 120 }, (_, i) => 2000 + Math.sin(i / 4) * 8 + i * 0.1);
    const { macd: line, signal } = macd(closes);
    expect(line[25]).not.toBeNull();
    expect(signal[25 + 8]).not.toBeNull();
    expect(line.at(-1)).not.toBeNull();
    expect(signal.at(-1)).not.toBeNull();
  });
});
