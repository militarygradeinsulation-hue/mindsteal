import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Users, BookOpen } from "lucide-react";
import { PersonAssistant } from "./person-assistant";
import { createCouncilWorkspace } from "@/lib/mindprint/council-workspace";
import { useStore } from "@/lib/mindprint/store";
import type { Mindprint } from "@/lib/mindprint/types";

export function CouncilWorkspace({ initialPersonId }: {initialPersonId?: string} = {}) {
  const selected = useStore(s => s.mindprints.find(p => !p.demo && p.id === initialPersonId));
  const [room, setRoom] = useState<Mindprint | null>(null);
  useEffect(() => {
    // A fresh ID prevents generic-room local history from crossing workspace owners.
    // This container is never added to the saved profile library or passed off as evidence.
    setRoom(createCouncilWorkspace("council_" + crypto.randomUUID()));
  }, []);

  return <div className="min-w-0 space-y-3" data-testid="intelligence-council-workspace">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="flex min-w-0 items-center gap-2 text-lg font-semibold text-foreground sm:text-2xl"><Users className="size-5 shrink-0 text-amber" />Intelligence Council</h1>
      <Link to="/scan" className="shrink-0 border border-line px-3 py-2 text-xs text-amber hover:border-amber">Scan another person</Link>
    </div>
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-muted"><BookOpen className="size-3.5 text-amber" /><span>Aetheris company context active · services, Golden Report, SaaS portfolio</span><a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer" className="text-amber underline">Reference website</a></div>
    {selected && <p className="text-xs text-amber">Starting perspective: {selected.subject.name} (evidence-based simulation)</p>}
    <div className="h-[calc(100dvh-8rem)] min-h-[min(600px,80dvh)] min-w-0 sm:h-[calc(100dvh-10rem)]" data-testid="council-tall-chat">
      {room ? <PersonAssistant key={room.id + ":" + (selected?.id ?? "")} mp={room} embedded defaultCouncil allowSubjectLens={false} initialCouncilPersonId={selected?.id} />
        : <div role="status" className="p-6 text-sm text-fg-muted">Opening Intelligence Council...</div>}
    </div>
    <details className="text-xs leading-5 text-fg-muted">
      <summary className="cursor-pointer py-1 text-amber">About this council</summary>
      <p className="mt-2">Choose up to five AI specialists or people from your saved Mindprints using Edit members. Describe your idea in the chat. No report needs to be open. Joseph is the default thinking lens. Real-person perspectives are evidence-based simulations, not those people's participation, private thoughts or endorsement.</p>
      <p className="mt-2 text-[11px] text-fg-dim">This page starts a fresh brainstorming room when opened. Saved-person chat history remains available in each person's Ask MINDPRINT panel.</p>
    </details>
  </div>;
}
