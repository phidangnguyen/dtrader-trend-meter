"use client";

import { useEffect, useId, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Interval = "5" | "15" | "60";

interface TradingViewApi {
  widget: new (options: Record<string, unknown>) => unknown;
}

declare global {
  interface Window {
    TradingView?: TradingViewApi;
  }
}

const INTERVALS: { id: Interval; label: string }[] = [
  { id: "5", label: "M5" },
  { id: "15", label: "M15" },
  { id: "60", label: "H1" },
];

let tvPromise: Promise<void> | null = null;

function loadTradingView(): Promise<void> {
  if (window.TradingView) return Promise.resolve();
  if (tvPromise) return tvPromise;
  tvPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/tv.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      tvPromise = null;
      reject(new Error("tv"));
    };
    document.head.appendChild(script);
  });
  return tvPromise;
}

export function TradingViewChart({
  symbol,
  fallback,
  note,
}: {
  symbol: string;
  fallback?: string;
  note?: string;
}) {
  const [interval, setInterval] = useState<Interval>("5");
  const [active, setActive] = useState(symbol);
  const [failed, setFailed] = useState(false);
  const reactId = useId().replace(/:/g, "");
  const containerId = `tv_${reactId}_${active}_${interval}`;

  useEffect(() => {
    setActive(symbol);
    setFailed(false);
  }, [symbol]);

  useEffect(() => {
    let cancelled = false;
    const el = document.getElementById(containerId);
    if (el) el.textContent = "Đang mở biểu đồ…";
    loadTradingView()
      .then(() => {
        if (cancelled || !window.TradingView || !document.getElementById(containerId)) return;
        const node = document.getElementById(containerId);
        if (node) node.textContent = "";
        new window.TradingView.widget({
          autosize: true,
          symbol: active,
          interval,
          timezone: "Asia/Ho_Chi_Minh",
          theme: "dark",
          style: "1",
          locale: "vi_VN",
          toolbar_bg: "#121821",
          enable_publishing: false,
          hide_side_toolbar: true,
          hide_volume: true,
          allow_symbol_change: false,
          save_image: false,
          container_id: containerId,
          studies: [
            { id: "MAExp@tv-basicstudies", inputs: { length: 21 } },
            { id: "MAExp@tv-basicstudies", inputs: { length: 34 } },
            { id: "MAExp@tv-basicstudies", inputs: { length: 89 } },
            { id: "MACD@tv-basicstudies", inputs: { fastLength: 12, slowLength: 26, signalLength: 9 } },
          ],
        });
      })
      .catch(() => {
        if (cancelled) return;
        if (fallback && active !== fallback) {
          setActive(fallback);
          return;
        }
        setFailed(true);
      });
    return () => {
      cancelled = true;
      const node = document.getElementById(containerId);
      if (node) node.textContent = "";
    };
  }, [active, containerId, fallback, interval]);

  return (
    <Card>
      <CardHeader className="items-center">
        <CardTitle>Biểu đồ {active}</CardTitle>
        <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Khung thời gian biểu đồ">
          {INTERVALS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={interval === item.id}
              onClick={() => setInterval(item.id)}
              className={cn(
                "h-8 min-w-12 rounded-md px-2.5 text-xs font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                interval === item.id ? "bg-background text-foreground shadow-sm ring-1 ring-foreground/10" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-lg bg-[#0b0f14] ring-1 ring-foreground/10">
          {failed ? (
            <div className="grid h-[460px] place-items-center px-4 text-center text-sm text-muted-foreground lg:h-[520px]">
              Không tải được biểu đồ TradingView.
            </div>
          ) : (
            <div id={containerId} className="grid h-[460px] w-full place-items-center text-sm text-muted-foreground lg:h-[520px]" />
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          <a
            className="underline underline-offset-3 hover:text-foreground"
            href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(active)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {active} trên TradingView
          </a>
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {note ??
            "EMA 21, EMA 34, EMA 89 và MACD 12, 26, 9. Giờ ICT. Mặc định M5, bấm M15 hoặc H1 để đổi khung."}
        </p>
      </CardContent>
    </Card>
  );
}
