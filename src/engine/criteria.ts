/**
 * Scoring criteria for one closed candle.
 *
 * Points are scaled by 10 (30/20/10 instead of 3/2/1) so later criteria can be
 * added in the gaps. Append a CriterionDefinition to CRITERIA. The base maximum
 * and the percent denominator are derived from that list and from the timeframe
 * weights, so a new criterion updates the total without a manual rewrite.
 *
 * Bullish points are positive. Bearish points subtract the same magnitude.
 * Price, EMA and MACD all come from the last closed candle. The MACD cross
 * also looks at the previous closed candle of the same timeframe.
 */

export interface TimeframeInput {
  open: number;
  high: number;
  low: number;
  close: number;
  ema21: number;
  ema34: number;
  ema89: number;
  macd: number;
  signal: number;
  prevMacd: number;
  prevSignal: number;
}

export interface CriterionScore {
  score: number;
  reason: string;
}

export interface CriterionDefinition {
  id: string;
  label: string;
  maxPoints: number;
  score: (input: TimeframeInput) => CriterionScore;
}

function finite(...values: number[]): boolean {
  return values.every((value) => Number.isFinite(value));
}

/** Giá/EMA. Fully outside the three EMAs, then a cross (wick overlaps, close beyond all three), then 2 of 3. */
export function scorePriceEma(input: TimeframeInput): CriterionScore {
  const { high, low, close, ema21, ema34, ema89 } = input;
  if (!finite(high, low, close, ema21, ema34, ema89)) return { score: 0, reason: "thiếu dữ liệu" };
  const emas = [ema21, ema34, ema89];
  const highest = Math.max(...emas);
  const lowest = Math.min(...emas);
  if (low > highest) return { score: 30, reason: "nằm trọn trên 3 EMA" };
  if (high < lowest) return { score: -30, reason: "nằm trọn dưới 3 EMA" };
  if (emas.every((value) => close > value)) return { score: 20, reason: "cắt lên, đóng trên 3 EMA" };
  if (emas.every((value) => close < value)) return { score: -20, reason: "cắt xuống, đóng dưới 3 EMA" };
  const above = emas.filter((value) => close > value).length;
  const below = emas.filter((value) => close < value).length;
  if (above >= 2) return { score: 10, reason: "trên 2/3 EMA" };
  if (below >= 2) return { score: -10, reason: "dưới 2/3 EMA" };
  return { score: 0, reason: "lẫn trong EMA" };
}

export function scoreEmaPair(shorter: number, longer: number, shortName: string, longName: string): CriterionScore {
  if (!finite(shorter, longer)) return { score: 0, reason: "thiếu dữ liệu" };
  if (shorter > longer) return { score: 10, reason: `${shortName} > ${longName}` };
  if (shorter < longer) return { score: -10, reason: `${shortName} < ${longName}` };
  return { score: 0, reason: `${shortName} = ${longName}` };
}

/**
 * MACD/Signal. Continuation (this candle and the previous one on the same side) is ±30.
 * A cross on this candle is ±20: previous MACD <= Signal for a cross up, previous MACD >= Signal for a cross down.
 * MACD equal to Signal on this candle is 0.
 */
export function scoreMacdSignal(input: TimeframeInput): CriterionScore {
  const { macd, signal, prevMacd, prevSignal } = input;
  if (!finite(macd, signal, prevMacd, prevSignal)) return { score: 0, reason: "thiếu nến trước" };
  if (macd === signal) return { score: 0, reason: "MACD = Signal" };
  if (macd > signal && prevMacd > prevSignal) return { score: 30, reason: "trên Signal" };
  if (macd > signal && prevMacd <= prevSignal) return { score: 20, reason: "vừa cắt lên" };
  if (macd < signal && prevMacd < prevSignal) return { score: -30, reason: "dưới Signal" };
  if (macd < signal && prevMacd >= prevSignal) return { score: -20, reason: "vừa cắt xuống" };
  return { score: 0, reason: "MACD = Signal" };
}

export function scoreZero(input: TimeframeInput): CriterionScore {
  const { macd, signal } = input;
  if (!finite(macd, signal)) return { score: 0, reason: "thiếu dữ liệu" };
  if (macd > 0 && signal > 0) return { score: 10, reason: "cả 2 trên Zero" };
  if (macd < 0 && signal < 0) return { score: -10, reason: "cả 2 dưới Zero" };
  if (macd < signal) return { score: 0, reason: "chưa cùng dưới Zero" };
  return { score: 0, reason: "chưa cùng trên Zero" };
}

export const CRITERIA: CriterionDefinition[] = [
  { id: "priceEma", label: "Giá/EMA", maxPoints: 30, score: scorePriceEma },
  { id: "ema2134", label: "21/34", maxPoints: 10, score: (input) => scoreEmaPair(input.ema21, input.ema34, "21", "34") },
  { id: "ema3489", label: "34/89", maxPoints: 10, score: (input) => scoreEmaPair(input.ema34, input.ema89, "34", "89") },
  { id: "ema2189", label: "21/89", maxPoints: 10, score: (input) => scoreEmaPair(input.ema21, input.ema89, "21", "89") },
  { id: "macdSignal", label: "MACD/Signal", maxPoints: 30, score: scoreMacdSignal },
  { id: "zero", label: "Zero", maxPoints: 10, score: scoreZero },
];
