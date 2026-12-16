import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import "./omni-view.css";

/** A number that counts up to its value (instantly with reduced motion). */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduce) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * e));
      if (k < 1) raf = requestAnimationFrame(step); else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, reduce]);
  return <>{shown}</>;
}

/** One instrument readout: label over a large mono value. */
/** Header counter. `text` replaces a zero count with a readiness label; `inferredP` marks the value as inferred (dashed amber, probability). */
export function Readout({ label, value, unit, tone = "cyan", hint, text, inferredP }: { label: string; value: number; unit?: string; tone?: "cyan" | "amber" | "dim"; hint?: string; text?: string; inferredP?: number }) {
  return <div className={cn("ov-frame flex min-w-[6.5rem] flex-col gap-0.5 px-2.5 py-1.5", inferredP !== undefined && "ov-inferred")} title={hint}>
    <span className="ov-mono text-[9px] uppercase tracking-[.18em] text-[var(--ov-dim)]">{label}</span>
    <span className={cn("ov-mono text-lg leading-none tabular-nums", tone === "amber" ? "text-[var(--ov-amber)]" : tone === "dim" ? "text-[var(--ov-dim)]" : "text-[var(--ov-cyan)]")}>
      {text !== undefined ? <span className="text-[13px] uppercase tracking-wider">{text}</span> : <CountUp value={value} />}
      {unit && <span className="ml-1 text-[10px] text-[var(--ov-dim)]">{unit}</span>}
      {inferredP !== undefined && <span className="ov-inf-tag ml-1.5 align-middle">INF · {inferredP}%</span>}
    </span>
  </div>;
}

/** Acquiring-signal overlay shown until a screen reports it is ready. */
export function BootOverlay({ done, label }: { done: boolean; label: string }) {
  return <div className={cn("ov-boot", done && "is-done")} aria-hidden={done} role="status">
    <div className="relative z-[1] flex flex-col items-center gap-2">
      <div className="ov-ticks" aria-hidden>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
      <span className="ov-mono text-[10px] uppercase tracking-[.22em] text-[var(--ov-cyan)]">Acquiring · {label}</span>
      <span className="ov-mono text-[9px] uppercase tracking-[.18em] text-[var(--ov-dim)]">Binding cited records</span>
    </div>
  </div>;
}

/** Explicit evidence-missing state: never a placeholder claim. */
export function EvidenceMissing({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <div className="ov-grid flex flex-1 items-center justify-center p-6">
    <div className="ov-frame is-amber max-w-lg bg-[var(--ov-panel)] p-5">
      <p className="ov-mono mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[.2em] text-[var(--ov-amber)]"><span className="size-1.5 bg-[var(--ov-amber)]" aria-hidden /> Evidence missing</p>
      <h2 className="mb-2 text-base font-medium text-white">{title}</h2>
      <div className="text-sm leading-relaxed text-[var(--ov-dim)]">{children}</div>
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </div>
  </div>;
}

export const ovButton = "ov-mono inline-flex min-h-8 items-center gap-1.5 border border-[var(--ov-line-strong)] px-2.5 text-[10px] uppercase tracking-wider text-[var(--ov-text)] transition-colors hover:border-[var(--ov-cyan)] hover:text-white disabled:opacity-40";
