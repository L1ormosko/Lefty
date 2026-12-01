import { cx } from "./cx";

export interface SparklineProps {
  /** The values in time order (oldest first). Nulls are gaps (a period without data), never zero. */
  values: ReadonlyArray<number | null>;
  /** Accessible summary ("Last 4 months: 12, 15, 9, 14"); the numbers stay readable elsewhere on the screen. */
  label: string;
  className?: string;
  /** Stroke colour class (`stroke-teal`, `stroke-coral`). */
  tone?: "teal" | "coral" | "deep";
  width?: number;
  height?: number;
}

const strokes = { teal: "stroke-teal", coral: "stroke-coral", deep: "stroke-deep" } as const;
const fills = { teal: "fill-teal", coral: "fill-coral", deep: "fill-deep" } as const;

/**
 * A tiny trend line drawn with plain inline SVG (no chart library): the shape of a series, the last point marked. It never
 * carries a number on its own, so the figure next to it must say the value; the SVG is an `img` with a text summary.
 * Time runs from the reading start, so in Hebrew the line is mirrored (oldest on the right).
 */
export function Sparkline({ values, label, className, tone = "teal", width = 96, height = 28 }: SparklineProps) {
  const numeric = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (numeric.length < 2) return null;
  const min = Math.min(...numeric);
  const max = Math.max(...numeric);
  const span = max - min || 1;
  const pad = 3;
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points = values.map((value, index) =>
    value === null || !Number.isFinite(value) ? null : { x: pad + index * step, y: pad + (height - pad * 2) * (1 - (value - min) / span) },
  );
  // Runs of consecutive points become separate polylines, so a missing period shows as a gap.
  const runs: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  for (const point of points) {
    if (point) current.push(point);
    else if (current.length > 0) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length > 0) runs.push(current);
  const last = [...points].reverse().find((point) => point !== null);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={cx("shrink-0 overflow-visible rtl:-scale-x-100", className)}>
      {runs.map((run, index) =>
        run.length === 1 ? (
          <circle key={index} cx={run[0]?.x} cy={run[0]?.y} r={1.5} className={fills[tone]} />
        ) : (
          <polyline key={index} points={run.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={strokes[tone]} />
        ),
      )}
      {last ? <circle cx={last.x} cy={last.y} r={2.75} className={fills[tone]} /> : null}
    </svg>
  );
}
