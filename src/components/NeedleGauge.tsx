import { clampGauge, gaugeArcPath, gaugeRotation, gaugeSegments, GAUGE_MAX, GAUGE_MIN } from "@/components/gauge";

const VB_W = 320;
const VB_H = 176;
const CX = 160;
const CY = 150;
const RADIUS = 112;
const STROKE = 18;

export function NeedleGauge({ value, label, size = "lg" }: { value: number; label: string; size?: "sm" | "lg" }) {
  const clamped = clampGauge(value, GAUGE_MIN, GAUGE_MAX);
  const rotation = gaugeRotation(clamped);
  const needle = RADIUS - STROKE / 2 - 8;
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      role="img"
      aria-label={label}
      className={size === "lg" ? "h-auto w-full max-w-[420px]" : "h-auto w-full max-w-[148px]"}
    >
      <path
        d={gaugeArcPath(GAUGE_MIN, GAUGE_MAX, CX, CY, RADIUS)}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.08}
        strokeWidth={STROKE}
      />
      {gaugeSegments().map((segment) => (
        <path
          key={segment.key}
          d={gaugeArcPath(segment.from, segment.to, CX, CY, RADIUS)}
          fill="none"
          stroke={segment.color}
          strokeWidth={STROKE}
        />
      ))}
      <g transform={`rotate(${rotation} ${CX} ${CY})`}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - needle} stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
      </g>
      <circle cx={CX} cy={CY} r={7} fill="currentColor" />
      <circle cx={CX} cy={CY} r={3.5} className="fill-card" />
    </svg>
  );
}
