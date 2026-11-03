import { MessageResponse } from "@/components/ai-elements/message";

import { splitCouncilSpeakers } from "@/lib/mindprint/council-speaker-parser";
import { COUNCIL_ROLES } from "@/lib/mindprint/council-roles";

export function CouncilSpeakerResponse({ text }: { text: string }) {
  const parts = splitCouncilSpeakers(text);
  if (!parts.length) return <MessageResponse className="text-base leading-7 [overflow-wrap:anywhere]">{text}</MessageResponse>;
  const first = text.indexOf("### ");
  return <div className="space-y-4" data-testid="council-speaker-turns">
    {first > 0 && <MessageResponse className="text-base leading-7">{text.slice(0, first)}</MessageResponse>}
    {parts.map((part, index) => <section key={index} aria-label={part.speaker + (part.kind === "specialist" ? " simulated expert" : " council synthesis")}
      className={"min-w-0 rounded-lg border p-3 sm:p-4 " + (part.kind === "summary" ? "border-amber/60 bg-amber/5" : "border-line bg-panel-2/60")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-amber/40 bg-panel font-mono text-xs font-semibold text-amber">{part.kind === "summary" ? "Σ" : part.speaker.split(/\s+/).slice(0, 2).map(s => s[0]).join("").toUpperCase()}</span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground">{part.speaker}</div>
          <div className="text-[10px] uppercase tracking-wider text-fg-muted">{part.kind === "specialist" ? part.speaker.includes("saved Mindprint simulation") ? "Saved profile evidence · AI simulation, not their participation" : "AI expert perspective · not a real participant" : "Collective recommendation"}</div>
          {COUNCIL_ROLES.some(role => role.title === part.speaker) && <div className="text-[11px] text-fg-muted">{COUNCIL_ROLES.find(role => role.title === part.speaker)?.focus}</div>}
        </div>
      </div>
      <MessageResponse className="text-base leading-7 [overflow-wrap:anywhere]">{part.content || "…"}</MessageResponse>
    </section>)}
  </div>;
}
