import { useMemo } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import { calibration } from "@/lib/mindprint/learning";

/** How often stated hypothesis probabilities come true across every profile. Hidden until outcomes exist. */
export function CalibrationPanel({ mindprints }: { mindprints: Mindprint[] }) {
  const cal = useMemo(() => calibration(mindprints), [mindprints]);
  if (!cal.n) return null;
  return <section className="mb-5 rounded-lg border border-line bg-panel p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-semibold">Learning: {cal.n} logged {cal.n === 1 ? "outcome" : "outcomes"}</h3>
      {cal.brier !== null && <span className="font-mono text-xs text-fg-muted" title="Brier score: 0 is perfect, 0.25 is a coin flip">Brier {cal.brier.toFixed(3)}</span>}
    </div>
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {cal.bins.filter(b => b.n).map(b => <div key={b.lo} className="rounded border border-line p-2 text-xs">
        <div className="text-fg-dim">Stated {b.lo}–{b.hi - 1}%</div>
        <div className="mt-1 font-mono text-base">{b.actual}% <span className="text-[10px] text-fg-dim">came true · n={b.n}</span></div>
      </div>)}
    </div>
    {!!cal.byCategory.length && <p className="mt-3 text-xs text-fg-muted">{cal.byCategory.slice(0, 4).map(c => `${c.category}: ${c.actual}% true (n=${c.n})`).join(" · ")}</p>}
    <p className="mt-2 text-[11px] text-fg-dim">New hypotheses are adjusted toward these rates automatically.</p>
  </section>;
}
