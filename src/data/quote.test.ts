import { describe, expect, it } from "vitest";
import { change24hPercent, changeFromHourly } from "./quote";

describe("24h change", () => {
  it("uses the open price when the feed provides one", () => {
    expect(change24hPercent(110, 100)).toBeCloseTo(10);
    expect(change24hPercent(90, 100)).toBeCloseTo(-10);
    expect(change24hPercent(100, 0)).toBeNull();
    expect(change24hPercent(Number.NaN, 100)).toBeNull();
    expect(change24hPercent(100, null)).toBeNull();
  });

  it("falls back to the hourly close at or before 24 hours ago", () => {
    const hour = 60 * 60_000;
    const now = Date.parse("2026-12-17T12:00:00Z");
    const hourly = [-30, -25, -24, -23, -1].map((ago) => ({
      openTime: now + ago * hour,
      close: 1000 + ago,
    }));
    expect(changeFromHourly(hourly, 1100, now)).toBeCloseTo(((1100 - (1000 - 24)) / (1000 - 24)) * 100);
    expect(changeFromHourly(hourly.slice(-2), 1100, now)).toBeNull();
  });
});
