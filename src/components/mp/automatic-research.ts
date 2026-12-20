import { useEffect, useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import { discoverVoice } from "@/lib/mindprint/voice-research.functions";
import { fillProfessionalFields, publicVoiceTarget } from "@/lib/mindprint/voice-plan";
import { getState, getSyncedVaultOwner, setState, uid, useCloudSyncStatus } from "@/lib/mindprint/store";
import { mergeResearchSources } from "@/lib/mindprint/source-refresh";
import { SCORING } from "@/lib/mindprint/scoring";
import { factualDossier } from "@/lib/mindprint/professional-facts";
import { mergeDossierBackground } from "@/lib/mindprint/dossier-merge";
import type { Mindprint, SourceDocument } from "@/lib/mindprint/types";

let busy = false;
let active: Mindprint | undefined;
const listeners = new Set<() => void>();
function announce(mp?:Mindprint) {
  active = mp;
  listeners.forEach(f => f());
}
function subscribe(f:()=>void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function useSearching(id:string) {
  return useSyncExternalStore(subscribe, () => active?.id === id, () => false);
}

const checked = new Map<string,number>();
function nextCheck(key:string) {
  if (!checked.has(key)) {
    try { checked.set(key,Number(localStorage.getItem(key)) || 0); }
    catch { checked.set(key,0); }
  }
  return checked.get(key)!;
}
function snooze(key:string,hours:number) {
  const until = Date.now() + hours * 3600000;
  checked.set(key,until);
  try { localStorage.setItem(key,String(until)); } catch { /* in-memory cooldown */ }
}

// Run only on the signed-in library, profile or original report. One request at
// a time. Never open a paid lane or upload notes, excerpts or the full vault.
export function useAutomaticResearch(focus?:string, library=false) {
  const {phase} = useCloudSyncStatus();
  const lookup = useServerFn(discoverVoice);
  useEffect(() => {
    if ((!focus && !library) || phase !== "saved") return;
    const owner = getSyncedVaultOwner();
    if (!owner) return;
    let stopped = false;
    let timer:ReturnType<typeof setTimeout>;
    async function tick() {
      if (stopped || getSyncedVaultOwner() !== owner) return;
      if (busy || document.hidden || !navigator.onLine) {
        timer = setTimeout(tick,3000);
        return;
      }
      const all = getState().mindprints;
      const rows = focus ? all.filter(m=>m.id===focus) : all;
      const patches = new Map<Mindprint,Mindprint>();
      let pending:Mindprint | undefined;
      for (const mp of rows) {
        if (mp.demo) continue;
        const filled = fillProfessionalFields(mp);
        if (filled !== mp) patches.set(mp,filled);
        const key = "mp-voice-v1:" + owner + ":" + mp.id;
        if (!pending && nextCheck(key) <= Date.now() && publicVoiceTarget(filled)) pending = filled;
      }
      if (patches.size) {
        setState(s=>({...s,mindprints:s.mindprints.map(m=>patches.has(m)
          ? {...patches.get(m)!,updatedAt:new Date().toISOString()} : m)}));
        return; // resumes after the vault confirms the update
      }
      if (!pending) {
        timer = setTimeout(tick, 300000);
        return;
      }
      const mp = pending;
      const key = "mp-voice-v1:" + owner + ":" + mp.id;
      const target = publicVoiceTarget(mp)!;
      busy = true;
      announce(mp);
      try {
        const found = await lookup({data:target});
        const current = getState().mindprints.find(m=>m.id===mp.id);
        if (getSyncedVaultOwner() !== owner || !current || current.sources !== mp.sources ||
            JSON.stringify(publicVoiceTarget(current)) !== JSON.stringify(target)) return;
        if (!found?.length) { snooze(key,found ? 24 : 1); return; }
        const date = new Date().toISOString();
        const incoming = found.map((doc):SourceDocument => {
          const type = doc.kind === "linkedin" ? "linkedin_manual" : doc.kind;
          return {id:uid("src"), type, url:doc.url, text:doc.text, date,
            name:doc.title.slice(0,170), observationType:"observed", reliability:SCORING.sourceReliability[type]};
        });
        const merged = mergeResearchSources(current.sources,current.evidence,incoming);
        if (merged.added || merged.refreshed) {
          const dossier = mergeDossierBackground(current.dossier,factualDossier(found),
            {previousSubject:current.subject,incomingSubject:current.subject});
          setState(s=>({...s,mindprints:s.mindprints.map(m=>m===current
            ? {...m,sources:merged.sources,evidence:merged.evidence,dossier,updatedAt:date} : m)}));
        }
        snooze(key,24);
      } catch {
        snooze(key,1);
      } finally {
        busy = false;
        announce();
        if (!stopped) timer = setTimeout(tick,15000);
      }
    }
    timer = setTimeout(tick,focus ? 500 : 2500);
    return () => { stopped=true; clearTimeout(timer); };
  },[phase,focus,library,lookup]);
}
