import { describe, expect, it } from "vitest";
import { verdictOf } from "@/engine/format";
import {
  GAUGE_ZONES,
  clampGauge,
  GAUGE_ARC_SWEEP,
  gaugeAngle,
  gaugeArcPath,
  gaugeBearing,
  gaugePoint,
  gaugeRotation,
  gaugeSegments,
  normalizeToGauge,
  zoneOf,
} from "./gauge";

describe("gauge angle", () => {
  it("maps -100% to 180° left, 0 to straight up, and +100% to full right", () => {
    expect(gaugeBearing(-100)).toBeCloseTo(180);
    expect(gaugeBearing(0)).toBeCloseTo(90);
    expect(gaugeBearing(100)).toBeCloseTo(0);
    expect(gaugeRotation(-100)).toBe(-90);
    expect(gaugeRotation(0)).toBe(0);
    expect(gaugeRotation(100)).toBe(90);
    const left = gaugePoint(0, 0, 10, -100);
    const up = gaugePoint(0, 0, 10, 0);
    const right = gaugePoint(0, 0, 10, 100);
    expect(left.x).toBeCloseTo(-10);
    expect(left.y).toBeCloseTo(0);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(-10);
    expect(right.x).toBeCloseTo(10);
    expect(right.y).toBeCloseTo(0);
  });

  it("places the zone boundaries on the arc", () => {
    expect(gaugeRotation(-60)).toBeCloseTo(-54);
    expect(gaugeRotation(-30)).toBeCloseTo(-27);
    expect(gaugeRotation(30)).toBeCloseTo(27);
    expect(gaugeRotation(60)).toBeCloseTo(54);
  });

  it("clamps values outside the scale", () => {
    expect(gaugeRotation(150)).toBe(90);
    expect(gaugeRotation(-240)).toBe(-90);
    expect(gaugeRotation(Number.NaN)).toBe(0);
    expect(clampGauge(Number.POSITIVE_INFINITY)).toBe(100);
  });

  it("puts -100 on the left, 0 above the hub, and +100 on the right", () => {
    const left = gaugePoint(100, 100, 70, -100);
    const up = gaugePoint(100, 100, 70, 0);
    const right = gaugePoint(100, 100, 70, 100);
    expect(left.x).toBeCloseTo(30);
    expect(left.y).toBeCloseTo(100);
    expect(up.x).toBeCloseTo(100);
    expect(up.y).toBeCloseTo(30);
    expect(right.x).toBeCloseTo(170);
    expect(right.y).toBeCloseTo(100);
  });

  it("draws a circular upper arc, clockwise through the top", () => {
    expect(GAUGE_ARC_SWEEP).toBe(1);
    const path = gaugeArcPath(-100, 100, 100, 100, 70);
    expect(path).toBe("M 30 100 A 70 70 0 0 1 170 100");
    const quarter = gaugeArcPath(-100, 0, 100, 100, 70);
    expect(quarter).toContain("A 70 70 0 0 1 ");
    expect(quarter.endsWith("100 30")).toBe(true);
    const mid = gaugePoint(100, 100, 70, 0);
    const left = gaugePoint(100, 100, 70, -100);
    expect(mid.y).toBeLessThan(left.y);
    for (const segment of gaugeSegments()) {
      const segmentPath = gaugeArcPath(segment.from, segment.to, 160, 150, 100);
      expect(segmentPath).toContain("A 100 100 0 0 1 ");
    }
  });
});

describe("gauge zones", () => {
  it("uses the same cuts as the score verdict", () => {
    const samples = [100, 60, 59.6, 59, 30, 29.6, 29, 0, -29, -29.5, -30, -59, -60, -61];
    for (const sample of samples) {
      expect(zoneOf(sample).key).toBe(verdictOf(sample).key);
      expect(zoneOf(sample).label).toBe(verdictOf(sample).label);
    }
    expect(zoneOf(60).label).toBe("STRONG BULLISH");
    expect(zoneOf(59).label).toBe("BULLISH");
    expect(zoneOf(0).label).toBe("SIDEWAY");
    expect(zoneOf(-30).label).toBe("BEARISH");
    expect(zoneOf(-60).label).toBe("STRONG BEARISH");
  });

  it("splits the arc into five gapped segments that still reach both ends", () => {
    const segments = gaugeSegments();
    expect(segments.map((segment) => segment.key)).toEqual(GAUGE_ZONES.map((zone) => zone.key));
    expect(segments[0].from).toBe(-100);
    expect(segments[segments.length - 1].to).toBe(100);
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      const zone = GAUGE_ZONES[index];
      expect(segment.from).toBeGreaterThanOrEqual(zone.from);
      expect(segment.to).toBeLessThanOrEqual(zone.to);
      expect(segment.to).toBeGreaterThan(segment.from);
    }
    expect(segments[0].to).toBeLessThan(segments[1].from);
  });

  it("normalizes a timeframe score onto the same -100..100 arc", () => {
    expect(normalizeToGauge(60, 150)).toBeCloseTo(40);
    expect(normalizeToGauge(-48, 80)).toBeCloseTo(-60);
    expect(normalizeToGauge(0, 120)).toBe(0);
    expect(normalizeToGauge(200, 100)).toBe(100);
    expect(normalizeToGauge(Number.NaN, 150)).toBe(0);
    expect(normalizeToGauge(10, 0)).toBe(0);
  });
});
