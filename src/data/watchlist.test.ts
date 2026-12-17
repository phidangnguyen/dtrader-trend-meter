import { describe, expect, it } from "vitest";
import { ASSETS } from "./assets";
import { settleRows } from "./watchlist";
import type { DashboardView } from "@/engine/reading";

function view(symbol: string): DashboardView {
  return { ok: true, symbol, asset: symbol === "BTCUSDT" ? "btc" : "xau" } as DashboardView;
}

describe("watchlist partial failure", () => {
  it("keeps successful assets when one feed throws", async () => {
    const rows = await settleRows(ASSETS, async (asset) => {
      if (asset.id === "ndq100") throw new Error("OKX 500");
      return view(asset.symbol);
    });
    expect(rows.map((row) => (row.ok ? row.view.symbol : row.asset))).toEqual(["XAUUSD", "ndq100", "BTCUSDT"]);
    expect(rows[0]).toMatchObject({ ok: true, view: { symbol: "XAUUSD" } });
    expect(rows[1]).toMatchObject({ ok: false, asset: "ndq100", symbol: "NDQ100", error: "OKX 500" });
    expect(rows[2]).toMatchObject({ ok: true, view: { symbol: "BTCUSDT" } });
  });

  it("still returns a row when every feed fails", async () => {
    const rows = await settleRows(ASSETS.slice(0, 1), async () => {
      throw new Error("mất mạng");
    });
    expect(rows).toEqual([
      expect.objectContaining({ ok: false, asset: "xau", symbol: "XAUUSD", error: "mất mạng" }),
    ]);
  });
});
