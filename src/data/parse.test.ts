import { describe, expect, it } from "vitest";
import { okxScoreRow, parseOandaCandles, parseOandaTime, parseOkxRows } from "./parse";

describe("OKX index candles", () => {
  it("drops the forming candle and keeps closed candles in time order", () => {
    const now = Date.parse("2026-12-17T11:16:00Z");
    const closedOpen = Date.parse("2026-12-17T11:10:00Z");
    const formingOpen = Date.parse("2026-12-17T11:15:00Z");
    const parsed = parseOkxRows(
      [
        [String(formingOpen), "3673.78", "3674.13", "3672.21", "3672.58", "0"],
        [String(closedOpen), "3677.91", "3678.91", "3672.98", "3673.78", "1"],
      ],
      "M5",
      now,
    );
    expect(parsed.closed).toHaveLength(1);
    expect(parsed.closed[0].openTime).toBe(closedOpen);
    expect(parsed.closed[0].close).toBeCloseTo(3673.78);
    expect(parsed.formingClose).toBeCloseTo(3672.58);
  });

  it("also drops a candle the exchange marked complete when its close time is still in the future", () => {
    const now = Date.parse("2026-12-17T11:16:00Z");
    const formingOpen = Date.parse("2026-12-17T11:15:00Z");
    const parsed = parseOkxRows([[String(formingOpen), "1", "2", "0.5", "1.5", "1"]], "M5", now);
    expect(parsed.closed).toHaveLength(0);
    expect(parsed.formingClose).toBeCloseTo(1.5);
  });
});

describe("OKX spot candles", () => {
  it("reads confirm from the last column instead of the volume column", () => {
    const now = Date.parse("2026-12-17T11:16:00Z");
    const formingOpen = Date.parse("2026-12-17T11:15:00Z");
    const normalized = okxScoreRow(
      [String(formingOpen), "45000", "45100", "44900", "45050", "12.5", "500000", "500000", "0"],
      "spot",
    );
    expect(normalized?.[5]).toBe("0");
    const parsed = parseOkxRows([normalized!], "M5", now);
    expect(parsed.closed).toHaveLength(0);
    expect(parsed.formingClose).toBeCloseTo(45050);
  });
});

describe("OANDA candles", () => {
  it("reads nanosecond timestamps and keeps bid OHLC of closed candles only", () => {
    expect(parseOandaTime("2026-12-17T09:55:00.000000000Z")).toBe(Date.parse("2026-12-17T09:55:00.000Z"));
    const now = Date.parse("2026-12-17T10:03:00Z");
    const parsed = parseOandaCandles(
      [
        {
          complete: true,
          time: "2026-12-17T09:55:00.000000000Z",
          bid: { o: "3670.1", h: "3672.4", l: "3669.2", c: "3671.8" },
        },
        {
          complete: false,
          time: "2026-12-17T10:00:00.000000000Z",
          bid: { o: "3671.8", h: "3673.0", l: "3671.0", c: "3672.5" },
        },
      ],
      "M5",
      now,
    );
    expect(parsed.closed).toHaveLength(1);
    expect(parsed.closed[0].low).toBeCloseTo(3669.2);
    expect(parsed.formingClose).toBeCloseTo(3672.5);
  });
});
