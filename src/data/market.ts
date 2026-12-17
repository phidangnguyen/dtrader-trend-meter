import { TF_MS, type Candle, type Timeframe } from "@/engine/candles";
import { buildReading, type DashboardView } from "@/engine/reading";
import { parseOandaCandles, parseOandaTime, parseOkxRows, type OandaBidCandle } from "@/data/parse";

const OKX_ORIGIN = "https://www.okx.com";
const OKX_INDEX = "XAU-USD";

export const OKX_WARNING =
  "Nguồn tính điểm: chỉ số OKX XAU-USD (miễn phí, không cần API key). Không phải giá OANDA:XAUUSD trên biểu đồ — có thể lệch. Đặt OANDA_API_TOKEN để chấm bằng giá bid OANDA.";

const PAGE_PLAN: Record<Timeframe, { bar: string; pages: number }> = {
  M5: { bar: "5m", pages: 4 },
  M15: { bar: "15m", pages: 3 },
  H1: { bar: "1H", pages: 4 },
};

const OANDA_COUNT: Record<Timeframe, number> = { M5: 1000, M15: 800, H1: 500 };

interface SeriesPack {
  series: Record<Timeframe, Candle[]>;
  formingClose: number | null;
}

interface CacheEntry {
  at: number;
  pack: SeriesPack;
  current: boolean;
}

let okxCache: CacheEntry | null = null;
let oandaCache: { token: string; entry: CacheEntry } | null = null;
let okxInflight: Promise<SeriesPack> | null = null;
let oandaInflight: Promise<SeriesPack> | null = null;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitize(error: unknown): string {
  const message = error instanceof Error ? error.message : "lỗi không rõ";
  return message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 180);
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "dtrader-trend-meter/1.0", ...headers },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`HTTP ${response.status}`);
        await delay(400 * (attempt + 1));
        continue;
      }
      const text = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return JSON.parse(text) as unknown;
    } catch (error) {
      lastError = error;
      if (attempt === 2) break;
      await delay(400 * (attempt + 1));
    }
  }
  throw new Error(sanitize(lastError));
}

function sameWindow(a: number, b: number): boolean {
  return Math.floor(a / TF_MS.M5) === Math.floor(b / TF_MS.M5);
}

function seriesIsCurrent(series: Candle[], now: number): boolean {
  const last = series[series.length - 1];
  if (!last) return false;
  const expected = Math.floor(now / TF_MS.M5) * TF_MS.M5;
  return expected - (last.openTime + TF_MS.M5) < TF_MS.M5;
}

function cacheHit(entry: CacheEntry | null, now: number, fresh: boolean): SeriesPack | null {
  if (fresh || !entry) return null;
  const usable = entry.current ? sameWindow(entry.at, now) : now - entry.at < 5_000;
  return usable ? entry.pack : null;
}

async function fetchOkxBars(bar: string, pages: number): Promise<string[][]> {
  const seen = new Set<string>();
  const out: string[][] = [];
  let after: string | undefined;
  for (let page = 0; page < pages; page++) {
    const url = new URL("/api/v5/market/history-index-candles", OKX_ORIGIN);
    url.searchParams.set("instId", OKX_INDEX);
    url.searchParams.set("bar", bar);
    url.searchParams.set("limit", "100");
    if (after) url.searchParams.set("after", after);
    const json = (await getJson(url.toString())) as { code?: string; msg?: string; data?: string[][] };
    if (json.code !== "0") throw new Error(`OKX ${json.code ?? ""} ${json.msg ?? ""}`.trim());
    const rows = json.data ?? [];
    if (rows.length === 0) break;
    let added = 0;
    for (const row of rows) {
      const id = row?.[0];
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(row);
      added += 1;
    }
    const oldest = rows[rows.length - 1]?.[0];
    if (!oldest || added === 0 || oldest === after || rows.length < 100) break;
    after = oldest;
  }
  return out;
}

async function fetchOkxPack(now: number): Promise<SeriesPack> {
  const entries = await Promise.all(
    (Object.keys(PAGE_PLAN) as Timeframe[]).map(async (tf) => {
      const plan = PAGE_PLAN[tf];
      const rows = await fetchOkxBars(plan.bar, plan.pages);
      return [tf, parseOkxRows(rows, tf, now)] as const;
    }),
  );
  const series: Record<Timeframe, Candle[]> = { M5: [], M15: [], H1: [] };
  let formingClose: number | null = null;
  for (const [tf, parsed] of entries) {
    series[tf] = parsed.closed;
    if (tf === "M5") formingClose = parsed.formingClose;
  }
  return { series, formingClose };
}

async function fetchOkxPrice(): Promise<number | null> {
  const url = new URL("/api/v5/market/index-tickers", OKX_ORIGIN);
  url.searchParams.set("instId", OKX_INDEX);
  const json = (await getJson(url.toString())) as { code?: string; data?: { idxPx?: string }[] };
  if (json.code !== "0") return null;
  const price = Number(json.data?.[0]?.idxPx);
  return Number.isFinite(price) ? price : null;
}

function oandaOrigin(): string {
  const raw = process.env.OANDA_API_URL?.trim() || "https://api-fxpractice.oanda.com";
  const url = new URL(raw);
  if (url.protocol !== "https:" || !url.hostname.endsWith("oanda.com")) {
    throw new Error("OANDA_API_URL phải là https và thuộc oanda.com.");
  }
  return url.origin;
}

