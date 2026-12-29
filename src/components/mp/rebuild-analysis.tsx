import { factualDossier } from "@/lib/mindprint/professional-facts";
import { mergeDossierBackground } from "@/lib/mindprint/dossier-merge";
import { personalityColor } from "@/lib/mindprint/style-profile";
import { getSyncedVaultOwner } from "@/lib/mindprint/store";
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
    const owner = getSyncedVaultOwner();
    const stored = getState().mindprints.find(m => m.id === id);
    if (!stored) return false;
    // Feed the owner's logged outcomes and notes back in as first-party evidence.
    const notes = getState().notes.filter(n => n.mindprintId === id);
    const observed = ownerObservationsText(stored, notes);
    const mp = withOwnerObservations(stored, observed);
    const sources = rebuildInputs(mp);
    if (!sources.length) { toast.info("No verified passages available for a full rebuild yet."); return false; }
    const r = await rebuild({ data: { name: mp.subject.name, linkedinUrl: mp.subject.linkedinUrl ?? "", sources } }).catch(() => null);
    if (owner !== getSyncedVaultOwner() || getState().mindprints.find(m=>m.id===id) !== stored) {
      toast.info("Profile changed during analysis. The newer record was preserved.");
      return false;
    }
    if (!r?.ok || !r.dossier) {
      // Keep prior cited insights and recover only literal, source-backed fields.
      const recovered = factualDossier(rebuildInputs(stored));
      const color = personalityColor(stored);
      if (recovered) {
        const dossier = mergeDossierBackground(stored.dossier,recovered,
          {previousSubject:stored.subject,incomingSubject:stored.subject});
        setState(s=>({...s,mindprints:s.mindprints.map(m=>m===stored
          ? {...m,dossier,updatedAt:new Date().toISOString()} : m)}));
      }
      toast.info("Full analysis unavailable. Saved evidence preserved.", {
        description: [recovered ? "Recovered career or education details." : "",
          color ? "Communication estimate available from saved writing." : "",
          r?.error && !r.error.includes("did not complete") ? r.error : ""].filter(Boolean).join(" "),
      });
      return false;
    }
    const dossier = r.dossier;
    setState(s => ({ ...s, mindprints: s.mindprints.map(m => m === stored ? { ...withOwnerObservations(m, observed), dossier, updatedAt: new Date().toISOString() } : m) }));
    return true;
  };
}

/** One AI call on saved text. No search or scraping credits. */
export function RebuildAnalysisButton({ mp }: { mp: Mindprint }) {
  const run = useRebuildAnalysis();
  const [busy, setBusy] = useState(false);
  if (mp.demo || !rebuildInputs(mp).length) return null;
  return <button type="button" disabled={busy} title="Rebuild the saved analysis in English. Original source evidence is preserved; no new searches or page reads."
    className={cn(btnGhost, "justify-center", needsRebuild(mp) && "border-amber text-amber")}
    onClick={async () => { setBusy(true); try { if (await run(mp.id)) toast.success("Analysis rebuilt in English from saved sources."); } finally { setBusy(false); } }}>
    {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Sparkles className="h-4 w-4 shrink-0" />}Rebuild in English
  </button>;
}
