import { TF_MS, type Candle, type Timeframe } from "@/engine/candles";

export interface OkxParseResult {
  closed: Candle[];
  formingClose: number | null;
}

/**
 * Index candles keep confirm in column 5.
 * Spot candles are longer: column 5 is volume and confirm is the last field.
 * Both become `[ts, o, h, l, c, confirm]` for `parseOkxRows`.
 */
export function okxScoreRow(row: string[], kind: "index" | "spot"): string[] | null {
  if (!row || row.length < 5) return null;
  const confirm = kind === "index" ? row[5] : row[row.length - 1];
  if (confirm == null || confirm === "") return null;
  return [row[0], row[1], row[2], row[3], row[4], confirm];
}

/** OKX index candles: [ts, open, high, low, close, confirm]. confirm 0 is still forming. */
export function parseOkxRows(rows: string[][], tf: Timeframe, now: number): OkxParseResult {
  let formingOpen = -1;
  let formingClose: number | null = null;
  const closed: Candle[] = [];
  for (const row of rows) {
    if (!row || row.length < 5) continue;
    const openTime = Number(row[0]);
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    if (![openTime, open, high, low, close].every(Number.isFinite) || high < low) continue;
    const confirmed = row[5] !== "0" && openTime + TF_MS[tf] <= now;
    if (!confirmed) {
      if (openTime >= formingOpen) {
        formingOpen = openTime;
        formingClose = close;
      }
      continue;
    }
    closed.push({ openTime, open, high, low, close });
  }
  closed.sort((a, b) => a.openTime - b.openTime);
  const deduped: Candle[] = [];
  for (const candle of closed) {
    if (deduped.length && deduped[deduped.length - 1].openTime === candle.openTime) deduped[deduped.length - 1] = candle;
    else deduped.push(candle);
  }
  const lastClosedOpen = deduped.length ? deduped[deduped.length - 1].openTime : -1;
  if (formingOpen < lastClosedOpen) formingClose = null;
  return { closed: deduped, formingClose };
}

export interface OandaBidCandle {
  complete?: boolean;
  time: string;
  bid?: { o: string; h: string; l: string; c: string };
}

export function parseOandaTime(raw: string): number {
  const trimmed = raw.trim();
  const shortened = trimmed.replace(/(\.\d{3})\d+/, "$1");
  const ms = Date.parse(shortened);
  if (Number.isNaN(ms)) throw new Error(`Không đọc được thời gian nến OANDA: ${raw}`);
  return ms;
}

export function parseOandaCandles(candles: OandaBidCandle[], tf: Timeframe, now: number): OkxParseResult {
  let formingOpen = -1;
  let formingClose: number | null = null;
  const closed: Candle[] = [];
  for (const candle of candles) {
    if (!candle?.bid) continue;
    const openTime = parseOandaTime(candle.time);
    const open = Number(candle.bid.o);
    const high = Number(candle.bid.h);
    const low = Number(candle.bid.l);
    const close = Number(candle.bid.c);
    if (![openTime, open, high, low, close].every(Number.isFinite) || high < low) continue;
    const confirmed = candle.complete !== false && openTime + TF_MS[tf] <= now;
    if (!confirmed) {
      if (openTime >= formingOpen) {
        formingOpen = openTime;
        formingClose = close;
      }
      continue;
    }
    closed.push({ openTime, open, high, low, close });
  }
  closed.sort((a, b) => a.openTime - b.openTime);
  return { closed, formingClose };
}
