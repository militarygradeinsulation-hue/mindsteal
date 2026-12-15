import type { Model } from "@/lib/mindprint/model";
import type { Mindprint } from "@/lib/mindprint/types";
import { meetingBrief } from "@/lib/mindprint/generators";
import { useMemo } from "react";
import { ConfidenceBadge, DemoBadge } from "./kit";

export function MeetingBrief({ mp, m }: { mp: Mindprint; m: Model }) {
  const b = useMemo(() => meetingBrief(m, mp, ""), [mp, m]);
  const Block = ({
    t,
    items,
    tone,
  }: {
    t: string;
    items: string[];
    tone?: string;
  }) =>
    !items.length ? null : (
      <div className="border-t border-line pt-3">
        <div className={`eyebrow mb-2 ${tone ?? ""}`}>{t}</div>
        <ul className="space-y-1.5 text-sm">
          {items.map((i) => (
            <li key={i} className="flex gap-2">
              <span className="text-amber">›</span>
              {i}
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <article className="mx-auto max-w-4xl rounded-md border border-line bg-panel p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow text-amber">
            MINDPRINT · Executive meeting brief
          </div>
          <h2 className="mt-1 font-display text-3xl font-light">
            {mp.subject.name}
          </h2>
          <div className="text-sm text-fg-muted">
            {[mp.subject.role, mp.subject.company].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="text-right">
          <ConfidenceBadge score={m.overall.score} />
          <div className="mt-1 font-mono text-[10px] text-fg-dim">
            {m.evidenceCount} signals · scanned{" "}
            {mp.updatedAt.slice(0, 16).replace("T", " ")} UTC
          </div>
          {mp.demo && (
            <div className="mt-1">
              <DemoBadge />
            </div>
          )}
        </div>
      </div>
      <div className="amber-rule my-5" />
      <div className="eyebrow mb-2">
        {b.sources.length
          ? "30-second read"
          : "Confirm the professional context"}
      </div>
      {b.sources.length ? (
        <div className="space-y-3">
          {b.sources.map((r) => (
            <div
              key={r.id}
              className="border-l-2 border-amber pl-3 text-sm [overflow-wrap:anywhere]"
            >
              <p>
                {r.id.startsWith("passage:") ? "“" + r.detail + "”" : r.detail}
              </p>
              {r.url ? (
                <a
                  href={r.url}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="text-xs text-amber underline"
                >
                  {r.sourceName}
                </a>
              ) : (
                <span className="text-xs text-fg-muted">{r.sourceName}</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm">
          Ask {mp.subject.name} for a recent example of their work. Add a source
          to build a more specific brief.
        </p>
      )}
      <div className="mt-5 rounded-md border border-amber/40 bg-gradient-to-r from-amber/10 to-sky-400/10 p-4">
        <div className="eyebrow text-amber">Opening question</div>
        <p className="mt-2 text-lg">{b.opening}</p>
      </div>
      {b.sources.length > 0 && (
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Block t="Follow up" items={b.askThem} tone="text-sky-300" />
          <Block t="Examples to bring" items={b.proof} tone="text-amber" />
        </div>
      )}
      <div className="mt-5 border-t border-line pt-4">
        <div className="eyebrow mb-2">Next step</div>
        <p className="text-sm">{b.nextStep}</p>
      </div>
    </article>
  );
}
