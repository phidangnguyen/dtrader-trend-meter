"use client";

import { useId } from "react";
import type { DashboardView, FrameView, HistoryPoint } from "@/engine/reading";
import { colorOf, formatAbsPoints, formatPoints, formatWeight, sign, verdictOf } from "@/engine/format";
import { normalizeToGauge, zoneOf } from "@/components/gauge";
import { NeedleGauge } from "@/components/NeedleGauge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function toneClass(n: number): string {
  if (n > 0) return "text-emerald-400";
  if (n < 0) return "text-rose-400";
  return "text-muted-foreground";
}

function zoneTone(key: string): string {
  if (key === "strongBull" || key === "bull") return "text-emerald-400";
  if (key === "strongBear" || key === "bear") return "text-rose-400";
  return "text-foreground";
}

function ScorePill({ score }: { score: number }) {
  const variant = score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
  return (
    <Badge variant={variant} className="min-w-12 tabular-nums">
      {formatPoints(score)}
    </Badge>
  );
}

function HistoryChart({ points, narrow }: { points: HistoryPoint[]; narrow: boolean }) {
  const reactId = useId().replace(/:/g, "");
  if (points.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Chưa đủ lịch sử để vẽ.</p>;
  }
  const W = narrow ? 480 : 960;
  const H = narrow ? 210 : 220;
  const padL = narrow ? 46 : 44;
  const padR = narrow ? 28 : 20;
  const padT = 24;
  const padB = narrow ? 36 : 32;
  const n = points.length;
  const x = (i: number) => padL + (n === 1 ? (W - padL - padR) / 2 : (i / (n - 1)) * (W - padL - padR));
  const y = (p: number) => padT + ((100 - clamp(p, -100, 100)) / 200) * (H - padT - padB);
  const line = points.map((point, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(point.percent).toFixed(1)}`).join(" ");
  const baseline = H - padB;
  const area = `${line} L ${x(n - 1).toFixed(1)} ${baseline} L ${x(0).toFixed(1)} ${baseline} Z`;
  const last = points[n - 1];
  const lastColor = colorOf(last.percent);
  const labelEvery = Math.max(1, Math.ceil(n / (narrow ? 4 : 8)));
  const labelGap = narrow ? 72 : 70;
  const axisFont = narrow ? 16 : 13;
  const gradId = `hist-${reactId}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full font-sans" role="img" aria-label="Lịch sử phần trăm xu hướng">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e4e4e7" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#e4e4e7" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[60, 30, 0, -30, -60].map((tick) => (
        <g key={tick}>
          <line
            x1={padL}
            x2={W - padR}
            y1={y(tick)}
            y2={y(tick)}
            stroke={tick === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.08)"}
            strokeWidth={1}
          />
          <text x={padL - 8} y={y(tick) + 4} textAnchor="end" fontSize={axisFont} fill="#a1a1aa">
            {sign(tick)}
          </text>
        </g>
      ))}
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke="#e4e4e7" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(n - 1)} cy={y(last.percent)} r={narrow ? 5.5 : 4.5} fill={lastColor} stroke="#1c1c1c" strokeWidth={2} />
      {points.map((point, i) => {
        const end = i === n - 1;
        const farEnoughFromEnd = x(n - 1) - x(i) >= labelGap;
        if (!(end || (i % labelEvery === 0 && farEnoughFromEnd))) return null;
        return (
          <text key={`t${i}`} x={x(i)} y={H - 10} textAnchor={end ? "end" : i === 0 ? "start" : "middle"} fontSize={axisFont} fill="#a1a1aa">
            {point.time}
          </text>
        );
      })}
      <text
        x={clamp(x(n - 1), padL + 36, W - padR)}
        y={Math.max(16, y(last.percent) - 12)}
        textAnchor={n > 1 ? "end" : "middle"}
        fontSize={narrow ? 18 : 15}
        fontWeight={600}
        fill={lastColor}
      >
        {sign(last.percent)}%
      </text>
    </svg>
  );
}

function FrameCard({ frame }: { frame: FrameView }) {
  const gaugeValue = normalizeToGauge(frame.weighted, frame.maxWeighted);
  const verdict = zoneOf(gaugeValue);
  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="text-base">{frame.tf}</CardTitle>
          <p className={cn("mt-1 text-3xl font-semibold tracking-tight tabular-nums", zoneTone(verdict.key))}>{formatPoints(frame.weighted)}</p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            Gốc {formatPoints(frame.base)} × {formatWeight(frame.weight)} = {formatPoints(frame.weighted)} (tối đa ±{formatAbsPoints(frame.maxWeighted)})
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            Nến đóng {frame.candleClose} · {money(frame.close)}
          </p>
        </div>
        <div className="flex w-[140px] shrink-0 flex-col items-center">
          <NeedleGauge size="sm" value={gaugeValue} label={`${frame.tf} ${verdict.label} ${sign(Math.round(gaugeValue))}%`} />
          <p className="text-center text-[11px] leading-tight font-semibold tracking-tight">{verdict.label}</p>
        </div>
      </CardHeader>
    </Card>
  );
}

