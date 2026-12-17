import { TIMEFRAMES, type Timeframe } from "./candles";
import { CRITERIA, type CriterionDefinition, type TimeframeInput } from "./criteria";

/** Timeframe weights. M5 is the scalp trigger, H1 is context. */
export const WEIGHTS: Record<Timeframe, number> = { M5: 1.5, M15: 1.2, H1: 0.8 };

export interface ScoredCriterion {
  id: string;
  label: string;
  score: number;
  reason: string;
}

export interface ScoredFrame {
  tf: Timeframe;
  weight: number;
  base: number;
  weighted: number;
  maxWeighted: number;
  criteria: ScoredCriterion[];
}

export interface ScoreResult {
  frames: ScoredFrame[];
  total: number;
  maxTotal: number;
  percent: number;
}

export function maxBase(criteria: CriterionDefinition[] = CRITERIA): number {
  return criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0);
}

/** Exact tenth arithmetic so 1.2 * 60 cannot drift off 72. */
export function applyWeight(base: number, weight: number): number {
  return (base * Math.round(weight * 10)) / 10;
}

export function maxTotal(criteria: CriterionDefinition[] = CRITERIA, weights: Record<Timeframe, number> = WEIGHTS): number {
  const base = maxBase(criteria);
  const tenths = TIMEFRAMES.reduce((sum, tf) => sum + base * Math.round(weights[tf] * 10), 0);
  return tenths / 10;
}

export function toPercent(total: number, maximum: number): number {
  if (maximum === 0) return 0;
  return Math.round((total / maximum) * 100);
}

export function scoreTimeframe(input: TimeframeInput, criteria: CriterionDefinition[] = CRITERIA): { criteria: ScoredCriterion[]; base: number } {
  const rows = criteria.map((criterion) => {
    const scored = criterion.score(input);
    return { id: criterion.id, label: criterion.label, score: scored.score, reason: scored.reason };
  });
  const base = rows.reduce((sum, row) => sum + row.score, 0);
  return { criteria: rows, base };
}

export function scoreSnapshots(
  inputs: Record<Timeframe, TimeframeInput>,
  criteria: CriterionDefinition[] = CRITERIA,
  weights: Record<Timeframe, number> = WEIGHTS,
): ScoreResult {
  const baseMax = maxBase(criteria);
  const frames = TIMEFRAMES.map((tf) => {
    const scored = scoreTimeframe(inputs[tf], criteria);
    const weight = weights[tf];
    return {
      tf,
      weight,
      base: scored.base,
      weighted: applyWeight(scored.base, weight),
      maxWeighted: applyWeight(baseMax, weight),
      criteria: scored.criteria,
    };
  });
  const total = frames.reduce((sum, frame) => sum + Math.round(frame.weighted * 10), 0) / 10;
  const maximum = maxTotal(criteria, weights);
  return { frames, total, maxTotal: maximum, percent: toPercent(total, maximum) };
}
