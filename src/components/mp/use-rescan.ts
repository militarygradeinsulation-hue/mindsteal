import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import type { Mindprint, SourceType } from "@/lib/mindprint/types";
import { buildModel, snapshotOf } from "@/lib/mindprint/model";
import { mergeResearchSources } from "@/lib/mindprint/source-refresh";
import { mergeDossierBackground, sameDossierSubject } from "@/lib/mindprint/dossier-merge";
import { researchProviderNotices } from "@/lib/mindprint/public-research-notices";
import { ADAPTERS } from "@/lib/mindprint/adapters";
import { autoResearchPerson } from "@/lib/mindprint/autofill.functions";
import { mergeCompetitiveLandscape } from "@/lib/mindprint/competitor-merge";
import { audit, setState, uid } from "@/lib/mindprint/store";

const update = (id: string, fn: (m: Mindprint) => Mindprint) =>
  setState(s => ({ ...s, mindprints: s.mindprints.map(m => (m.id === id ? fn(m) : m)) }));

/** The profile page's "Refresh research", without the optional topic request,
 * so a saved Mindprint can be rescanned from its library tile. */
export function useRescanMindprint() {
  const research = useServerFn(autoResearchPerson);
  const [busy, setBusy] = useState<Set<string>>(() => new Set());
  const rescan = useCallback(async (mp: Mindprint) => {
    if (mp.demo || busy.has(mp.id)) return;
    if (!mp.subject.name || mp.subject.name.trim().split(/\s+/).length < 2) {
      toast.error("Add a full name so Mindprint can identify public sources accurately.");
      return;
    }
    setBusy(s => new Set(s).add(mp.id));
    try {
      const result = await research({ data: {
        url: mp.subject.linkedinUrl || "",
        name: mp.subject.name,
        company: mp.subject.company === "Company not provided" ? "" : mp.subject.company,
        forceRefresh: true,
        savedPreviews: mp.sources
          .filter(source => source.observationType === "observed" && source.name.startsWith("Search result corroboration:") && !!source.url)
          .slice(0, 8).map(source => ({ url: source.url!, title: source.name, excerpt: source.text.slice(0, 480) })),
      } });
      const providerNotice = researchProviderNotices(result, { includeProvider: true }).join(" ");
      if (!result.ok) { toast.error(mp.subject.name + ": " + (result.error || "Automatic research is unavailable."), { description: providerNotice || undefined }); return; }
      const extracted = result.sources.flatMap(source =>
        ADAPTERS[6].ingest({
          text: source.excerpts.join("\n\n"), name: source.title.slice(0, 120), url: source.url,
          type: (source.kind === "linkedin" ? "linkedin_manual" : source.kind) as SourceType,
          observationType: "observed",
        }, { connected: new Set<string>() }).documents);
      let added = 0, refreshed = 0, targetChanged = false;
      update(mp.id, current => {
        if (!sameDossierSubject(current.subject, mp.subject)) { targetChanged = true; return current; }
        const merged = mergeResearchSources(current.sources, current.evidence, extracted);
        added = merged.added; refreshed = merged.refreshed;
        const landscape = mergeCompetitiveLandscape(current.competitiveLandscape, result.competitiveLandscape, current.subject.company);
        if (!added && !refreshed && !result.dossier &&
          landscape?.competitors.length === (current.competitiveLandscape?.competitors.length ?? 0) &&
          !result.graphEvidence?.facts.length) return current;
        return {
          ...current,
          sources: merged.sources,
          evidence: merged.evidence,
          researchGraph: result.graphEvidence ?? current.researchGraph,
          dossier: mergeDossierBackground(current.dossier, result.dossier, { previousSubject: current.subject, incomingSubject: mp.subject }),
          competitiveLandscape: landscape,
          updatedAt: new Date().toISOString(),
          snapshots: [...current.snapshots, { id: uid("snap"), date: current.updatedAt, ...snapshotOf(current, buildModel(current)) }],
        };
      });
      if (targetChanged) { toast.info(mp.subject.name + " changed during research. Run it again."); return; }
      if (!added && !refreshed && !result.dossier && !result.graphEvidence?.facts.length) {
        toast.info(mp.subject.name + ": no new attributable source text found. Nothing was changed.", { description: providerNotice || undefined });
        return;
      }
      audit("Automatically researched saved Mindprint", mp.subject.name);
      toast.success(mp.subject.name + ": " + added + " new source(s), " + refreshed + " refreshed.", { description: providerNotice || undefined });
    } catch {
      toast.error(mp.subject.name + ": could not complete public research. Existing evidence is unchanged.");
    } finally {
      setBusy(s => { const n = new Set(s); n.delete(mp.id); return n; });
    }
  }, [research, busy]);
  return { rescan, busy };
}
