import { describe, expect, it } from "vitest";
import { TF_MS, type Candle, type Timeframe } from "./candles";
import { formatIctDate, formatIctTime, formatPoints, formatWeight } from "./format";
import { buildReading, HISTORY_LIMIT } from "./reading";

function series(tf: Timeframe, lastClosedOpenIso: string, count: number, withForming: boolean): Candle[] {
  const step = TF_MS[tf];
  const lastOpen = Date.parse(lastClosedOpenIso);
  const candles: Candle[] = [];
  for (let age = count - 1; age >= 0; age--) {
    const openTime = lastOpen - age * step;
    const close = 1800 + (count - age) * 0.35;
    candles.push({ openTime, open: close - 0.2, high: close + 0.4, low: close - 0.5, close });
  }
  if (withForming) {
    candles.push({ openTime: lastOpen + step, open: 9999, high: 9999, low: 9999, close: 9999 });
  }
  return candles;
}

describe("ICT clock", () => {
  it("shows 17:03 ICT for 10:03 UTC", () => {
    const ms = Date.parse("2026-12-17T10:03:00Z");
    expect(formatIctTime(ms)).toBe("17:03");
    expect(formatIctDate(ms)).toBe("17/12/2026");
  });

  it("formats weights and points the way the cards do", () => {
    expect(formatWeight(1.5)).toBe("1,5");
    expect(formatWeight(0.8)).toBe("0,8");
    expect(formatPoints(120)).toBe("+120");
    expect(formatPoints(-48)).toBe("\u221248");
    expect(formatPoints(0)).toBe("0");
    expect(formatPoints(72.4)).toBe("+72.4");
  });
});

describe("closed-candle selection", () => {
  it("checking at 17:03 ICT uses the candle that closed at 17:00 and ignores the forming bar", () => {
    const now = Date.parse("2026-12-17T10:03:00Z");
    const view = buildReading({
      now,
      price: 3672.5,
      priceLive: true,
      source: { id: "okx", label: "OKX XAU-USD", warning: null },
      series: {
        M5: series("M5", "2026-12-17T09:55:00Z", 200, true),
        M15: series("M15", "2026-12-17T09:45:00Z", 200, true),
        H1: series("H1", "2026-12-17T09:00:00Z", 200, true),
      },
    });
    expect(view.candleClose).toBe("17:00");
    expect(view.date).toBe("17/12/2026");
    expect(view.checkedAt.startsWith("17:03")).toBe(true);
    expect(view.frames.map((frame) => frame.candleClose)).toEqual(["17:00", "17:00", "17:00"]);
    expect(view.frames.every((frame) => frame.close !== 9999)).toBe(true);
    expect(view.history).toHaveLength(HISTORY_LIMIT);
    expect(view.history.at(-1)?.time).toBe("17:00");
    expect(view.previous?.candleClose).toBe("16:55");
    expect(view.percent).toBeGreaterThanOrEqual(-100);
    expect(view.percent).toBeLessThanOrEqual(100);
  });

  it("at 17:08 ICT keeps M15 and H1 on the 17:00 close while M5 moves to 17:05", () => {
    const now = Date.parse("2026-12-17T10:08:00Z");
    const view = buildReading({
      now,
      price: 3670,
      priceLive: false,
      source: { id: "oanda", label: "OANDA bid", warning: null },
      series: {
        M5: series("M5", "2026-12-17T10:00:00Z", 200, true),
        M15: series("M15", "2026-12-17T09:45:00Z", 200, true),
        H1: series("H1", "2026-12-17T09:00:00Z", 200, true),
      },
    });
    expect(view.frames.map((frame) => [frame.tf, frame.candleClose])).toEqual([
      ["M5", "17:05"],
      ["M15", "17:00"],
      ["H1", "17:00"],
    ]);
    expect(view.previous?.candleClose).toBe("17:00");
  });

  it("refuses to score when warmup history is missing", () => {
    const now = Date.parse("2026-12-17T10:03:00Z");
    expect(() =>
      buildReading({
        now,
        price: 1,
        priceLive: false,
        source: { id: "okx", label: "OKX", warning: null },
        series: {
          M5: series("M5", "2026-12-17T09:55:00Z", 10, false),
          M15: series("M15", "2026-12-17T09:45:00Z", 10, false),
          H1: series("H1", "2026-12-17T09:00:00Z", 10, false),
        },
      }),
    ).toThrow(/Không đủ nến/);
  });
});
