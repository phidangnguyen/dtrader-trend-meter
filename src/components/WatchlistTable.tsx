"use client";

import { assetById, type AssetId } from "@/data/assets";
import type { WatchlistRow } from "@/data/watchlist";
import { formatPoints, sign, verdictOf } from "@/engine/format";
import { NeedleGauge } from "@/components/NeedleGauge";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function heatBackground(weighted: number, max: number): string {
  if (!Number.isFinite(weighted) || !Number.isFinite(max) || max <= 0) return "rgba(255,255,255,0.06)";
  const strength = Math.min(1, Math.abs(weighted) / max);
  const alpha = (0.14 + strength * 0.7).toFixed(3);
  if (weighted > 0) return `rgba(34, 197, 94, ${alpha})`;
  if (weighted < 0) return `rgba(244, 63, 94, ${alpha})`;
  return "rgba(255,255,255,0.06)";
}

function money(n: number, digits: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function MiniSpark({ points }: { points: { percent: number }[] }) {
  if (points.length < 2) return <span className="text-[10px] text-muted-foreground">—</span>;
  const width = 92;
  const height = 28;
  const last = points.length - 1;
  const x = (index: number) => (index / last) * (width - 2) + 1;
  const y = (percent: number) => {
    const clamped = Math.max(-100, Math.min(100, percent));
    return 1 + ((100 - clamped) / 200) * (height - 2);
  };
  const d = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(point.percent).toFixed(1)}`).join(" ");
  const end = points[last].percent;
  const stroke = end > 0 ? "#4ade80" : end < 0 ? "#fb7185" : "#a1a1aa";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="ml-auto block">
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function rowId(row: WatchlistRow): AssetId {
  return row.ok ? row.view.asset : row.asset;
}

export function WatchlistTable({
  rows,
  selected,
  onSelect,
}: {
  rows: WatchlistRow[];
  selected: AssetId;
  onSelect: (id: AssetId) => void;
}) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Watchlist</CardTitle>
        <p className="text-xs text-muted-foreground">M5 · M15 · H1</p>
      </CardHeader>
      <div className="overflow-x-auto px-2 pb-3">
        <table className="w-full border-separate border-spacing-y-1 text-left text-xs">
          <thead>
            <tr className="text-[11px] tracking-wide text-muted-foreground uppercase">
              <th className="px-2 py-1 font-medium">Tài sản</th>
              <th className="hidden px-2 py-1 font-medium md:table-cell">Giá</th>
              <th className="px-1 py-1 text-center font-medium">M5</th>
              <th className="px-1 py-1 text-center font-medium">M15</th>
              <th className="px-1 py-1 text-center font-medium">H1</th>
              <th className="px-2 py-1 text-right font-medium">Tổng</th>
              <th className="hidden px-2 py-1 font-medium md:table-cell">Kết luận</th>
              <th className="hidden px-2 py-1 text-right font-medium md:table-cell">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const id = rowId(row);
              const active = id === selected;
              if (!row.ok) {
                return (
                  <tr
                    key={id}
                    tabIndex={0}
                    aria-selected={active}
                    onClick={() => onSelect(id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(id);
                      }
                    }}
                    className={cn("cursor-pointer", active ? "[&>td]:bg-white/[0.08]" : "[&>td]:hover:bg-white/[0.04]")}
                  >
                    <td className="rounded-l-lg px-2 py-2">
                      <div className="flex items-center gap-2">
                        <span className="grid size-7 place-items-center rounded-md bg-background text-[10px] font-semibold ring-1 ring-foreground/10">
                          {row.mark}
                        </span>
                        <span>
                          <span className="block font-semibold text-foreground">{row.symbol}</span>
                          <span className="block text-[11px] text-muted-foreground">{row.title}</span>
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-2 text-muted-foreground md:table-cell">—</td>
                    <td colSpan={4} className="px-2 text-rose-300" title={row.error}>
                      Không chấm được
                    </td>
                    <td className="hidden rounded-r-lg px-2 md:table-cell" />
                    <td className="hidden px-2 md:table-cell" />
                  </tr>
                );
              }
              const view = row.view;
              const meta = assetById(view.asset);
              const verdict = verdictOf(view.percent);
              const digits = meta?.priceDigits ?? 2;
              const badge = verdict.key === "strongBull" || verdict.key === "bull" ? "positive" : verdict.key === "strongBear" || verdict.key === "bear" ? "negative" : "neutral";
              return (
                <tr
                  key={id}
                  tabIndex={0}
                  aria-selected={active}
                  onClick={() => onSelect(id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(id);
                    }
                  }}
                  className={cn("cursor-pointer", active ? "[&>td]:bg-white/[0.08]" : "[&>td]:hover:bg-white/[0.04]")}
                >
                  <td className="rounded-l-lg px-2 py-2">
                    <div className="flex items-center gap-2">
                        <span className="grid size-7 place-items-center rounded-md bg-background text-[10px] font-semibold ring-1 ring-foreground/10">
                          {meta?.mark ?? view.symbol.slice(0, 3)}
                        </span>
                        <span>
                          <span className="block font-semibold text-foreground">{view.symbol}</span>
                          <span className="block text-[11px] text-muted-foreground">{meta?.title ?? view.symbol}</span>
                        </span>
                    </div>
                  </td>
                  <td className="hidden px-2 md:table-cell">
                    <div className="font-semibold text-foreground tabular-nums">{money(view.price, digits)}</div>
                    <div className={cn("tabular-nums", view.change24h == null ? "text-muted-foreground" : view.change24h > 0 ? "text-emerald-400" : view.change24h < 0 ? "text-rose-400" : "text-muted-foreground")}>
                      {view.change24h == null ? "—" : `${sign(view.change24h, 2)}%`}
                    </div>
                  </td>
                  {view.frames.map((frame) => (
                    <td key={frame.tf} className="px-1 py-2">
                      <div
                        className="mx-auto grid h-7 min-w-9 place-items-center rounded-md px-1 font-semibold text-foreground tabular-nums md:h-8 md:min-w-12"
                        style={{ background: heatBackground(frame.weighted, frame.maxWeighted) }}
                      >
                        {formatPoints(frame.weighted)}
                      </div>
                    </td>
                  ))}
                  <td className="px-2 py-1">
                    <div className="flex items-center justify-end gap-1">
                      <div className="text-right">
                        <div className="text-sm font-semibold text-foreground tabular-nums">{sign(view.percent)}%</div>
                        <div className="text-[10px] text-muted-foreground tabular-nums">
                          {formatPoints(view.total)}/{view.maxTotal}
                        </div>
                      </div>
                      <NeedleGauge size="xs" value={view.percent} label={`${view.symbol} ${verdict.label} ${sign(view.percent)}%`} />
                    </div>
                  </td>
                  <td className="hidden px-2 md:table-cell">
                    <Badge variant={badge} className="h-auto max-w-full px-2 py-0.5 text-[10px] leading-tight whitespace-normal">
                      {verdict.label}
                    </Badge>
                  </td>
                  <td className="hidden rounded-r-lg px-2 md:table-cell">
                    <MiniSpark points={view.history} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
