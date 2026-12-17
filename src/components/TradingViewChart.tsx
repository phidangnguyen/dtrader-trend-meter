"use client";

import { useEffect, useId, useState } from "react";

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

export function TradingViewChart() {
  const [interval, setInterval] = useState<Interval>("5");
  const [failed, setFailed] = useState(false);
  const reactId = useId().replace(/:/g, "");
  const containerId = `tv_${reactId}_${interval}`;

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
          symbol: "OANDA:XAUUSD",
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
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      const node = document.getElementById(containerId);
      if (node) node.textContent = "";
    };
  }, [containerId, interval]);

  return (
    <section className="chart-section">
      <div className="chart-head">
        <h2>Biểu đồ OANDA:XAUUSD</h2>
        <div className="segs" role="group" aria-label="Khung thời gian biểu đồ">
          {INTERVALS.map((item) => (
            <button key={item.id} type="button" className="seg" aria-pressed={interval === item.id} onClick={() => setInterval(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="tv-wrap">
        {failed ? (
          <div className="tv-canvas" style={{ display: "grid", placeItems: "center", padding: 16, textAlign: "center", color: "var(--muted)" }}>
            Không tải được biểu đồ TradingView.
          </div>
        ) : (
          <div id={containerId} className="tv-canvas" />
        )}
      </div>
      <p className="tv-copy">
        <a href="https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD" target="_blank" rel="noopener noreferrer">
          OANDA:XAUUSD trên TradingView
        </a>
      </p>
      <p className="chart-note">
        EMA 21, EMA 34, EMA 89 và MACD 12, 26, 9. Giờ ICT. Mặc định M5, bấm M15 hoặc H1 để đổi khung. Biểu đồ là giá OANDA; điểm phía trên dùng nguồn đã ghi ở đầu trang.
      </p>
    </section>
  );
}
