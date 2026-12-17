"use client";

import { useId } from "react";
import { clampGauge, gaugeArcPath, gaugeRotation, gaugeSegments, GAUGE_MAX, GAUGE_MIN } from "@/components/gauge";
import { cn } from "@/lib/utils";

/** Geometry is a true semicircle: equal radius, baseline at the circle centre. */
const RADIUS = 100;
const STROKE = 16;
const PAD = 4;
const HUB = 7;
const CX = PAD + STROKE / 2 + RADIUS;
const CY = PAD + STROKE / 2 + RADIUS;
const VB_W = CX + RADIUS + STROKE / 2 + PAD;
const VB_H = CY + HUB + 2;

const SIZE_CLASS = {
  lg: "w-full max-w-[420px]",
  sm: "w-full max-w-[156px]",
  xs: "w-12",
} as const;

export function NeedleGauge({ value, label, size = "lg" }: { value: number; label: string; size?: "lg" | "sm" | "xs" }) {
  const clipId = `gauge-clip-${useId().replace(/:/g, "")}`;
  const clamped = clampGauge(value, GAUGE_MIN, GAUGE_MAX);
  const rotation = gaugeRotation(clamped);
  const needle = RADIUS - STROKE / 2 - 6;
  return (
    <div className={cn("shrink-0 self-center", SIZE_CLASS[size])} style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        width={VB_W}
        height={VB_H}
        preserveAspectRatio="xMidYMid meet"
        overflow="hidden"
        role="img"
        aria-label={label}
        className="block h-full w-full"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={VB_W} height={CY} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <path
            d={gaugeArcPath(GAUGE_MIN, GAUGE_MAX, CX, CY, RADIUS)}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12}
            strokeWidth={STROKE}
            strokeLinecap="butt"
          />
          {gaugeSegments().map((segment) => (
            <path
              key={segment.key}
              d={gaugeArcPath(segment.from, segment.to, CX, CY, RADIUS)}
              fill="none"
              stroke={segment.color}
              strokeWidth={STROKE}
              strokeLinecap="butt"
            />
          ))}
        </g>
        <g transform={`rotate(${rotation} ${CX} ${CY})`}>
          <line x1={CX} y1={CY} x2={CX} y2={CY - needle} stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
        </g>
        <circle cx={CX} cy={CY} r={HUB} fill="currentColor" />
        <circle cx={CX} cy={CY} r={3.2} className="fill-card" />
      </svg>
    </div>
  );
}
