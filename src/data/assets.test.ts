import { describe, expect, it } from "vitest";
import { ASSETS, assetById, okxCandleUrl, okxHistoryPath, okxTickerPath, parseAssetId, resolveAssetParam } from "./assets";

describe("asset config", () => {
  it("lists gold, nasdaq and bitcoin as the only entries", () => {
    expect(ASSETS.map((asset) => asset.id)).toEqual(["xau", "ndq100", "btc"]);
    expect(ASSETS.map((asset) => asset.symbol)).toEqual(["XAUUSD", "NDQ100", "BTCUSDT"]);
  });

  it("maps each asset to its OKX feed and TradingView symbol", () => {
    const xau = assetById("xau");
    const ndq = assetById("ndq100");
    const btc = assetById("btc");
    expect(xau?.feed).toEqual({ kind: "index", instId: "XAU-USD" });
    expect(xau?.tvSymbol).toBe("OANDA:XAUUSD");
    expect(xau?.oandaInstrument).toBe("XAU_USD");
    expect(ndq?.feed).toEqual({ kind: "index", instId: "US100-USDT" });
    expect(ndq?.tvSymbol).toBe("PEPPERSTONE:NAS100");
    expect(ndq?.tvFallback).toBe("OANDA:NAS100USD");
    expect(btc?.feed).toEqual({ kind: "spot", instId: "BTC-USDT" });
    expect(btc?.tvSymbol).toBe("BINANCE:BTCUSDT");
    expect(btc?.oandaInstrument).toBeUndefined();
  });

  it("requests index history for US100 and spot history for BTC, never swap candles", () => {
    const ndq = assetById("ndq100")!;
    const btc = assetById("btc")!;
    const xau = assetById("xau")!;
    expect(okxHistoryPath(ndq.feed)).toBe("/api/v5/market/history-index-candles");
    expect(okxHistoryPath(xau.feed)).toBe("/api/v5/market/history-index-candles");
    expect(okxHistoryPath(btc.feed)).toBe("/api/v5/market/history-candles");
    expect(okxTickerPath(ndq.feed)).toBe("/api/v5/market/index-tickers");
    expect(okxTickerPath(btc.feed)).toBe("/api/v5/market/ticker");
    const ndqUrl = okxCandleUrl("https://www.okx.com", ndq.feed, "5m");
    const btcUrl = okxCandleUrl("https://www.okx.com", btc.feed, "1H", "100");
    expect(ndqUrl).toContain("instId=US100-USDT");
    expect(ndqUrl).toContain("bar=5m");
    expect(ndqUrl).not.toContain("SWAP");
    expect(btcUrl).toContain("/api/v5/market/history-candles");
    expect(btcUrl).toContain("instId=BTC-USDT");
    expect(btcUrl).toContain("after=100");
    expect(btcUrl).not.toContain("SWAP");
  });

  it("defaults an empty selection to gold and rejects an unknown explicit id", () => {
    expect(parseAssetId(null)).toBe("xau");
    expect(parseAssetId("")).toBe("xau");
    expect(parseAssetId("btc")).toBe("btc");
    expect(parseAssetId("eth")).toBe("xau");
    expect(resolveAssetParam(null)).toEqual({ ok: true, id: "xau" });
    expect(resolveAssetParam("  ndq100  ")).toEqual({ ok: true, id: "ndq100" });
    expect(resolveAssetParam("eth")).toEqual({ ok: false });
  });
});
