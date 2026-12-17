export const TIMEFRAMES = ["M5", "M15", "H1"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export const TF_MS: Record<Timeframe, number> = {
  M5: 5 * 60_000,
  M15: 15 * 60_000,
  H1: 60 * 60_000,
};

export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export function candleCloseTime(candle: Candle, tf: Timeframe): number {
  return candle.openTime + TF_MS[tf];
}

/** A candle is closed when its close time is at or before `now`. The bar that is still forming is excluded. */
export function isClosed(candle: Candle, tf: Timeframe, now: number): boolean {
  return candleCloseTime(candle, tf) <= now;
}

export function dedupeSort(candles: Candle[]): Candle[] {
  const byOpen = new Map<number, Candle>();
  for (const candle of candles) byOpen.set(candle.openTime, candle);
  return [...byOpen.values()].sort((a, b) => a.openTime - b.openTime);
}

/** Last index whose candle is already closed at `time`, or -1. `candles` must be sorted by open time. */
export function lastIndexClosedAt(candles: Candle[], tf: Timeframe, time: number): number {
  let lo = 0;
  let hi = candles.length - 1;
  let answer = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candleCloseTime(candles[mid], tf) <= time) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}
