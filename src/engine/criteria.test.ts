import { describe, expect, it } from "vitest";
import { CRITERIA, scoreEmaPair, scoreMacdSignal, scorePriceEma, scoreZero, type TimeframeInput } from "./criteria";
import { verdictOf } from "./format";
import { applyWeight, maxBase, maxTotal, scoreSnapshots, toPercent, WEIGHTS } from "./score";

function input(partial: Partial<TimeframeInput>): TimeframeInput {
  return {
    open: 0,
    high: 0,
    low: 0,
    close: 0,
    ema21: 0,
    ema34: 0,
    ema89: 0,
    macd: 0,
    signal: 0,
    prevMacd: 0,
    prevSignal: 0,
    ...partial,
  };
}

describe("Giá/EMA", () => {
  const emas = { ema21: 10, ema34: 12, ema89: 11 };

  it("scores +30 when the whole candle is above every EMA", () => {
    expect(scorePriceEma(input({ ...emas, low: 12.01, high: 13, close: 12.5 }))).toEqual({
      score: 30,
      reason: "nằm trọn trên 3 EMA",
    });
  });

  it("scores +20 for a cross up: the wick touches or overlaps an EMA and the close is above all three", () => {
    expect(scorePriceEma(input({ ...emas, low: 12, high: 13, close: 12.4 })).score).toBe(20);
    expect(scorePriceEma(input({ ...emas, low: 11.5, high: 13, close: 12.4 }))).toMatchObject({
      score: 20,
      reason: "cắt lên, đóng trên 3 EMA",
    });
  });

  it("does not treat a touch of the highest EMA as fully above", () => {
    const touched = scorePriceEma(input({ ema21: 10, ema34: 10, ema89: 10, low: 10, high: 11, close: 10.5 }));
    expect(touched.score).toBe(20);
  });

  it("scores +10 when the close is above exactly 2 of 3 EMAs", () => {
    expect(scorePriceEma(input({ ...emas, low: 10.5, high: 12.2, close: 11.5 }))).toEqual({
      score: 10,
      reason: "trên 2/3 EMA",
    });
  });

  it("scores 0 when the close is mixed inside the EMAs", () => {
    expect(scorePriceEma(input({ ema21: 10, ema34: 11, ema89: 12, low: 10.6, high: 11.4, close: 11 }))).toEqual({
      score: 0,
      reason: "lẫn trong EMA",
    });
  });

  it("scores 0 when the close equals one EMA and is beyond only one other", () => {
    expect(scorePriceEma(input({ ema21: 10, ema34: 11, ema89: 12, low: 10.4, high: 11.2, close: 11 })).score).toBe(0);
  });

  it("mirrors the bearish side, including a touch that is not fully below", () => {
    expect(scorePriceEma(input({ ...emas, high: 9.9, low: 9, close: 9.4 }))).toMatchObject({ score: -30 });
    expect(scorePriceEma(input({ ...emas, high: 10, low: 9, close: 9.5 })).score).toBe(-20);
    expect(scorePriceEma(input({ ...emas, high: 11.4, low: 9.5, close: 9.8 }))).toEqual({
      score: -20,
      reason: "cắt xuống, đóng dưới 3 EMA",
    });
    expect(scorePriceEma(input({ ...emas, low: 10.2, high: 12.5, close: 10.4 })).score).toBe(-10);
  });
});

describe("EMA pairs", () => {
  it("scores +10, -10, or 0 when the shorter EMA is above, below, or equal", () => {
    expect(scoreEmaPair(21, 20, "21", "34")).toEqual({ score: 10, reason: "21 > 34" });
    expect(scoreEmaPair(20, 21, "21", "34")).toEqual({ score: -10, reason: "21 < 34" });
    expect(scoreEmaPair(20, 20, "34", "89")).toEqual({ score: 0, reason: "34 = 89" });
  });
});

describe("MACD/Signal cross detection", () => {
  it("scores +30 when MACD stays above Signal, and +20 when it crosses up on this candle", () => {
    expect(scoreMacdSignal(input({ macd: 0.4, signal: 0.2, prevMacd: 0.3, prevSignal: 0.1 }))).toEqual({
      score: 30,
      reason: "trên Signal",
    });
    expect(scoreMacdSignal(input({ macd: 0.2, signal: -0.1, prevMacd: -0.3, prevSignal: -0.1 }))).toEqual({
      score: 20,
      reason: "vừa cắt lên",
    });
    expect(scoreMacdSignal(input({ macd: 0.2, signal: 0.1, prevMacd: 0.1, prevSignal: 0.1 })).score).toBe(20);
  });

  it("scores -30 for a continued short and -20 for a cross down, including a previous equal", () => {
    expect(scoreMacdSignal(input({ macd: -0.2, signal: 0.3, prevMacd: -0.4, prevSignal: 0.1 }))).toEqual({
      score: -30,
      reason: "dưới Signal",
    });
    expect(scoreMacdSignal(input({ macd: -0.2, signal: 0.1, prevMacd: 0.4, prevSignal: 0.1 })).score).toBe(-20);
    expect(scoreMacdSignal(input({ macd: -0.1, signal: 0.2, prevMacd: 0.2, prevSignal: 0.2 })).score).toBe(-20);
  });

  it("scores 0 when MACD equals Signal on this candle", () => {
    expect(scoreMacdSignal(input({ macd: 0.25, signal: 0.25, prevMacd: 0.1, prevSignal: 0.4 }))).toEqual({
      score: 0,
      reason: "MACD = Signal",
    });
  });
});

