import { candleCloseTime, dedupeSort, isClosed, lastIndexClosedAt, TIMEFRAMES, type Candle, type Timeframe } from "./candles";
import { ema, EMA_PERIODS, macd, MACD_PARAMS } from "./indicators";
import { scoreSnapshots, WEIGHTS } from "./score";
import { formatIctClock, formatIctDate, formatIctTime } from "./format";
import type { TimeframeInput } from "./criteria";
import type { AssetId } from "@/data/assets";

export const HISTORY_LIMIT = 24;

export interface FrameView {
  tf: Timeframe;
  weight: number;
  base: number;
  weighted: number;
  maxWeighted: number;
  candleClose: string;
  close: number;
  criteria: { id: string; label: string; score: number; reason: string }[];
}

export interface HistoryPoint {
  time: string;
  percent: number;
}

export interface DashboardView {
  ok: true;
  app: "dtrader-trend-meter";
  asset: AssetId;
  symbol: string;
  price: number;
  change24h: number | null;
  priceLive: boolean;
  date: string;
  candleClose: string;
  checkedAt: string;
  frames: FrameView[];
  total: number;
  maxTotal: number;
  percent: number;
  previous: { percent: number; candleClose: string } | null;
  history: HistoryPoint[];
  source: { id: "okx" | "oanda"; label: string; warning: string | null };
  lagNote: string | null;
}

interface BarIndicators {
  ema21: number | null;
  ema34: number | null;
  ema89: number | null;
  macd: number | null;
  signal: number | null;
}

function attach(candles: Candle[]): BarIndicators[] {
  const closes = candles.map((candle) => candle.close);
  const ema21 = ema(closes, EMA_PERIODS.fast);
  const ema34 = ema(closes, EMA_PERIODS.mid);
  const ema89 = ema(closes, EMA_PERIODS.slow);
  const macdSeries = macd(closes, MACD_PARAMS.fast, MACD_PARAMS.slow, MACD_PARAMS.signal);
  return candles.map((_, index) => ({
    ema21: ema21[index],
    ema34: ema34[index],
    ema89: ema89[index],
    macd: macdSeries.macd[index],
    signal: macdSeries.signal[index],
  }));
}

function inputAt(candles: Candle[], indicators: BarIndicators[], index: number): TimeframeInput | null {
  if (index < 1) return null;
  const candle = candles[index];
  const current = indicators[index];
  const previous = indicators[index - 1];
  if (!candle || !current || !previous) return null;
  if (
    current.ema21 == null ||
    current.ema34 == null ||
    current.ema89 == null ||
    current.macd == null ||
    current.signal == null ||
    previous.macd == null ||
    previous.signal == null
  ) {
    return null;
  }
  return {
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    ema21: current.ema21,
    ema34: current.ema34,
    ema89: current.ema89,
    macd: current.macd,
    signal: current.signal,
    prevMacd: previous.macd,
    prevSignal: previous.signal,
  };
}

export function buildReading(args: {
  series: Record<Timeframe, Candle[]>;
  now: number;
  price: number;
  priceLive: boolean;
  source: DashboardView["source"];
  asset?: AssetId;
  symbol?: string;
  change24h?: number | null;
}): DashboardView {
  const closed: Record<Timeframe, Candle[]> = { M5: [], M15: [], H1: [] };
  const indicators = {} as Record<Timeframe, BarIndicators[]>;
  for (const tf of TIMEFRAMES) {
    closed[tf] = dedupeSort(args.series[tf] ?? []).filter((candle) => isClosed(candle, tf, args.now));
    indicators[tf] = attach(closed[tf]);
  }

  const points: { closeTime: number; result: ReturnType<typeof scoreSnapshots>; framesMeta: { candleClose: string; close: number }[] }[] = [];
  const m5 = closed.M5;
  for (let index = 1; index < m5.length; index++) {
    const closeTime = candleCloseTime(m5[index], "M5");
    const inputs = {} as Record<Timeframe, TimeframeInput>;
    const framesMeta: { candleClose: string; close: number }[] = [];
    let ready = true;
    for (const tf of TIMEFRAMES) {
      const aligned = tf === "M5" ? index : lastIndexClosedAt(closed[tf], tf, closeTime);
      const row = inputAt(closed[tf], indicators[tf], aligned);
      if (!row) {
        ready = false;
        break;
      }
      inputs[tf] = row;
      framesMeta.push({ candleClose: formatIctTime(candleCloseTime(closed[tf][aligned], tf)), close: closed[tf][aligned].close });
    }
    if (!ready) continue;
    points.push({ closeTime, result: scoreSnapshots(inputs), framesMeta });
  }

  if (points.length === 0) {
    throw new Error("Không đủ nến đã đóng để tính EMA 89 và MACD. Cần thêm lịch sử.");
  }

  const recent = points.slice(-HISTORY_LIMIT);
  const latest = recent[recent.length - 1];
  const previousPoint = recent.length >= 2 ? recent[recent.length - 2] : null;
  const expectedClose = Math.floor(args.now / (5 * 60_000)) * (5 * 60_000);
  const lag = expectedClose - latest.closeTime;
  let lagNote: string | null = null;
  if (lag >= 3 * 60 * 60_000) {
    lagNote = "Thị trường có thể đang đóng cửa. Điểm dựa trên nến đã đóng gần nhất.";
  } else if (lag >= 10 * 60_000) {
    lagNote = "Nguồn chưa kịp nến M5 mới. Điểm vẫn theo nến đã đóng gần nhất.";
  }

  const price = Number.isFinite(args.price) ? args.price : latest.framesMeta[0].close;
  return {
    ok: true,
    app: "dtrader-trend-meter",
    asset: args.asset ?? "xau",
    symbol: args.symbol ?? "XAUUSD",
    price,
    change24h: args.change24h ?? null,
    priceLive: args.priceLive && Number.isFinite(args.price),
    date: formatIctDate(latest.closeTime),
    candleClose: formatIctTime(latest.closeTime),
    checkedAt: formatIctClock(args.now),
    frames: latest.result.frames.map((frame, index) => ({
      tf: frame.tf,
      weight: frame.weight,
      base: frame.base,
      weighted: frame.weighted,
      maxWeighted: frame.maxWeighted,
      candleClose: latest.framesMeta[index].candleClose,
      close: latest.framesMeta[index].close,
      criteria: frame.criteria,
    })),
    total: latest.result.total,
    maxTotal: latest.result.maxTotal,
    percent: latest.result.percent,
    previous: previousPoint
      ? { percent: previousPoint.result.percent, candleClose: formatIctTime(previousPoint.closeTime) }
      : null,
    history: recent.map((point) => ({ time: formatIctTime(point.closeTime), percent: point.result.percent })),
    source: args.source,
    lagNote,
  };
}

export { WEIGHTS };
