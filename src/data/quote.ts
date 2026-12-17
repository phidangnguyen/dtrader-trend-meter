/** Percent change from the price 24h ago. Null when the reference is missing. */
export function change24hPercent(price: number, open24h: number | null | undefined): number | null {
  if (!Number.isFinite(price) || open24h == null || !Number.isFinite(open24h) || open24h === 0) return null;
  return ((price - open24h) / open24h) * 100;
}

/** Last hourly close at or before `now - 24h`, for feeds without an open24h field. */
export function changeFromHourly(
  hourly: { openTime: number; close: number }[],
  price: number,
  now: number,
): number | null {
  const cutoff = now - 24 * 60 * 60_000;
  let ref: number | null = null;
  for (const candle of hourly) {
    if (candle.openTime <= cutoff) ref = candle.close;
    else break;
  }
  return change24hPercent(price, ref);
}
