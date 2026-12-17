"use client";

import { useCallback, useEffect, useState } from "react";
import { Info, RefreshCw } from "lucide-react";
import type { DashboardView } from "@/engine/reading";
import { Rules, TrendFrames, TrendHero, TrendHistory } from "@/components/TrendMeter";
import { TradingViewChart } from "@/components/TradingViewChart";
import { Button } from "@/components/ui/button";
import { badgeVariants } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function SourceBadge({ source }: { source: DashboardView["source"] }) {
  const note =
    source.warning ??
    (source.id === "oanda"
      ? "Điểm dùng giá bid OANDA, cùng nguồn với biểu đồ."
      : "Nguồn tính điểm đang dùng cho đồng hồ.");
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
  const [data, setData] = useState<DashboardView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [narrow, setNarrow] = useState(false);

  const load = useCallback(async (fresh: boolean) => {
    try {
      const response = await fetch(`/api/dashboard${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      const body = (await response.json()) as DashboardView | { ok: false; error: string };
      if (!body.ok) {
        setError(body.error);
        return;
      }
      setData(body);
      setError(null);
    } catch {
      setError("Không kết nối được máy chủ.");
    } finally {
      setLoading(false);
    }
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

  return (
    <main className="min-h-svh">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-xl bg-card text-[11px] font-semibold ring-1 ring-foreground/10">XAU</div>
              <div>
                <p className="text-sm leading-none font-semibold tracking-tight">XAUUSD</p>
                <p className="mt-1 text-xs text-muted-foreground">Xu hướng vàng · M5 / M15 / H1</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" className="sm:hidden" onClick={() => void load(true)}>
              <RefreshCw />
              Làm mới
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {data ? (
              <p className="flex items-center gap-2 text-xl font-semibold tracking-tight tabular-nums">
                {data.priceLive ? <span className="size-1.5 rounded-full bg-emerald-400" title="Giá đang chạy" /> : null}
                {money(data.price)}
              </p>
            ) : null}
            {data ? <p className="text-xs text-muted-foreground tabular-nums">Nến đóng {data.candleClose} ICT</p> : null}
            {data ? <SourceBadge source={data.source} /> : null}
            <Button type="button" variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => void load(true)}>
              <RefreshCw />
              Làm mới
            </Button>
          </div>
        </header>

        {data?.lagNote ? <p className="text-xs text-muted-foreground">{data.lagNote}</p> : null}
        {error && data ? <p className="text-xs text-destructive">{error}</p> : null}

        {data ? (
          <TrendHero data={data} />
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              {error ? (
                <>
                  <p className="text-base font-semibold">Chưa chấm được xu hướng</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{error}</p>
                </>
              ) : loading ? (
                <p className="text-sm text-muted-foreground">Đang tải điểm xu hướng XAUUSD…</p>
              ) : (
                <p className="text-sm text-muted-foreground">Đang chờ dữ liệu.</p>
              )}
            </CardContent>
          </Card>
        )}

        {data ? <TrendFrames data={data} /> : null}
        <TradingViewChart />
        {data ? <TrendHistory data={data} narrow={narrow} /> : null}
        <Rules />
      </div>
    </main>
  );
}
