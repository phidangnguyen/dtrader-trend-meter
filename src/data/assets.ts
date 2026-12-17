export const ASSET_IDS = ["xau", "ndq100", "btc"] as const;

export type AssetId = (typeof ASSET_IDS)[number];

export type OkxFeed = { kind: "index"; instId: string } | { kind: "spot"; instId: string };

export interface AssetDefinition {
  id: AssetId;
  symbol: string;
  title: string;
  mark: string;
  priceDigits: number;
  feed: OkxFeed;
  tvSymbol: string;
  tvFallback?: string;
  sourceLabel: string;
  sourceWarning: string | null;
  /** When set, an OANDA practice token can score this asset instead of OKX. */
  oandaInstrument?: string;
}

export const XAU_OKX_WARNING =
  "Nguồn tính điểm: chỉ số OKX XAU-USD (miễn phí, không cần API key). Không phải giá OANDA:XAUUSD trên biểu đồ — có thể lệch. Đặt OANDA_API_TOKEN để chấm bằng giá bid OANDA.";

export const ASSETS: AssetDefinition[] = [
  {
    id: "xau",
    symbol: "XAUUSD",
    title: "Xu hướng vàng",
    mark: "XAU",
    priceDigits: 2,
    feed: { kind: "index", instId: "XAU-USD" },
    tvSymbol: "OANDA:XAUUSD",
    sourceLabel: "OKX XAU-USD",
    sourceWarning: XAU_OKX_WARNING,
    oandaInstrument: "XAU_USD",
  },
  {
    id: "ndq100",
    symbol: "NDQ100",
    title: "Nasdaq 100",
    mark: "NDQ",
    priceDigits: 2,
    feed: { kind: "index", instId: "US100-USDT" },
    tvSymbol: "PEPPERSTONE:NAS100",
    tvFallback: "OANDA:NAS100USD",
    sourceLabel: "OKX US100",
    sourceWarning: "Chỉ số OKX US100-USDT. Khác giá futures/CFD trên biểu đồ. Không dùng nến SWAP.",
  },
  {
    id: "btc",
    symbol: "BTCUSDT",
    title: "Bitcoin",
    mark: "BTC",
    priceDigits: 1,
    feed: { kind: "spot", instId: "BTC-USDT" },
    tvSymbol: "BINANCE:BTCUSDT",
    sourceLabel: "OKX BTC-USDT",
    sourceWarning: "Nến spot OKX BTC-USDT. Biểu đồ là BINANCE:BTCUSDT, có thể lệch nhẹ.",
  },
];

export function assetById(id: string | null | undefined): AssetDefinition | undefined {
  return ASSETS.find((asset) => asset.id === id);
}

/** Unknown or empty values stay on gold so the page always has a selection. */
export function parseAssetId(raw: string | null | undefined): AssetId {
  return assetById(raw)?.id ?? "xau";
}

/** An explicit query value must match the config. Empty means the default. */
export function resolveAssetParam(raw: string | null): { ok: true; id: AssetId } | { ok: false } {
  if (raw == null || raw.trim() === "") return { ok: true, id: "xau" };
  const found = assetById(raw.trim());
  if (!found) return { ok: false };
  return { ok: true, id: found.id };
}

export function okxHistoryPath(feed: OkxFeed): string {
  return feed.kind === "index" ? "/api/v5/market/history-index-candles" : "/api/v5/market/history-candles";
}

export function okxTickerPath(feed: OkxFeed): string {
  return feed.kind === "index" ? "/api/v5/market/index-tickers" : "/api/v5/market/ticker";
}

export function okxCandleUrl(origin: string, feed: OkxFeed, bar: string, after?: string): string {
  const url = new URL(okxHistoryPath(feed), origin);
  url.searchParams.set("instId", feed.instId);
  url.searchParams.set("bar", bar);
  url.searchParams.set("limit", "100");
  if (after) url.searchParams.set("after", after);
  return url.toString();
}

export function okxTickerUrl(origin: string, feed: OkxFeed): string {
  const url = new URL(okxTickerPath(feed), origin);
  url.searchParams.set("instId", feed.instId);
  return url.toString();
}
