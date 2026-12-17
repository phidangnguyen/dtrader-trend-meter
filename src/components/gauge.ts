import { verdictOf, type Verdict, type VerdictKey } from "@/engine/format";

/** Gauge scale. Zone cuts match the rounded-percent verdict. */
export const GAUGE_MIN = -100;
export const GAUGE_MAX = 100;

/** Visual gap between arc segments, in score units. */
export const SEGMENT_GAP = 1.6;

export interface GaugeZone {
  key: VerdictKey;
  from: number;
  to: number;
  color: string;
}

/** Half-circle segments, left (bearish) to right (bullish). */
export const GAUGE_ZONES: GaugeZone[] = [
  { key: "strongBear", from: -100, to: -60, color: "#e11d48" },
  { key: "bear", from: -60, to: -30, color: "#fb7185" },
  { key: "side", from: -30, to: 30, color: "#71717a" },
  { key: "bull", from: 30, to: 60, color: "#4ade80" },
  { key: "strongBull", from: 60, to: 100, color: "#22c55e" },
];

export function clampGauge(value: number, min = GAUGE_MIN, max = GAUGE_MAX): number {
  if (value === Number.POSITIVE_INFINITY) return max;
  if (value === Number.NEGATIVE_INFINITY) return min;
  if (!Number.isFinite(value)) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

/**
 * Degrees from straight up.
 * -90 points left (most bearish), 0 points up, +90 points right (most bullish).
 */
export function gaugeRotation(value: number, min = GAUGE_MIN, max = GAUGE_MAX): number {
  const span = max - min;
  if (!Number.isFinite(span) || span === 0) return 0;
  const t = (clampGauge(value, min, max) - min) / span;
  return (t - 0.5) * 180;
}

/** Math angle in radians, 0 at the right, increasing counterclockwise, y up. */
export function gaugeAngle(value: number, min = GAUGE_MIN, max = GAUGE_MAX): number {
  return ((90 - gaugeRotation(value, min, max)) * Math.PI) / 180;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function gaugePoint(
  cx: number,
  cy: number,
  radius: number,
  value: number,
  min = GAUGE_MIN,
  max = GAUGE_MAX,
): { x: number; y: number } {
  const angle = gaugeAngle(value, min, max);
  return {
    x: round2(cx + Math.cos(angle) * radius),
    y: round2(cy - Math.sin(angle) * radius),
  };
}

/**
 * SVG sweep-flag for the upper semicircle.
 * 1 is clockwise: from the left point, through the top, to the right point.
 * 0 bulges downward, which clips into flat chords and stubs under the baseline.
 */
export const GAUGE_ARC_SWEEP = 1;

/** Standard-position degrees: 180 left, 90 straight up, 0 right. */
export function gaugeBearing(value: number, min = GAUGE_MIN, max = GAUGE_MAX): number {
  return (gaugeAngle(value, min, max) * 180) / Math.PI;
}

/** Upper semicircle from `from` to `to`. rx and ry are equal, so the arc is circular. */
export function gaugeArcPath(
  from: number,
  to: number,
  cx: number,
  cy: number,
  radius: number,
  min = GAUGE_MIN,
  max = GAUGE_MAX,
): string {
  const start = gaugePoint(cx, cy, radius, from, min, max);
  const end = gaugePoint(cx, cy, radius, to, min, max);
  const sweep = Math.abs(gaugeAngle(from, min, max) - gaugeAngle(to, min, max));
  const large = sweep > Math.PI + 1e-6 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${large} ${GAUGE_ARC_SWEEP} ${end.x} ${end.y}`;
}

export interface GaugeSegment {
  key: VerdictKey;
  from: number;
  to: number;
  color: string;
}

export function gaugeSegments(gap = SEGMENT_GAP): GaugeSegment[] {
  return GAUGE_ZONES.map((zone, index) => {
    const first = index === 0;
    const last = index === GAUGE_ZONES.length - 1;
    return {
      key: zone.key,
      color: zone.color,
      from: first ? zone.from : zone.from + gap,
      to: last ? zone.to : zone.to - gap,
    };
  });
}

/** Verdict for a value on the -100..100 gauge. Uses the same rounding as the score. */
export function zoneOf(value: number): Verdict {
  return verdictOf(value);
}

export function zoneColor(value: number): string {
  const key = zoneOf(value).key;
  return GAUGE_ZONES.find((zone) => zone.key === key)?.color ?? GAUGE_ZONES[2].color;
}

/** Map a signed score onto the gauge using its own maximum (for a timeframe). */
export function normalizeToGauge(value: number, maxAbs: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maxAbs) || maxAbs === 0) return 0;
  return clampGauge((value / Math.abs(maxAbs)) * 100);
}
