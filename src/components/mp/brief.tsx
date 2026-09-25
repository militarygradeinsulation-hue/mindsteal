import type { Model } from "@/lib/mindprint/model";
import type { Mindprint } from "@/lib/mindprint/types";
import { meetingBrief } from "@/lib/mindprint/generators";
import { useStore } from "@/lib/mindprint/store";
import { ConfidenceBadge, DemoBadge } from "./kit";

export function MeetingBrief({ mp, m }: { mp: Mindprint; m: Model }) {
  const about = useStore((s) => s.settings.aboutMe);
  const b = meetingBrief(m, mp, mp.aboutMe ?? about);
  const Block = ({ t, items, tone }: { t: string; items: string[]; tone?: string }) => (
    <div className="border-t border-line pt-3"><div className={`eyebrow mb-2 ${tone ?? ""}`}>{t}</div><ul className="space-y-1.5 text-sm">{items.map((i) => <li key={i} className="flex gap-2"><span className="text-amber">›</span>{i}</li>)}</ul></div>
  );
  return (
    <article className="mx-auto max-w-4xl rounded-md border border-line bg-panel p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="eyebrow text-amber">MINDPRINT · Meeting Brief</div><h2 className="mt-1 font-display text-3xl font-light">{mp.subject.name}</h2><div className="text-sm text-fg-muted">{mp.subject.role} · {mp.subject.company}</div></div>
        <div className="text-right"><ConfidenceBadge score={m.overall.score} /><div className="mt-1 font-mono text-[10px] text-fg-dim">{m.evidenceCount} signals · scanned {mp.updatedAt.slice(0, 16).replace("T", " ")} UTC</div>{mp.demo && <div className="mt-1"><DemoBadge /></div>}</div>
      </div>
      <div className="amber-rule my-5" />
      <div className="eyebrow mb-2">30-second read</div>
      <div className="space-y-1 text-[15px]">{b.read.map((r) => <p key={r}>{r}</p>)}</div>
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <Block t="Do" items={b.do} tone="text-signal-ok" />
        <Block t="Don't" items={b.dont.length ? b.dont : ["No friction patterns observed."]} tone="text-danger" />
        <Block t="Lead with" items={b.leadWith} />
        <Block t="Avoid" items={b.avoid.length ? b.avoid : ["—"]} />
        <Block t="Likely questions" items={b.likelyQuestions} />
        <Block t="Proof to bring" items={b.proof.length ? b.proof : ["Specific, verifiable evidence"]} />
        <Block t="3 strategic questions to ask" items={b.askThem} />
        <Block t="Potential objections" items={b.objections} />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-sm border border-amber/40 bg-amber/5 p-4"><div className="eyebrow text-amber">Opening angle</div><p className="mt-1 text-sm">{b.opening}</p></div>
        <div className="rounded-sm border border-amber/40 bg-amber/5 p-4"><div className="eyebrow text-amber">Next step</div><p className="mt-1 text-sm">{b.nextStep}</p></div>
      </div>
      <p className="mt-6 text-[11px] text-fg-dim">Hypotheses from observable professional evidence. Not a statement of who this person is. No sensitive attributes inferred.</p>
    </article>
  );
}
