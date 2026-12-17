export const TZ = "Asia/Ho_Chi_Minh";

export const COLORS = {
  bg: "#0B0F14",
  panel: "#121821",
  panel2: "#18202B",
  border: "#243041",
  text: "#E6EDF3",
  muted: "#8B98A8",
  faint: "#5C6878",
  green: "#22C55E",
  greenStrong: "#16A34A",
  red: "#EF4444",
  redStrong: "#DC2626",
  gray: "#94A3B8",
  gold: "#EAB308",
} as const;

export type VerdictKey = "strongBull" | "bull" | "side" | "bear" | "strongBear";

export interface Verdict {
  key: VerdictKey;
  label: string;
  icon: string;
  color: string;
}

/** Verdict uses the rounded percent, matching the gauge zones. */
export function verdictOf(pct: number): Verdict {
  const p = Math.round(pct);
  if (p >= 60) return { key: "strongBull", label: "STRONG BULLISH", icon: "🟢🟢", color: COLORS.greenStrong };
  if (p >= 30) return { key: "bull", label: "BULLISH", icon: "🟢", color: COLORS.green };
  if (p <= -60) return { key: "strongBear", label: "STRONG BEARISH", icon: "🔴🔴", color: COLORS.redStrong };
  if (p <= -30) return { key: "bear", label: "BEARISH", icon: "🔴", color: COLORS.red };
  return { key: "side", label: "SIDEWAY", icon: "⚪", color: COLORS.gray };
}

export function sign(n: number, digits = 0): string {
  const rounded = Number(n.toFixed(digits));
  const body = Math.abs(rounded).toFixed(digits);
  if (rounded > 0) return `+${body}`;
  if (rounded < 0) return `\u2212${body}`;
  return digits === 0 ? "0" : (0).toFixed(digits);
}

export function formatPoints(n: number): string {
  const tenths = Math.round(n * 10);
  const digits = tenths % 10 === 0 ? 0 : 1;
  return sign(tenths / 10, digits);
}

export function formatAbsPoints(n: number): string {
  const tenths = Math.round(Math.abs(n) * 10);
  const digits = tenths % 10 === 0 ? 0 : 1;
  return (tenths / 10).toFixed(digits);
}

export function formatWeight(weight: number): string {
  return weight.toFixed(1).replace(".", ",");
}

export function colorOf(n: number): string {
  if (n > 0) return COLORS.green;
  if (n < 0) return COLORS.red;
  return COLORS.muted;
}

function ictParts(ms: number): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const out: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(ms))) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return out;
}

export function formatIctTime(ms: number): string {
  const parts = ictParts(ms);
  return `${parts.hour}:${parts.minute}`;
}

export function formatIctDate(ms: number): string {
  const parts = ictParts(ms);
  return `${parts.day}/${parts.month}/${parts.year}`;
}

export function formatIctClock(ms: number): string {
  const parts = ictParts(ms);
  return `${parts.hour}:${parts.minute}:${parts.second}`;
}
