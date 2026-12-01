 // Day 01
import { lines } from "@/lib/input";
import { noopViz, rects, text, type Viz } from "@/viz";

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input);
  const counts = new Map<string, number>();
  for (const x of rows) counts.set(x, (counts.get(x) ?? 0) + 1);
  const top3 = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (viz.enabled) recordCounting(rows, counts, top3, viz);
  return top3.reduce((product, [value]) => product * Number(value), 1);
}

export function part2(input: string, viz: Viz = noopViz) { const rows = lines(input);
 const counts = new Map<string, number>();
 for (const x of rows) counts.set(x, (counts.get(x) ?? 0) + 1);
 const top3 = [...counts].sort((a, b) => a[1] - b[1]).slice(0, 3);
 if (viz.enabled) recordCounting(rows, counts, top3, viz);
 return top3.reduce((product, [value]) => product * Number(value), 1);
}

// ---------- visualization: bar chart of counts ----------

const BAR = "#58a6ff";
const HOT = "#f0c000"; // bar that was just incremented
const PICK = "#3fb950"; // entries the solution picked, in the final frame

/**
 * Replays the counting as a growing bar chart, then shows it sorted by count with
 * `picked` highlighted. `picked` is whatever the calling part chose, so the final frame
 * shows that part's actual result rather than recomputing it here.
 */
function recordCounting(
  rows: string[],
  finalCounts: Map<string, number>,
  picked: [value: string, count: number][],
  viz: Viz,
) {
  const n = finalCounts.size;
  const maxCount = Math.max(...finalCounts.values());
  // Scale bar heights so the chart is ~0.4x as tall as it is wide, whatever the counts are.
  const unit = (0.4 * n) / maxCount;
  const bar = (i: number, count: number) => [i, -count * unit, 0.8, count * unit] as const;

  // Counting phase: bars in first-seen order. ~200 frames regardless of input size.
  const step = Math.max(1, Math.ceil(rows.length / 200));
  const counts = new Map<string, number>();
  const order = new Map<string, number>(); // value -> bar index
  rows.forEach((x, i) => {
    if (!order.has(x)) order.set(x, order.size);
    counts.set(x, (counts.get(x) ?? 0) + 1);
    if ((i + 1) % step !== 0 && i !== rows.length - 1) return;
    viz.frame(() => {
      const hot = order.get(x)!;
      return [
        rects([...counts].map(([v, c]) => bar(order.get(v)!, c)).filter(([bx]) => bx !== hot), BAR),
        rects([bar(hot, counts.get(x)!)], HOT),
      ];
    }, `counted ${i + 1}/${rows.length}`);
  });

  // Sorted phase (display order only, always most common first), then the picked bars highlighted.
  const sorted = [...finalCounts].sort((a, b) => b[1] - a[1]);
  const sortedBars = sorted.map(([, c], i) => bar(i, c));
  viz.frame(() => rects(sortedBars, BAR), "sorted by count");

  const pickedValues = new Set(picked.map(([v]) => v));
  const isPicked = (i: number) => pickedValues.has(sorted[i]![0]);
  const chartH = maxCount * unit;
  viz.final(
    () => [
      rects(sortedBars.filter((_, i) => !isPicked(i)), BAR),
      rects(sortedBars.filter((_, i) => isPicked(i)), PICK),
      // Bars are only a few pixels wide, so the labels go in a legend at the top left.
      ...picked.map(([v, c], i) =>
        text(`#${i + 1}  ${v}  (x${c})`, [6, -chartH + i * chartH * 0.08], { color: PICK, size: 14 }),
      ),
    ],
    `picked: ${picked.map(([v]) => v).join(" * ")}`,
  );
}