export function ScoreTable({ data }: { data: DashboardView }) {
  const ids = data.frames[0]?.criteria.map((row) => row.id) ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tiêu chí</CardTitle>
        <p className="text-xs text-muted-foreground">Giá/EMA · 21/34 · 34/89 · 21/89 · MACD/Signal · Zero</p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[280px] border-collapse text-left text-xs">
            <thead>
              <tr className="text-muted-foreground">
                <th className="px-2 py-2 font-medium">Tiêu chí</th>
                {data.frames.map((frame) => (
                  <th key={frame.tf} className="px-2 py-2 text-center font-medium">
                    {frame.tf}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ids.map((id) => {
                const label = data.frames[0]?.criteria.find((row) => row.id === id)?.label ?? id;
                return (
                  <tr key={id} className="border-t border-border align-top">
                    <th className="px-2 py-2 font-medium text-foreground">{label}</th>
                    {data.frames.map((frame) => {
                      const row = frame.criteria.find((item) => item.id === id);
                      return (
                        <td key={frame.tf} className="px-2 py-2">
                          <div className="flex flex-col items-center gap-1">
                            <ScorePill score={row?.score ?? 0} />
                            <span className="text-center text-[11px] leading-snug text-muted-foreground" title={row?.reason}>
                              {row?.reason ?? "—"}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export function TrendHero({ data }: { data: DashboardView }) {
  const verdict = verdictOf(data.percent);
  const totalSign = Math.sign(data.total);
  const agree = data.frames.filter((frame) => Math.sign(frame.weighted) === totalSign && frame.weighted !== 0).map((frame) => frame.tf);
  const against = data.frames.filter((frame) => Math.sign(frame.weighted) === -totalSign && frame.weighted !== 0).map((frame) => frame.tf);
  const prevVerdict = data.previous ? verdictOf(data.previous.percent) : null;
  const diff = data.previous ? data.percent - Math.round(data.previous.percent) : null;
  const changed = prevVerdict ? verdict.label !== prevVerdict.label : false;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{data.symbol}</CardTitle>
        <p className="text-xs text-muted-foreground tabular-nums">
          {data.date} · check {data.checkedAt} ICT
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="flex flex-col items-center">
            <NeedleGauge size="lg" value={data.percent} label={`Đồng hồ xu hướng ${verdict.label} ${sign(data.percent)}%`} />
            <p className="text-center text-xl font-semibold tracking-tight sm:text-2xl" aria-live="polite">
              {verdict.label}
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Điểm tổng</p>
              <div className="mt-1 flex flex-wrap items-end gap-3">
                <p className="text-5xl font-semibold tracking-tight tabular-nums">{sign(data.percent)}%</p>
                {diff != null ? (
                  <Badge variant={diff > 0 ? "positive" : diff < 0 ? "negative" : "neutral"} className="mb-1.5 tabular-nums">
                    {sign(diff)} điểm
                  </Badge>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-muted-foreground tabular-nums">
                {data.frames.map((frame) => `${frame.tf} ${formatPoints(frame.weighted)}`).join(" · ")}
                {" = "}
                {formatPoints(data.total)}/{data.maxTotal}
              </p>
            </div>
            <Separator />
            {data.previous && prevVerdict && diff != null ? (
              <div className="rounded-lg bg-muted/70 px-3 py-3">
                <p className="text-xs text-muted-foreground">Lần trước · {data.previous.candleClose} ICT</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold tabular-nums">{sign(data.previous.percent)}%</span>
                  <span className="text-muted-foreground"> · {prevVerdict.label}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Thay đổi <span className={cn("font-medium tabular-nums", toneClass(diff))}>{sign(diff)} điểm %</span>
                  {changed ? ` · đổi sang ${verdict.label}` : ` · giữ ${verdict.label}`}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có lần đọc trước để so sánh</p>
            )}
            {agree.length + against.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                {agree.length > 0 ? `${agree.join(", ")} cùng chiều kết quả` : ""}
                {against.length > 0 ? `${agree.length > 0 ? " · " : ""}${against.join(", ")} ngược chiều` : ""}
              </p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function TrendFrames({ data }: { data: DashboardView }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {data.frames.map((frame) => (
        <FrameCard key={frame.tf} frame={frame} />
      ))}
    </div>
  );
}

export function TrendHistory({ data, narrow }: { data: DashboardView; narrow: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lịch sử % xu hướng</CardTitle>
        <p className="text-xs text-muted-foreground">{data.history.length} lần gần nhất</p>
      </CardHeader>
      <CardContent>
        <HistoryChart points={data.history} narrow={narrow} />
      </CardContent>
    </Card>
  );
}

export function Rules() {
  return (
    <Card className="gap-0 py-1">
      <Accordion>
        <AccordionItem value="rules" className="border-0">
          <AccordionTrigger className="px-4 hover:no-underline">Quy tắc chấm điểm</AccordionTrigger>
          <AccordionContent className="px-4 text-muted-foreground">
            <p className="mb-3 leading-relaxed">
              Chỉ xét 1 cây nến đã đóng gần nhất của từng khung (check lúc 17:03 thì lấy nến 17:00). EMA 21/34/89, MACD 12, 26, 9. Riêng MACD &quot;vừa cắt&quot; so thêm với nến liền trước. Bullish cộng điểm, Bearish trừ điểm cùng độ lớn.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Tiêu chí</th>
                    <th className="px-2 py-2 font-medium">Bullish (+)</th>
                    <th className="px-2 py-2 font-medium">Bearish (−)</th>
                    <th className="px-2 py-2 text-right font-medium">Điểm</th>
                  </tr>
                </thead>
                <tbody className="text-foreground/90">
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2" rowSpan={4}>
                      Giá/EMA
                    </td>
                    <td className="px-2 py-2">Nến nằm trọn trên cả 3 EMA, cả giá thấp nhất cũng nằm trên</td>
                    <td className="px-2 py-2">Nến nằm trọn dưới cả 3 EMA, cả giá cao nhất cũng nằm dưới</td>
                    <td className="px-2 py-2 text-right tabular-nums">±30</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2">Nến cắt lên, chạm EMA nhưng đóng cửa trên cả 3</td>
                    <td className="px-2 py-2">Nến cắt xuống, chạm EMA nhưng đóng cửa dưới cả 3</td>
                    <td className="px-2 py-2 text-right tabular-nums">±20</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2">Đóng cửa trên 2/3 EMA</td>
                    <td className="px-2 py-2">Đóng cửa dưới 2/3 EMA</td>
                    <td className="px-2 py-2 text-right tabular-nums">±10</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2" colSpan={2}>
                      Lẫn trong các EMA, không thỏa các mức trên
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">0</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2">21/34 · 34/89 · 21/89</td>
                    <td className="px-2 py-2">EMA nhỏ nằm trên EMA lớn (mỗi cặp)</td>
                    <td className="px-2 py-2">EMA nhỏ nằm dưới EMA lớn (mỗi cặp); 0 chỉ khi bằng nhau</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">±10 mỗi cặp</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2" rowSpan={3}>
                      MACD/Signal
                    </td>
                    <td className="px-2 py-2">MACD trên Signal, nến trước cũng đã nằm trên</td>
                    <td className="px-2 py-2">MACD dưới Signal, nến trước cũng đã nằm dưới</td>
                    <td className="px-2 py-2 text-right tabular-nums">±30</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2">Vừa cắt lên đúng ở nến này</td>
                    <td className="px-2 py-2">Vừa cắt xuống đúng ở nến này</td>
                    <td className="px-2 py-2 text-right tabular-nums">±20</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2" colSpan={2}>
                      MACD bằng Signal
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">0</td>
                  </tr>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2">Zero</td>
                    <td className="px-2 py-2">Cả MACD và Signal đều nằm trên 0</td>
                    <td className="px-2 py-2">Cả MACD và Signal đều nằm dưới 0; còn lại 0</td>
                    <td className="px-2 py-2 text-right tabular-nums">±10</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 leading-relaxed">
              Điểm gốc mỗi khung ±100. Trọng số ưu tiên sóng nhỏ: M5 ×1,5 (±150) · M15 ×1,2 (±120) · H1 ×0,8 (±80). Tổng ±350. Phần trăm = tổng ÷ 350 × 100.
            </p>
            <p className="mt-2 leading-relaxed">
              Kết luận: ≥ +60% <span className="text-emerald-500">Strong Bullish</span> · +30…+59% <span className="text-emerald-400">Bullish</span> · −29…+29% <span className="text-zinc-400">Sideway</span> · −30…−59% <span className="text-rose-400">Bearish</span> · ≤ −60% <span className="text-rose-500">Strong Bearish</span>
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
