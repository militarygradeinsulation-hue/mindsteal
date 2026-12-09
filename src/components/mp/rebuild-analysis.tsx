import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { Mindprint } from "@/lib/mindprint/types";
import { rebuildDossierFromSources } from "@/lib/mindprint/autofill.functions";
import { rebuildInputs, needsRebuild } from "@/lib/mindprint/dossier-rebuild";
import { getState, setState } from "@/lib/mindprint/store";
import { ownerObservationsText, withOwnerObservations } from "@/lib/mindprint/learning";
import { btnGhost } from "@/components/mp/kit";
import { cn } from "@/lib/utils";

export function useRebuildAnalysis() {
  const rebuild = useServerFn(rebuildDossierFromSources);
  return async (id: string): Promise<boolean> => {
    const stored = getState().mindprints.find(m => m.id === id);
    if (!stored) return false;
    // Feed the owner's logged outcomes and notes back in as first-party evidence.
    const notes = getState().notes.filter(n => n.mindprintId === id);
    const observed = ownerObservationsText(stored, notes);
    const mp = withOwnerObservations(stored, observed);
    const sources = rebuildInputs(mp);
    if (!sources.length) { toast.error("No saved source text to analyze. Run Update public sources first."); return false; }
    const r = await rebuild({ data: { name: mp.subject.name, linkedinUrl: mp.subject.linkedinUrl ?? "", sources } });
    if (!r.ok || !r.dossier) { toast.error(r.error ?? "Analysis did not complete."); return false; }
    // Replace: the old dossier may have been written from a namesake's pages.
    setState(s => ({ ...s, mindprints: s.mindprints.map(m => m.id === id ? { ...withOwnerObservations(m, observed), dossier: r.dossier, updatedAt: new Date().toISOString() } : m) }));
    return true;
  };
}

/** One AI call on saved text. No search or scraping credits. */
export function RebuildAnalysisButton({ mp }: { mp: Mindprint }) {
  const run = useRebuildAnalysis();
  const [busy, setBusy] = useState(false);
  if (mp.demo || !rebuildInputs(mp).length) return null;
  return <button type="button" disabled={busy} title="Re-analyze saved sources. No new searches or page reads."
    className={cn(btnGhost, "justify-center", needsRebuild(mp) && "border-amber text-amber")}
    onClick={async () => { setBusy(true); try { if (await run(mp.id)) toast.success("Analysis rebuilt from saved sources."); } finally { setBusy(false); } }}>
    {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Sparkles className="h-4 w-4 shrink-0" />}Rebuild analysis
  </button>;
}
