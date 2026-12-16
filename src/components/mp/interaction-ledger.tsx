import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, X, Minus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel, btnGhost, inputCls } from "@/components/mp/kit";
import { setState } from "@/lib/mindprint/store";
import { TOOL_LABEL, loopStats, withInteraction, withInteractionResult, withoutInteraction, type NewInteraction } from "@/lib/mindprint/interaction-log";
import type { InteractionResult, InteractionTool, Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

/** Save one change to a stored profile. Every tool writes the shared log through this. */
export const updateProfile = (id: string, fn: (m: Mindprint) => Mindprint) =>
  setState(s => ({ ...s, mindprints: s.mindprints.map(m => (m.id === id ? fn(m) : m)) }));

export function logInteraction(mp: Mindprint, x: NewInteraction) {
  if (mp.demo) return;
  updateProfile(mp.id, m => withInteraction(m, x));
}

const RESULT: Record<InteractionResult, { label: string; cls: string }> = {
  landed: { label: "Landed", cls: "text-signal-ok border-signal-ok/50" },
  missed: { label: "Missed", cls: "text-danger border-danger/50" },
  unclear: { label: "Unclear", cls: "text-fg-muted border-line" },
};

/** The shared learning log for one person, shown in every tool that works with them.
 * Anything logged here is the owner's observation. A result re-scores the hypotheses
 * the line relied on, and every tool and Omni View screen reads the change. */
export function InteractionLedger({ mp, tool, title = "What happened with this person", placeholder = "What you said or sent, or what they did", className }: { mp: Mindprint; tool: InteractionTool; title?: string; placeholder?: string; className?: string }) {
  const [text, setText] = useState("");
  const list = [...(mp.interactions ?? [])].reverse().slice(0, 8);
  const stats = loopStats(mp);
  if (mp.demo) return null;
  const add = (result?: InteractionResult) => {
    const t = text.trim(); if (!t) return;
    updateProfile(mp.id, m => withInteraction(m, { tool, kind: result ? "outcome" : "sent", text: t, result }));
    setText("");
    toast.success(result ? "Logged. Linked hypotheses were re-scored." : "Logged. Mark how it went when you know.");
  };
  return <Panel title={title} eyebrow={"Learning loop · " + stats.total + " logged · " + stats.landed + " landed · " + stats.missed + " missed"} className={className}>
    <p className="text-xs text-fg-muted">One log for {mp.subject.name}, shared by every tool and Omni View screen. Results here change what the other tools suggest. It is your observation, never evidence about them.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <input className={cn(inputCls, "min-w-0 flex-1")} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label="Line or event to log" maxLength={600}
        onKeyDown={e => { if (e.key === "Enter") add(); }} />
      <button type="button" className={btnGhost} disabled={!text.trim()} onClick={() => add()}>Log</button>
      <button type="button" className={cn(btnGhost, "text-signal-ok")} disabled={!text.trim()} onClick={() => add("landed")}>Log as landed</button>
      <button type="button" className={cn(btnGhost, "text-danger")} disabled={!text.trim()} onClick={() => add("missed")}>Log as missed</button>
    </div>
    {list.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">
      {list.map(i => <li key={i.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
        <span className="w-0 min-w-0 flex-1 truncate" title={i.text}>{i.text}</span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-fg-dim">{TOOL_LABEL[i.tool]} · {i.at.slice(0, 10)}{i.hypothesisKeys?.length ? " · " + i.hypothesisKeys.length + " hyp." : ""}</span>
        {i.kind !== "tried" || i.result ? (["landed", "missed", "unclear"] as InteractionResult[]).map(r =>
          <button key={r} type="button" aria-pressed={i.result === r} aria-label={RESULT[r].label + ": " + i.text}
            className={cn("inline-flex min-h-8 items-center gap-1 rounded-sm border px-2 text-[11px]", i.result === r ? RESULT[r].cls + " bg-white/5" : "border-line text-fg-dim hover:text-fg")}
            onClick={() => updateProfile(mp.id, m => withInteractionResult(m, i.id, r))}>
            {r === "landed" ? <Check size={12} /> : r === "missed" ? <X size={12} /> : <Minus size={12} />}{RESULT[r].label}</button>)
          : <button type="button" className="min-h-8 rounded-sm border border-line px-2 text-[11px] text-fg-dim hover:text-fg" onClick={() => updateProfile(mp.id, m => ({ ...m, interactions: (m.interactions ?? []).map(x => x.id === i.id ? { ...x, kind: "sent" } : x) }))}>I used this</button>}
        <button type="button" aria-label={"Remove: " + i.text} className="min-h-8 px-1 text-fg-dim hover:text-danger" onClick={() => updateProfile(mp.id, m => withoutInteraction(m, i.id))}><Trash2 size={13} /></button>
      </li>)}
    </ul>}
    <div className="mt-3 flex flex-wrap gap-3 text-xs">
      <Link to="/godseye/$id" params={{ id: mp.id }} search={{ screen: "voice" }} className="text-amber underline">Test a line in Omni View Voice</Link>
      <Link to="/godseye/$id" params={{ id: mp.id }} search={{ screen: "lab" }} className="text-amber underline">Score hypotheses in the Lab</Link>
    </div>
  </Panel>;
}