async function fetchOandaCandles(token: string, granularity: string, count: number): Promise<OandaBidCandle[]> {
  const url = new URL("/v3/instruments/XAU_USD/candles", oandaOrigin());
  url.searchParams.set("granularity", granularity);
  url.searchParams.set("price", "B");
  url.searchParams.set("count", String(count));
  const json = (await getJson(url.toString(), { Authorization: `Bearer ${token}` })) as { candles?: OandaBidCandle[] };
  return json.candles ?? [];
}

async function fetchOandaPack(token: string, now: number): Promise<SeriesPack> {
  const specs: { tf: Timeframe; granularity: string }[] = [
    { tf: "M5", granularity: "M5" },
    { tf: "M15", granularity: "M15" },
    { tf: "H1", granularity: "H1" },
  ];
  const entries = await Promise.all(
    specs.map(async (spec) => {
      const candles = await fetchOandaCandles(token, spec.granularity, OANDA_COUNT[spec.tf]);
      return [spec.tf, parseOandaCandles(candles, spec.tf, now)] as const;
    }),
  );
  const series: Record<Timeframe, Candle[]> = { M5: [], M15: [], H1: [] };
  let formingClose: number | null = null;
  for (const [tf, parsed] of entries) {
    series[tf] = parsed.closed;
    if (tf === "M5") formingClose = parsed.formingClose;
  }
  return { series, formingClose };
}

async function fetchOandaLive(token: string): Promise<number | null> {
  const candles = await fetchOandaCandles(token, "S5", 2);
  const newest = [...candles].sort((a, b) => parseOandaTime(a.time) - parseOandaTime(b.time)).at(-1);
  const close = newest?.bid ? Number(newest.bid.c) : NaN;
  return Number.isFinite(close) ? close : null;
}

async function loadOkx(now: number, fresh: boolean): Promise<DashboardView> {
  const cached = cacheHit(okxCache, now, fresh);
  const packPromise =
    cached ??
    (!fresh && okxInflight
      ? okxInflight
      : (okxInflight = fetchOkxPack(now)
          .then((pack) => {
            okxCache = { at: Date.now(), pack, current: seriesIsCurrent(pack.series.M5, Date.now()) };
            return pack;
          })
          .finally(() => {
            okxInflight = null;
          })));
  const [pack, tick] = await Promise.all([packPromise, fetchOkxPrice().catch(() => null)]);
  const price = tick ?? pack.formingClose ?? pack.series.M5.at(-1)?.close;
  if (price == null || !Number.isFinite(price)) throw new Error("OKX không trả về giá.");
  return buildReading({
    series: pack.series,
    now,
    price,
    priceLive: tick != null || pack.formingClose != null,
    source: { id: "okx", label: "OKX XAU-USD", warning: OKX_WARNING },
  });
}

async function loadOanda(token: string, now: number, fresh: boolean): Promise<DashboardView> {
  const cached = oandaCache?.token === token ? cacheHit(oandaCache.entry, now, fresh) : null;
  const pack =
    cached ??
    (!fresh && oandaCache?.token === token && oandaInflight
      ? await oandaInflight
      : await (oandaInflight = fetchOandaPack(token, now)
          .then((next) => {
            oandaCache = { token, entry: { at: Date.now(), pack: next, current: seriesIsCurrent(next.series.M5, Date.now()) } };
            return next;
          })
          .finally(() => {
            oandaInflight = null;
          })));
  let price = pack.formingClose;
  let priceLive = price != null;
  try {
    const live = await fetchOandaLive(token);
    if (live != null) {
      price = live;
      priceLive = true;
    }
  } catch {
    priceLive = price != null;
  }
  const fallback = pack.series.M5.at(-1)?.close;
  if ((price == null || !Number.isFinite(price)) && fallback == null) throw new Error("OANDA không trả về giá.");
  return buildReading({
    series: pack.series,
    now,
    price: price ?? fallback ?? 0,
    priceLive,
    source: { id: "oanda", label: "OANDA bid", warning: null },
  });
}

export async function getDashboard(options?: { fresh?: boolean; now?: number }): Promise<DashboardView> {
  const now = options?.now ?? Date.now();
  const fresh = options?.fresh ?? false;
  const token = process.env.OANDA_API_TOKEN?.trim();
  if (token) {
    try {
      return await loadOanda(token, now, fresh);
    } catch (oandaError) {
      try {
        const view = await loadOkx(now, fresh);
        view.source = {
          ...view.source,
          warning: `OANDA không dùng được (${sanitize(oandaError)}). ${OKX_WARNING}`,
        };
        return view;
      } catch (okxError) {
        throw new Error(`OANDA lỗi: ${sanitize(oandaError)}. Nguồn dự phòng OKX cũng lỗi: ${sanitize(okxError)}`);
      }
    }
  }
  try {
    return await loadOkx(now, fresh);
  } catch (error) {
    throw new Error(
      `Không lấy được dữ liệu XAUUSD từ OKX. Đặt OANDA_API_TOKEN nếu bạn có tài khoản OANDA demo. Chi tiết: ${sanitize(error)}`,
    );
  }
}
