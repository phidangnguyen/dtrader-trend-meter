import { TF_MS, type Candle, type Timeframe } from "@/engine/candles";
import { buildReading, type DashboardView } from "@/engine/reading";
import { parseOandaCandles, parseOandaTime, parseOkxRows, okxScoreRow, type OandaBidCandle } from "@/data/parse";
import { change24hPercent, changeFromHourly } from "@/data/quote";
import {
  ASSETS,
  assetById,
  okxCandleUrl,
  okxTickerUrl,
  type AssetDefinition,
  type AssetId,
} from "@/data/assets";
import { settleRows, type WatchlistPayload } from "@/data/watchlist";

const OKX_ORIGIN = "https://www.okx.com";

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

const packCache = new Map<string, CacheEntry>();
const packInflight = new Map<string, Promise<SeriesPack>>();

const MAX_HTTP = 4;
let httpActive = 0;
const httpQueue: Array<() => void> = [];

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitize(error: unknown): string {
  const message = error instanceof Error ? error.message : "lỗi không rõ";
  return message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 180);
}

async function withHttpSlot<T>(run: () => Promise<T>): Promise<T> {
  if (httpActive >= MAX_HTTP) {
    await new Promise<void>((resolve) => httpQueue.push(resolve));
  }
  httpActive += 1;
  try {
    return await run();
  } finally {
    httpActive -= 1;
    const next = httpQueue.shift();
    if (next) next();
  }
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  return withHttpSlot(async () => {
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
  });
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

function cacheHit(key: string, now: number, fresh: boolean): SeriesPack | null {
  const entry = packCache.get(key) ?? null;
  if (fresh || !entry) return null;
  const usable = entry.current ? sameWindow(entry.at, now) : now - entry.at < 5_000;
  return usable ? entry.pack : null;
}

async function fetchOkxBars(asset: AssetDefinition, bar: string, pages: number): Promise<string[][]> {
  const seen = new Set<string>();
  const out: string[][] = [];
  let after: string | undefined;
  for (let page = 0; page < pages; page++) {
    const url = okxCandleUrl(OKX_ORIGIN, asset.feed, bar, after);
    const json = (await getJson(url)) as { code?: string; msg?: string; data?: string[][] };
    if (json.code !== "0") throw new Error(`OKX ${json.code ?? ""} ${json.msg ?? ""}`.trim());
    const rows = json.data ?? [];
    if (rows.length === 0) break;
    let added = 0;
    for (const raw of rows) {
      const row = okxScoreRow(raw, asset.feed.kind);
      const id = row?.[0];
      if (!row || !id || seen.has(id)) continue;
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

async function fetchOkxPack(asset: AssetDefinition, now: number): Promise<SeriesPack> {
  const entries = await Promise.all(
    (Object.keys(PAGE_PLAN) as Timeframe[]).map(async (tf) => {
      const plan = PAGE_PLAN[tf];
      const rows = await fetchOkxBars(asset, plan.bar, plan.pages);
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

async function fetchOkxQuote(asset: AssetDefinition): Promise<{ price: number | null; open24h: number | null }> {
  const json = (await getJson(okxTickerUrl(OKX_ORIGIN, asset.feed))) as {
    code?: string;
    data?: { idxPx?: string; last?: string; open24h?: string }[];
  };
  if (json.code !== "0") return { price: null, open24h: null };
  const row = json.data?.[0];
  const price = Number(asset.feed.kind === "index" ? row?.idxPx : row?.last);
  const open24h = Number(row?.open24h);
  return {
    price: Number.isFinite(price) ? price : null,
    open24h: Number.isFinite(open24h) ? open24h : null,
  };
}

function oandaOrigin(): string {
  const raw = process.env.OANDA_API_URL?.trim() || "https://api-fxpractice.oanda.com";
  const url = new URL(raw);
  if (url.protocol !== "https:" || !url.hostname.endsWith("oanda.com")) {
    throw new Error("OANDA_API_URL phải là https và thuộc oanda.com.");
  }
  return url.origin;
}

async function fetchOandaCandles(token: string, instrument: string, granularity: string, count: number): Promise<OandaBidCandle[]> {
  const url = new URL(`/v3/instruments/${instrument}/candles`, oandaOrigin());
  url.searchParams.set("granularity", granularity);
  url.searchParams.set("price", "B");
  url.searchParams.set("count", String(count));
  const json = (await getJson(url.toString(), { Authorization: `Bearer ${token}` })) as { candles?: OandaBidCandle[] };
  return json.candles ?? [];
}

async function fetchOandaPack(asset: AssetDefinition, token: string, now: number): Promise<SeriesPack> {
  const instrument = asset.oandaInstrument;
  if (!instrument) throw new Error(`${asset.symbol} không có nguồn OANDA.`);
  const specs: { tf: Timeframe; granularity: string }[] = [
    { tf: "M5", granularity: "M5" },
    { tf: "M15", granularity: "M15" },
    { tf: "H1", granularity: "H1" },
  ];
  const entries = await Promise.all(
    specs.map(async (spec) => {
      const candles = await fetchOandaCandles(token, instrument, spec.granularity, OANDA_COUNT[spec.tf]);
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

async function fetchOandaLive(token: string, instrument: string): Promise<number | null> {
  const candles = await fetchOandaCandles(token, instrument, "S5", 2);
  const newest = [...candles].sort((a, b) => parseOandaTime(a.time) - parseOandaTime(b.time)).at(-1);
  const close = newest?.bid ? Number(newest.bid.c) : NaN;
  return Number.isFinite(close) ? close : null;
}

async function loadPack(key: string, now: number, fresh: boolean, load: () => Promise<SeriesPack>): Promise<SeriesPack> {
  const cached = cacheHit(key, now, fresh);
  if (cached) return cached;
  const pending = !fresh ? packInflight.get(key) : undefined;
  if (pending) return pending;
  const promise = load()
    .then((pack) => {
      packCache.set(key, { at: Date.now(), pack, current: seriesIsCurrent(pack.series.M5, Date.now()) });
      return pack;
    })
    .finally(() => {
      if (packInflight.get(key) === promise) packInflight.delete(key);
    });
  packInflight.set(key, promise);
  return promise;
}

function readView(asset: AssetDefinition, pack: SeriesPack, now: number, price: number, priceLive: boolean, open24h: number | null, source: DashboardView["source"]): DashboardView {
  const change = change24hPercent(price, open24h) ?? changeFromHourly(pack.series.H1, price, now);
  return buildReading({
    series: pack.series,
    now,
    price,
    priceLive,
    change24h: change,
    asset: asset.id,
    symbol: asset.symbol,
    source,
  });
}

async function loadOkx(asset: AssetDefinition, now: number, fresh: boolean): Promise<DashboardView> {
  const pack = await loadPack(`${asset.id}:okx`, now, fresh, () => fetchOkxPack(asset, now));
  const quote = await fetchOkxQuote(asset).catch(() => ({ price: null, open24h: null }));
  const price = quote.price ?? pack.formingClose ?? pack.series.M5.at(-1)?.close;
  if (price == null || !Number.isFinite(price)) throw new Error(`OKX không trả về giá ${asset.symbol}.`);
  return readView(asset, pack, now, price, quote.price != null || pack.formingClose != null, quote.open24h, {
    id: "okx",
    label: asset.sourceLabel,
    warning: asset.sourceWarning,
  });
}

async function loadOanda(asset: AssetDefinition, token: string, now: number, fresh: boolean): Promise<DashboardView> {
  const instrument = asset.oandaInstrument;
  if (!instrument) throw new Error(`${asset.symbol} không có nguồn OANDA.`);
  const pack = await loadPack(`${asset.id}:oanda`, now, fresh, () => fetchOandaPack(asset, token, now));
  let price = pack.formingClose;
  let priceLive = price != null;
  try {
    const live = await fetchOandaLive(token, instrument);
    if (live != null) {
      price = live;
      priceLive = true;
    }
  } catch {
    priceLive = price != null;
  }
  const fallback = pack.series.M5.at(-1)?.close;
  if ((price == null || !Number.isFinite(price)) && fallback == null) throw new Error("OANDA không trả về giá.");
  return readView(asset, pack, now, price ?? fallback ?? 0, priceLive, null, {
    id: "oanda",
    label: "OANDA bid",
    warning: null,
  });
}

function requireAsset(id: AssetId): AssetDefinition {
  const asset = assetById(id);
  if (!asset) throw new Error(`Không có tài sản ${id}.`);
  return asset;
}

export async function getAssetDashboard(id: AssetId, options?: { fresh?: boolean; now?: number }): Promise<DashboardView> {
  const asset = requireAsset(id);
  const now = options?.now ?? Date.now();
  const fresh = options?.fresh ?? false;
  const token = asset.oandaInstrument ? process.env.OANDA_API_TOKEN?.trim() : "";
  if (token) {
    try {
      return await loadOanda(asset, token, now, fresh);
    } catch (oandaError) {
      try {
        const view = await loadOkx(asset, now, fresh);
        view.source = {
          ...view.source,
          warning: `OANDA không dùng được (${sanitize(oandaError)}). ${asset.sourceWarning ?? ""}`.trim(),
        };
        return view;
      } catch (okxError) {
        throw new Error(`OANDA lỗi: ${sanitize(oandaError)}. Nguồn dự phòng OKX cũng lỗi: ${sanitize(okxError)}`);
      }
    }
  }
  try {
    return await loadOkx(asset, now, fresh);
  } catch (error) {
    if (asset.id === "xau") {
      throw new Error(
        `Không lấy được dữ liệu XAUUSD từ OKX. Đặt OANDA_API_TOKEN nếu bạn có tài khoản OANDA demo. Chi tiết: ${sanitize(error)}`,
      );
    }
    throw new Error(`Không lấy được ${asset.symbol} từ OKX ${asset.feed.instId}. Chi tiết: ${sanitize(error)}`);
  }
}

export async function getDashboard(options?: { fresh?: boolean; now?: number; asset?: AssetId }): Promise<DashboardView> {
  return getAssetDashboard(options?.asset ?? "xau", options);
}

export async function getWatchlist(options?: { fresh?: boolean; now?: number }): Promise<WatchlistPayload> {
  const rows = await settleRows(ASSETS, (asset) => getAssetDashboard(asset.id, options));
  return { ok: true, rows };
}