describe("Zero", () => {
  it("scores +10 only when both are above zero and -10 only when both are below", () => {
    expect(scoreZero(input({ macd: 1, signal: 0.4 }))).toEqual({ score: 10, reason: "cả 2 trên Zero" });
    expect(scoreZero(input({ macd: -0.2, signal: -0.4 }))).toEqual({ score: -10, reason: "cả 2 dưới Zero" });
    expect(scoreZero(input({ macd: 0.2, signal: -0.1 }))).toEqual({ score: 0, reason: "chưa cùng trên Zero" });
    expect(scoreZero(input({ macd: -0.2, signal: 0.3 }))).toEqual({ score: 0, reason: "chưa cùng dưới Zero" });
    expect(scoreZero(input({ macd: 0, signal: 0 })).score).toBe(0);
  });
});

describe("the worked example", () => {
  const m5 = input({
    open: 11.5,
    high: 12,
    low: 11,
    close: 12,
    ema21: 10,
    ema34: 9,
    ema89: 8,
    macd: 0.2,
    signal: -0.1,
    prevMacd: -0.3,
    prevSignal: -0.1,
  });
  const m15 = input({
    open: 11.3,
    high: 12.4,
    low: 11.2,
    close: 11.5,
    ema21: 12,
    ema34: 10,
    ema89: 11,
    macd: 1,
    signal: 0.5,
    prevMacd: 0.8,
    prevSignal: 0.4,
  });
  const h1 = input({
    open: 10.8,
    high: 11.4,
    low: 10.6,
    close: 11,
    ema21: 10,
    ema34: 11,
    ema89: 12,
    macd: -0.2,
    signal: 0.3,
    prevMacd: -0.4,
    prevSignal: 0.1,
  });

  it("scores M5 [+30,+10,+10,+10,+20,0]=+80→+120, M15 +60→+72, H1 -60→-48, total +144/350 = +41% Bullish", () => {
    const result = scoreSnapshots({ M5: m5, M15: m15, H1: h1 });
    expect(result.frames.map((frame) => frame.criteria.map((row) => row.score))).toEqual([
      [30, 10, 10, 10, 20, 0],
      [10, 10, -10, 10, 30, 10],
      [0, -10, -10, -10, -30, 0],
    ]);
    expect(result.frames.map((frame) => frame.base)).toEqual([80, 60, -60]);
    expect(result.frames.map((frame) => frame.weighted)).toEqual([120, 72, -48]);
    expect(result.total).toBe(144);
    expect(result.maxTotal).toBe(350);
    expect(result.percent).toBe(41);
    expect(verdictOf(result.percent).label).toBe("BULLISH");
    expect(WEIGHTS).toEqual({ M5: 1.5, M15: 1.2, H1: 0.8 });
    expect(maxBase()).toBe(100);
    expect(applyWeight(80, 1.5)).toBe(120);
    expect(applyWeight(60, 1.2)).toBe(72);
    expect(applyWeight(-60, 0.8)).toBe(-48);
    expect(toPercent(144, 350)).toBe(41);
  });

  it("grows the denominator when a criterion is added", () => {
    const extended = [...CRITERIA, { id: "news", label: "Tin", maxPoints: 10, score: () => ({ score: 10, reason: "tốt" }) }];
    expect(maxBase(extended)).toBe(110);
    const result = scoreSnapshots({ M5: m5, M15: m15, H1: h1 }, extended);
    expect(result.maxTotal).toBe(385);
    expect(result.frames.map((frame) => frame.base)).toEqual([90, 70, -50]);
    expect(result.frames.map((frame) => frame.weighted)).toEqual([135, 84, -40]);
    expect(result.total).toBe(179);
    expect(result.percent).toBe(toPercent(179, 385));
  });
});

describe("verdict bands", () => {
  it("uses the rounded percent at every boundary", () => {
    expect(verdictOf(60).label).toBe("STRONG BULLISH");
    expect(verdictOf(59.6).label).toBe("STRONG BULLISH");
    expect(verdictOf(59).label).toBe("BULLISH");
    expect(verdictOf(30).label).toBe("BULLISH");
    expect(verdictOf(29).label).toBe("SIDEWAY");
    expect(verdictOf(0).label).toBe("SIDEWAY");
    expect(verdictOf(-29).label).toBe("SIDEWAY");
    expect(verdictOf(-30).label).toBe("BEARISH");
    expect(verdictOf(-59).label).toBe("BEARISH");
    expect(verdictOf(-60).label).toBe("STRONG BEARISH");
    expect(verdictOf(-61).label).toBe("STRONG BEARISH");
  });
});
