/** Standard EMA lengths on close. Exported so a later change is explicit. */
export const EMA_PERIODS = { fast: 21, mid: 34, slow: 89 } as const;

/** MACD 12, 26, 9. Signal is an EMA of the MACD line. */
export const MACD_PARAMS = { fast: 12, slow: 26, signal: 9 } as const;

/**
 * Standard EMA on close. The seed is the SMA of the first `period` values
 * (the same definition TradingView uses for `ta.ema`), then
 * EMA = close * k + previous * (1 - k), k = 2 / (period + 1).
 * Earlier slots are null.
 */
export function ema(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export interface MacdSeries {
  macd: (number | null)[];
  signal: (number | null)[];
}

/**
 * MACD line = EMA(fast) - EMA(slow). Signal = EMA(signalPeriod) of that line,
 * seeded with an SMA once `signalPeriod` MACD values exist. Warm-up slots are null.
 */
export function macd(
  closes: number[],
  fast: number = MACD_PARAMS.fast,
  slow: number = MACD_PARAMS.slow,
  signalPeriod: number = MACD_PARAMS.signal,
): MacdSeries {
  const fastEma = ema(closes, fast);
  const slowEma = ema(closes, slow);
  const line: (number | null)[] = closes.map((_, i) => {
    const f = fastEma[i];
    const s = slowEma[i];
    return f == null || s == null ? null : f - s;
  });
  const signal: (number | null)[] = Array(closes.length).fill(null);
  const start = line.findIndex((value) => value != null);
  if (start < 0) return { macd: line, signal };
  const macdValues: number[] = [];
  for (let i = start; i < line.length; i++) {
    const value = line[i];
    if (value == null) break;
    macdValues.push(value);
  }
  const signalEma = ema(macdValues, signalPeriod);
  for (let i = 0; i < signalEma.length; i++) signal[start + i] = signalEma[i];
  return { macd: line, signal };
}
