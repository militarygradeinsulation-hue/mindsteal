import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PersonAssistant } from "./person-assistant";
import { createCouncilWorkspace } from "@/lib/mindprint/council-workspace";
import type { Mindprint } from "@/lib/mindprint/types";

export function CouncilWorkspace() {
  const [room, setRoom] = useState<Mindprint | null>(null);
  useEffect(() => {
    // A fresh ID prevents generic-room local history from crossing workspace owners.
    // This container is never added to the saved profile library or passed off as evidence.
    setRoom(createCouncilWorkspace("council_" + crypto.randomUUID()));
  }, []);

  return <div className="min-w-0 space-y-4" data-testid="intelligence-council-workspace">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-xs uppercase tracking-widest text-amber">MINDPRINT / Brainstorm</p>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold text-foreground"><Users className="size-6 shrink-0 text-amber" />Intelligence Council</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-fg-muted">Choose up to five AI specialists or people from your saved Mindprints. Describe your idea in the chat. No report needs to be open.</p>
      </div>
      <Link to="/scan" className="shrink-0 border border-line px-3 py-2 text-xs text-amber hover:border-amber">Scan another person</Link>
    </div>
    <p className="text-xs leading-5 text-fg-muted">Joseph is the default thinking lens. Real-person perspectives are evidence-based simulations, not those people's participation, private thoughts or endorsement.</p>
    <div className="h-[calc(100dvh-270px)] min-h-[520px] min-w-0 sm:min-h-[560px]">
      {room ? <PersonAssistant key={room.id} mp={room} embedded defaultCouncil allowSubjectLens={false} />
        : <div role="status" className="p-6 text-sm text-fg-muted">Opening Intelligence Council...</div>}
    </div>
    <p className="text-[11px] text-fg-dim">This page starts a fresh brainstorming room when opened. Saved-person chat history remains available in each person's Ask MINDPRINT panel.</p>
  </div>;
}
