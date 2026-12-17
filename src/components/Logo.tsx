import { cn } from "@/lib/utils";

/** One stroke: D stem, top, and bowl, then a two-peak zigzag that exits up-right. */
export const LOGO_MARK_PATH =
  "M 48 50 C 60 60 78 52 74 36 C 70 16 58 10 42 12 L 18 12 L 18 84 L 32 68 L 44 80 L 56 66 L 92 42";

export const LOGO_GREEN = "#22e06b";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className={cn("logo-mark shrink-0 overflow-visible", className)}
    >
      <path
        d={LOGO_MARK_PATH}
        stroke={LOGO_GREEN}
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="92" cy="42" r="4.8" fill={LOGO_GREEN} />
    </svg>
  );
}

export function Logo({
  size = 32,
  markOnly = false,
  subtitle,
  className,
}: {
  size?: number;
  markOnly?: boolean;
  subtitle?: string;
  className?: string;
}) {
  if (markOnly) return <LogoMark size={size} className={className} />;
  const word = Math.max(13, Math.round(size * 0.5));
  return (
    <div className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <LogoMark size={size} />
      <span className="min-w-0">
        <span className="flex items-center font-mono leading-none tracking-tight text-[#f4f4f5]" style={{ fontSize: word }}>
          dtrader
          <span className="logo-cursor ml-px text-[#22e06b]" aria-hidden="true">
            |
          </span>
        </span>
        {subtitle ? <span className="mt-1 block text-[11px] leading-none text-muted-foreground">{subtitle}</span> : null}
      </span>
    </div>
  );
}
