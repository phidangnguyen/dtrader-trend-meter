"use client";

import { useState } from "react";
import type { DashboardView, FrameView, HistoryPoint } from "@/engine/reading";
import { COLORS, colorOf, formatAbsPoints, formatPoints, formatWeight, sign, verdictOf } from "@/engine/format";

function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

const ZONES: { from: number; to: number; color: string; label: string }[] = [
  { from: -100, to: -60, color: COLORS.redStrong, label: "Strong Bearish" },
  { from: -60, to: -30, color: COLORS.red, label: "Bearish" },
  { from: -30, to: 30, color: COLORS.gray, label: "Sideway" },
  { from: 30, to: 60, color: COLORS.green, label: "Bullish" },
  { from: 60, to: 100, color: COLORS.greenStrong, label: "Strong Bullish" },
];

function Gauge({ pct, color }: { pct: number; color: string }) {
  const pos = (value: number) => ((clamp(value, -100, 100) + 100) / 200) * 100;
  const ticks = [-100, -60, -30, 0, 30, 60, 100];
  return (
    <div className="gauge" role="img" aria-label={`Đồng hồ xu hướng ${sign(pct)}%`}>
      <div className="gauge-ticks num">
        {ticks.map((tick) => (
          <span
            key={tick}
            style={{
              left: `${pos(tick)}%`,
              transform: tick === -100 ? "translateX(0)" : tick === 100 ? "translateX(-100%)" : "translateX(-50%)",
            }}
          >
            {sign(tick)}
          </span>
        ))}
      </div>
      <div className="gauge-track">
        <div className="gauge-bar">
          {ZONES.map((zone) => (
            <div key={zone.label} className="gauge-zone" style={{ flex: zone.to - zone.from, background: zone.color }} />
          ))}
        </div>
        <div className="gauge-needle" style={{ left: `${pos(pct)}%` }}>
          <div className="needle-head" />
          <div className="needle-body" style={{ boxShadow: `0 0 0 1px ${color}` }} />
        </div>
      </div>
      <div className="gauge-labels">
        {ZONES.map((zone) => (
          <span key={zone.label} style={{ flex: zone.to - zone.from }}>
            {zone.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Sparkline({ points, narrow }: { points: HistoryPoint[]; narrow: boolean }) {
  if (points.length === 0) return null;
  const W = narrow ? 520 : 1000;
  const H = narrow ? 230 : 200;
  const padL = narrow ? 52 : 44;
  const padR = narrow ? 28 : 18;
  const padT = 22;
  const padB = narrow ? 42 : 34;
  const n = points.length;
  const x = (i: number) => padL + (n === 1 ? (W - padL - padR) / 2 : (i / (n - 1)) * (W - padL - padR));
  const y = (p: number) => padT + ((100 - clamp(p, -100, 100)) / 200) * (H - padT - padB);
  const d = points.map((point, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(point.percent).toFixed(1)}`).join(" ");
  const last = points[n - 1];
  const lastColor = verdictOf(last.percent).color;
  const labelEvery = Math.max(1, Math.ceil(n / (narrow ? 4 : 8)));
  const labelGap = narrow ? 120 : 80;
  const bands = [
    { from: 60, to: 100, color: COLORS.greenStrong },
    { from: 30, to: 60, color: COLORS.green },
    { from: -30, to: 30, color: COLORS.gray },
    { from: -60, to: -30, color: COLORS.red },
    { from: -100, to: -60, color: COLORS.redStrong },
  ];
  const axisFont = narrow ? 18 : 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Lịch sử phần trăm xu hướng">
      {bands.map((band) => (
        <rect key={band.from} x={padL} y={y(band.to)} width={W - padL - padR} height={y(band.from) - y(band.to)} fill={band.color} opacity={0.07} />
      ))}
      {[60, 30, 0, -30, -60].map((tick) => (
        <g key={tick}>
          <line
            x1={padL}
            x2={W - padR}
            y1={y(tick)}
            y2={y(tick)}
            stroke={tick === 0 ? COLORS.faint : COLORS.border}
            strokeWidth={tick === 0 ? 1.5 : 1}
            strokeDasharray={tick === 0 ? undefined : "4 6"}
          />
          <text x={padL - 8} y={y(tick) + 5} textAnchor="end" fontSize={axisFont} fill={COLORS.faint}>
            {sign(tick)}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke={COLORS.text} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
      {points.map((point, i) => (
        <circle key={i} cx={x(i)} cy={y(point.percent)} r={i === n - 1 ? 7 : 4} fill={verdictOf(point.percent).color} stroke={COLORS.panel} strokeWidth={2} />
      ))}
      {points.map((point, i) => {
        const last = i === n - 1;
        const farEnoughFromEnd = x(n - 1) - x(i) >= labelGap;
        if (!(last || (i % labelEvery === 0 && farEnoughFromEnd))) return null;
        return (
          <text key={`t${i}`} x={x(i)} y={H - 12} textAnchor={last ? "end" : i === 0 ? "start" : "middle"} fontSize={axisFont} fill={COLORS.faint}>
            {point.time}
          </text>
        );
      })}
      <text x={clamp(x(n - 1), padL + 28, W - padR - 8)} y={y(last.percent) - 14} textAnchor={n > 1 ? "end" : "middle"} fontSize={narrow ? 22 : 17} fontWeight={600} fill={lastColor}>
        {sign(last.percent)}%
      </text>
    </svg>
  );
}

function FrameCard({ frame }: { frame: FrameView }) {
  const col = colorOf(frame.weighted);
  const frac = clamp(frame.weighted / frame.maxWeighted, -1, 1);
  const width = Math.abs(frac) * 50;
  return (
    <article className="card" style={{ borderTop: `3px solid ${col}` }}>
      <div className="card-top">
        <span className="card-tf">{frame.tf}</span>
        <span className="card-score num" style={{ color: col }}>
          {formatPoints(frame.weighted)}
        </span>
      </div>
      <div className="card-formula num">
        Gốc {formatPoints(frame.base)} × {formatWeight(frame.weight)} = {formatPoints(frame.weighted)} (tối đa ±{formatAbsPoints(frame.maxWeighted)})
      </div>
      <div className="card-candle num">
        Nến đóng {frame.candleClose} · đóng cửa {money(frame.close)}
      </div>
      <div className="bar" aria-hidden="true">
        <i />
        <b style={{ background: col, width: `${width}%`, left: frac >= 0 ? "50%" : `${50 - width}%` }} />
      </div>
      <div className="crit">
        {frame.criteria.map((row) => (
          <div key={row.id} style={{ display: "contents" }}>
            <span className="label">{row.label}</span>
            <span className="reason" title={row.reason}>
              {row.reason}
            </span>
            <span className="pts num" style={{ color: colorOf(row.score) }}>
              {formatPoints(row.score)}
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

export function Rules() {
  const [open, setOpen] = useState(false);
  return (
    <section className="panel rules">
      <button type="button" className="rules-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span>Quy tắc chấm điểm</span>
        <span style={{ color: "var(--muted)", fontWeight: 500 }}>{open ? "▲ Thu gọn" : "▼ Xem chi tiết"}</span>
      </button>
      {open ? (
        <div className="rules-body">
          <p>
            Chỉ xét 1 cây nến đã đóng gần nhất của từng khung (check lúc 17:03 thì lấy nến 17:00). EMA 21/34/89, MACD 12, 26, 9. Riêng MACD &quot;vừa cắt&quot; so thêm với nến liền trước. Bullish cộng điểm, Bearish trừ điểm cùng độ lớn.
          </p>
          <table>
            <thead>
              <tr>
                <th>Tiêu chí</th>
                <th>Bullish (+)</th>
                <th>Bearish (−)</th>
                <th style={{ textAlign: "right" }}>Điểm</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td rowSpan={4}>Giá/EMA</td>
                <td>Nến nằm trọn trên cả 3 EMA, cả giá thấp nhất cũng nằm trên</td>
                <td>Nến nằm trọn dưới cả 3 EMA, cả giá cao nhất cũng nằm dưới</td>
                <td className="pts">±30</td>
              </tr>
              <tr>
                <td>Nến cắt lên, chạm EMA nhưng đóng cửa trên cả 3</td>
                <td>Nến cắt xuống, chạm EMA nhưng đóng cửa dưới cả 3</td>
                <td className="pts">±20</td>
              </tr>
              <tr>
                <td>Đóng cửa trên 2/3 EMA</td>
                <td>Đóng cửa dưới 2/3 EMA</td>
                <td className="pts">±10</td>
              </tr>
              <tr>
                <td colSpan={2}>Lẫn trong các EMA, không thỏa các mức trên</td>
                <td className="pts">0</td>
              </tr>
              <tr>
                <td>21/34 · 34/89 · 21/89</td>
                <td>EMA nhỏ nằm trên EMA lớn (mỗi cặp)</td>
                <td>EMA nhỏ nằm dưới EMA lớn (mỗi cặp); 0 chỉ khi bằng nhau</td>
                <td className="pts">±10 mỗi cặp</td>
              </tr>
              <tr>
                <td rowSpan={3}>MACD/Signal</td>
                <td>MACD trên Signal, nến trước cũng đã nằm trên</td>
                <td>MACD dưới Signal, nến trước cũng đã nằm dưới</td>
                <td className="pts">±30</td>
              </tr>
              <tr>
                <td>Vừa cắt lên đúng ở nến này</td>
                <td>Vừa cắt xuống đúng ở nến này</td>
                <td className="pts">±20</td>
              </tr>
              <tr>
                <td colSpan={2}>MACD bằng Signal</td>
                <td className="pts">0</td>
              </tr>
              <tr>
                <td>Zero</td>
                <td>Cả MACD và Signal đều nằm trên 0</td>
                <td>Cả MACD và Signal đều nằm dưới 0; còn lại 0</td>
                <td className="pts">±10</td>
              </tr>
            </tbody>
          </table>
          <p style={{ marginTop: 12 }}>
            Điểm gốc mỗi khung ±100. Trọng số ưu tiên sóng nhỏ: M5 ×1,5 (±150) · M15 ×1,2 (±120) · H1 ×0,8 (±80). Tổng ±350. Phần trăm = tổng ÷ 350 × 100.
          </p>
          <p style={{ margin: 0 }}>
            Kết luận: ≥ +60% <span style={{ color: COLORS.greenStrong }}>Strong Bullish 🟢🟢</span> · +30…+59% <span style={{ color: COLORS.green }}>Bullish 🟢</span> · −29…+29% <span style={{ color: COLORS.gray }}>Sideway ⚪</span> · −30…−59% <span style={{ color: COLORS.red }}>Bearish 🔴</span> · ≤ −60% <span style={{ color: COLORS.redStrong }}>Strong Bearish 🔴🔴</span>
          </p>
        </div>
      ) : null}
    </section>
  );
}

export function TrendTop({ data }: { data: DashboardView }) {
  const verdict = verdictOf(data.percent);
  const totalSign = Math.sign(data.total);
  const agree = data.frames.filter((frame) => Math.sign(frame.weighted) === totalSign && frame.weighted !== 0).map((frame) => frame.tf);
  const against = data.frames.filter((frame) => Math.sign(frame.weighted) === -totalSign && frame.weighted !== 0).map((frame) => frame.tf);
  const prevVerdict = data.previous ? verdictOf(data.previous.percent) : null;
  const diff = data.previous ? data.percent - Math.round(data.previous.percent) : null;
  const changed = prevVerdict ? verdict.label !== prevVerdict.label : false;

  return (
    <>
      <div className="verdict" aria-live="polite">
        <div className="verdict-label" style={{ color: verdict.color, textShadow: `0 0 28px ${verdict.color}55` }}>
          {verdict.icon} {verdict.label}
        </div>
        <div className="verdict-pct num" style={{ color: verdict.color }}>
          {sign(data.percent)}%
        </div>
        <div className="verdict-sum num">
          {data.frames.map((frame) => `${frame.tf} ${formatPoints(frame.weighted)}`).join("  ·  ")}
          {"  =  "}
          {formatPoints(data.total)}/{data.maxTotal}
        </div>
      </div>
      <Gauge pct={data.percent} color={verdict.color} />
      <div className="meta num">
        <span>
          Giá{" "}
          <b>
            {data.priceLive ? <i className="live-dot" title="Giá đang chạy" /> : null}
            {money(data.price)}
          </b>
        </span>
        <span>
          Nến đóng <b>{data.candleClose} ICT</b> · {data.date} · check {data.checkedAt}
        </span>
        {data.previous && prevVerdict && diff != null ? (
          <span>
            Lần trước ({data.previous.candleClose}):{" "}
            <b style={{ color: prevVerdict.color }}>
              {prevVerdict.icon} {prevVerdict.label} {sign(data.previous.percent)}%
            </b>
            {" → thay đổi "}
            <b style={{ color: colorOf(diff) }}>{sign(diff)} điểm %</b>
            {changed ? <b style={{ color: verdict.color }}> · đổi sang {verdict.label}</b> : <span> · giữ {verdict.label}</span>}
          </span>
        ) : (
          <span>Chưa có lần đọc trước để so sánh</span>
        )}
      </div>
      {agree.length + against.length > 0 ? (
        <div className="agree">
          {agree.length > 0 ? `${agree.join(", ")} cùng chiều kết quả` : ""}
          {against.length > 0 ? `${agree.length > 0 ? " · " : ""}${against.join(", ")} ngược chiều` : ""}
        </div>
      ) : null}
    </>
  );
}

export function TrendBottom({ data, narrow }: { data: DashboardView; narrow: boolean }) {
  return (
    <>
      <div className="cards">
        {data.frames.map((frame) => (
          <FrameCard key={frame.tf} frame={frame} />
        ))}
      </div>
      <section className="panel">
        <div className="panel-head">
          <span style={{ fontSize: 13, fontWeight: 600 }}>Lịch sử % xu hướng</span>
          <span style={{ fontSize: 11.5, color: "var(--faint)" }}>{data.history.length} lần gần nhất</span>
        </div>
        <Sparkline points={data.history} narrow={narrow} />
      </section>
    </>
  );
}
