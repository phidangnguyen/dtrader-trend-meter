"use client";

import { useCallback, useEffect, useState } from "react";
import { Info, RefreshCw } from "lucide-react";
import { assetById, parseAssetId, type AssetId } from "@/data/assets";
import type { WatchlistPayload, WatchlistRow } from "@/data/watchlist";
import type { DashboardView } from "@/engine/reading";
import { Rules, ScoreTable, TrendFrames, TrendHero, TrendHistory } from "@/components/TrendMeter";
import { TradingViewChart } from "@/components/TradingViewChart";
import { WatchlistTable } from "@/components/WatchlistTable";
import { Button } from "@/components/ui/button";
import { badgeVariants } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function money(n: number, digits: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function SourceBadge({ source }: { source: DashboardView["source"] }) {
  const note = source.warning ?? (source.id === "oanda" ? "Điểm dùng giá bid OANDA, cùng nguồn với biểu đồ." : "Nguồn tính điểm đang dùng cho đồng hồ.");
  return (
    <Popover>
      <PopoverTrigger
        className={cn(badgeVariants({ variant: "outline" }), "h-6 cursor-pointer px-2 text-muted-foreground hover:bg-muted")}
        aria-label={`Nguồn dữ liệu ${source.label}`}
      >
        {source.label}
        <Info data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] text-xs leading-relaxed text-muted-foreground">
        {note}
      </PopoverContent>
    </Popover>
  );
}

export function DashboardApp() {
  const [rows, setRows] = useState<WatchlistRow[] | null>(null);
  const [asset, setAsset] = useState<AssetId>("xau");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [narrow, setNarrow] = useState(false);

  const load = useCallback(async (fresh: boolean) => {
    try {
      const response = await fetch(`/api/watchlist${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      const body = (await response.json()) as WatchlistPayload | { ok: false; error: string };
      if (!body.ok) {
        setError(body.error);
        return;
      }
      setRows(body.rows);
      setError(null);
    } catch {
      setError("Không kết nối được máy chủ.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const read = () => setAsset(parseAssetId(new URLSearchParams(window.location.search).get("asset")));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  useEffect(() => {
    let stop = false;
    const run = (fresh: boolean) => {
      if (!stop) void load(fresh);
    };
    run(true);
    const poll = window.setInterval(() => run(false), 10_000);
    let timer = 0;
    const arm = () => {
      const now = Date.now();
      const step = 5 * 60_000;
      const next = Math.floor(now / step) * step + step + 3_000;
      timer = window.setTimeout(() => {
        run(true);
        arm();
      }, Math.max(1_000, next - now));
    };
    arm();
    const onVisible = () => {
      if (document.visibilityState === "visible") run(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      window.clearInterval(poll);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  function choose(id: AssetId) {
    setAsset(id);
    const url = new URL(window.location.href);
    url.searchParams.set("asset", id);
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  const selected = assetById(asset) ?? assetById("xau")!;
  const row = rows?.find((item) => (item.ok ? item.view.asset : item.asset) === selected.id) ?? null;
  const detail = row?.ok ? row.view : null;
  const rowError = row && !row.ok ? row.error : null;

  return (
    <main className="min-h-svh">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-xl bg-card text-[11px] font-semibold ring-1 ring-foreground/10">{selected.mark}</div>
              <div>
                <p className="text-sm leading-none font-semibold tracking-tight">{selected.symbol}</p>
                <p className="mt-1 text-xs text-muted-foreground">{selected.title} · M5 / M15 / H1</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" className="sm:hidden" onClick={() => void load(true)}>
              <RefreshCw />
              Làm mới
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {detail ? (
              <p className="flex items-center gap-2 text-xl font-semibold tracking-tight tabular-nums">
                {detail.priceLive ? <span className="size-1.5 rounded-full bg-emerald-400" title="Giá đang chạy" /> : null}
                {money(detail.price, selected.priceDigits)}
              </p>
            ) : null}
            {detail ? <p className="text-xs text-muted-foreground tabular-nums">Nến đóng {detail.candleClose} ICT</p> : null}
            {detail ? <SourceBadge source={detail.source} /> : null}
            <Button type="button" variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => void load(true)}>
              <RefreshCw />
              Làm mới
            </Button>
          </div>
        </header>

        {detail?.lagNote ? <p className="text-xs text-muted-foreground">{detail.lagNote}</p> : null}
        {error && rows ? <p className="text-xs text-destructive">{error}</p> : null}

        {rows ? (
          <WatchlistTable rows={rows} selected={selected.id} onSelect={choose} />
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              {error ? (
                <>
                  <p className="text-base font-semibold">Chưa chấm được xu hướng</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{error}</p>
                </>
              ) : loading ? (
                <p className="text-sm text-muted-foreground">Đang tải watchlist…</p>
              ) : (
                <p className="text-sm text-muted-foreground">Đang chờ dữ liệu.</p>
              )}
            </CardContent>
          </Card>
        )}

        {rowError ? (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-base font-semibold">Chưa chấm được {selected.symbol}</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{rowError}</p>
            </CardContent>
          </Card>
        ) : null}

        {detail ? <TrendHero data={detail} /> : null}
        {detail ? <TrendFrames data={detail} /> : null}
        {detail ? <ScoreTable data={detail} /> : null}
        <TradingViewChart
          symbol={selected.tvSymbol}
          fallback={selected.tvFallback}
          note={`EMA 21, EMA 34, EMA 89 và MACD 12, 26, 9. Giờ ICT. Mặc định M5, bấm M15 hoặc H1 để đổi khung. ${selected.sourceWarning ?? "Biểu đồ và điểm dùng cùng kiểu nến đã đóng."}`}
        />
        {detail ? <TrendHistory data={detail} narrow={narrow} /> : null}
        <Rules />
      </div>
    </main>
  );
}
