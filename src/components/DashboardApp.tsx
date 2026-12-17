"use client";

import { useCallback, useEffect, useState } from "react";
import type { DashboardView } from "@/engine/reading";
import { Rules, TrendBottom, TrendTop } from "@/components/TrendMeter";
import { TradingViewChart } from "@/components/TradingViewChart";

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
    <main className="page">
      <div className="wrap">
        <header className="header">
          <div className="brand">
            <span style={{ color: "var(--gold)" }}>◆</span> XU HƯỚNG VÀNG{" "}
            <span style={{ color: "var(--muted)", fontWeight: 400 }}>· XAUUSD · M5 / M15 / H1</span>
          </div>
          <div className="header-side">
            <span className="app-name">dtrader-trend-meter</span>
            {data ? <span className={data.source.id === "oanda" ? "chip oanda" : "chip"}>{data.source.label}</span> : null}
            <button type="button" className="text-btn" onClick={() => void load(true)}>
              Làm mới
            </button>
          </div>
        </header>

        {data?.source.warning ? <p className="banner">{data.source.warning}</p> : null}
        {data?.lagNote ? <p className="lag">{data.lagNote}</p> : null}
        {error && data ? <p className="banner">{error}</p> : null}

        {data ? (
          <TrendTop data={data} />
        ) : (
          <div className="loading">
            {error ? (
              <>
                <div className="error-title">Chưa chấm được xu hướng</div>
                <div>{error}</div>
              </>
            ) : loading ? (
              "Đang tải điểm xu hướng XAUUSD…"
            ) : (
              "Đang chờ dữ liệu."
            )}
          </div>
        )}

        <TradingViewChart />
        {data ? <TrendBottom data={data} narrow={narrow} /> : null}
        <Rules />
      </div>
    </main>
  );
}
