import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tab prefix: 00 One View, PR Proof, 01-09 the nine screens (matches the keyboard shortcuts). */
export function tabCode(k: string, i: number): string {
  return k === "all" ? "00" : k === "proof" ? "PR" : String(i - 1).padStart(2, "0");
}

/** Next tab index for a roving-tabindex key press, or null if the key is not a tab key. */
export function tabKeyTarget(key: string, i: number, n: number): number | null {
  if (key === "ArrowRight") return (i + 1) % n;
  if (key === "ArrowLeft") return (i - 1 + n) % n;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return null;
}

/** Omni View tab bar: one line at every width. Scrolls sideways with edge fades and
 * step buttons when it overflows; ARIA tabs with arrow / Home / End keys. */
export function OmniTabs<K extends string>({ tabs, active, onSelect, missing, reduce }: {
  tabs: [K, string][]; active: K; onSelect: (k: K) => void; missing: (k: K) => boolean; reduce: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<K, HTMLButtonElement>());
  const [edge, setEdge] = useState({ l: false, r: false });

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => setEdge({ l: el.scrollLeft > 2, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", measure); ro?.disconnect(); };
  }, []);
  useEffect(() => {
    refs.current.get(active)?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce]);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const j = tabKeyTarget(e.key, i, tabs.length);
    if (j === null) return;
    e.preventDefault();
    const k = tabs[j][0];
    refs.current.get(k)?.focus();
    onSelect(k);
  };
  const step = (dir: 1 | -1) => bar.current?.scrollBy({ left: dir * bar.current.clientWidth * 0.7, behavior: reduce ? "auto" : "smooth" });
  const arrow = "ov-mono absolute top-0 z-[2] grid h-full w-6 place-items-center bg-[var(--ov-bg)] text-[var(--ov-cyan)] hover:text-white";

  return <div className={cn("ov-tabs relative min-w-0 flex-1", edge.l && "is-l", edge.r && "is-r")}>
    {edge.l && <button type="button" tabIndex={-1} aria-hidden className={cn(arrow, "left-0 border-r border-[var(--ov-line)]")} onClick={() => step(-1)}><ChevronLeft size={12} /></button>}
    <div ref={bar} role="tablist" aria-label="Omni View screens" className="ov-tabs-track flex flex-nowrap overflow-x-auto">
      {tabs.map(([k, l], i) => {
        const on = active === k, gap = missing(k);
        return <button key={k} ref={el => { if (el) refs.current.set(k, el); else refs.current.delete(k); }} type="button" role="tab" id={"ov-tab-" + k}
          aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onSelect(k)} onKeyDown={e => onKey(e, i)}
          title={gap ? l + ": evidence missing" : l}
          className={cn("ov-mono relative flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[11px] uppercase tracking-[.14em] transition-colors",
            on ? "text-white" : "text-[var(--ov-dim)] hover:text-white")}>
          <span className={cn("text-[8px] tabular-nums", on ? "text-[var(--ov-cyan)]" : "text-[var(--ov-dim)]/70")}>{tabCode(k, i)}</span>{l}
          {gap && <span className="size-1 bg-[var(--ov-amber)]" aria-label="evidence missing" />}
          {on && <motion.span layoutId="ov-tab" className="absolute inset-x-1 bottom-0 h-px bg-[var(--ov-cyan)] shadow-[0_0_8px_var(--ov-cyan)]" transition={reduce ? { duration: 0 } : { duration: 0.25 }} />}
        </button>;
      })}
    </div>
    {edge.r && <button type="button" tabIndex={-1} aria-hidden className={cn(arrow, "right-0 border-l border-[var(--ov-line)]")} onClick={() => step(1)}><ChevronRight size={12} /></button>}
  </div>;
}
