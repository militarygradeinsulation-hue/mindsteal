import { useAutomaticResearch } from "@/components/mp/automatic-research";
import { PersonalityColor } from "@/components/mp/style-card";
import { mergedTrailDecisions } from "@/lib/mindprint/trail-notes";
import { ProfileTools } from "@/components/mp/profile-tools";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { findLinkedInPhoto } from "@/lib/mindprint/photo.functions";
import { toast } from "sonner";
import { Star, Pin, Merge, Trash2, ImagePlus, Loader2, X, FileText, RefreshCw } from "lucide-react";
import { useRescanMindprint } from "@/components/mp/use-rescan";
import { ConfidenceBadge, DemoBadge, Empty, PageHeader, PersonLink, btnGhost, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { SubjectAvatar } from "@/components/mp/avatar";
import { getState, audit, setState, useStore, saveResumeDraft } from "@/lib/mindprint/store";
import { cn } from "@/lib/utils";
import { useRebuildAnalysis } from "@/components/mp/rebuild-analysis";
import { needsRebuild } from "@/lib/mindprint/dossier-rebuild";
import { CalibrationPanel } from "@/components/mp/calibration-panel";

export const Route = createFileRoute("/_app/mindprints/")({
  head: () => ({
    meta: [
      { title: "Mindprints — MINDPRINT" },
      { name: "description", content: "All saved Mindprints with folders, tags, favorites and merge controls." },
      { property: "og:title", content: "Mindprints library" },
      { property: "og:description", content: "Browse, organize and merge evidence-backed professional behavioral models." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: List,
});

function List() {
  useAutomaticResearch(undefined,true);
  const all = useAllModels();
  const folders = useStore((s) => s.folders);
  const workspaces = useStore((s) => s.companyWorkspaces);
  const goldenAttachments = useMemo(() => {
    const reportIds = new Set<string>();
    const personIds = new Set<string>();
    for (const workspace of workspaces ?? []) {
      if (workspace.deletedAt) continue;
      for (const report of workspace.goldenReports ?? []) {
        if (report.deletedAt) continue;
        reportIds.add(report.id);
        for (const id of report.matchedMindprintIds ?? []) personIds.add(id);
      }
    }
    return { reportIds, personIds };
  }, [workspaces]);
  const [q, setQ] = useState(""); const [folder, setFolder] = useState("all"); const [tag, setTag] = useState(""); const [favOnly, setFavOnly] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState("newest");
  const [photoProgress, setPhotoProgress] = useState({ done: 0, total: 0 });
  const stopPortraits = useRef(false);
  const lookupPhoto = useServerFn(findLinkedInPhoto);
  const attemptedPortraits = useRef(new Set<string>());
  const portraitSearchRunning = useRef(false);
  const [findingPortraits, setFindingPortraits] = useState(false);
  const fillMissingPortraits = useCallback(async (refresh = false) => {
    if (portraitSearchRunning.current) return;
    const candidates = all.map(({ mp }) => mp).filter(mp =>
      !mp.demo && !mp.subject.photoOptOut && !!mp.subject.linkedinUrl &&
      (!mp.subject.photoUrl || (refresh && mp.subject.photoSource === "linkedin_public")) &&
      (refresh || !attemptedPortraits.current.has(mp.id)));
    if (!candidates.length) {
      if (refresh) toast.info("No missing or refreshable LinkedIn photos.");
      return;
    }
    portraitSearchRunning.current = true;
    stopPortraits.current = false;
    setPhotoProgress({ done: 0, total: candidates.length });
    setFindingPortraits(true);
    let added = 0;
    // Small batches keep the free exact-profile metadata lookups courteous and
    // avoid a burst of requests when the owner has many saved scans.
    try {
      for (let i = 0; i < candidates.length; i += 3) {
        if (stopPortraits.current) break;
        const batch = await Promise.all(candidates.slice(i, i + 3).map(async mp => {
          attemptedPortraits.current.add(mp.id);
          try {
            const response = await lookupPhoto({ data: { url: mp.subject.linkedinUrl! } });
            return response.ok ? { id: mp.id, photoUrl: response.photoUrl } : null;
          } catch { return null; }
        }));
        const found = batch.filter((item): item is { id: string; photoUrl: string } => item !== null);
        setPhotoProgress({ done: Math.min(i + 3, candidates.length), total: candidates.length });
        if (!found.length) continue;
        const photos = new Map(found.map(item => [item.id, item.photoUrl]));
        setState(state => ({ ...state, mindprints: state.mindprints.map(mp => {
          const replacement = photos.get(mp.id);
          // Never replace analyst uploads or photos added elsewhere in the meantime.
          if (!replacement || mp.subject.photoSource === "uploaded" ||
            (mp.subject.photoUrl && mp.subject.photoSource !== "linkedin_public")) return mp;
          return { ...mp, subject: { ...mp.subject, photoUrl: replacement, photoSource: "linkedin_public" } };
        }) }));
        added += found.length;
      }
      if (stopPortraits.current) toast.info(`Photo search stopped. Found ${added} photo(s) so far.`);
      else if (refresh) toast.success(added ? `Updated ${added} public face photo(s).` : "No additional public face photos were exposed. You can upload photos for these people.");
      else if (added) toast.success(`Found ${added} missing Mindprint face photo(s).`);
    } finally {
      portraitSearchRunning.current = false;
      setFindingPortraits(false);
    }
  }, [all, lookupPhoto]);

  // Do not launch unbounded network scans merely because the library rendered.
  // The owner starts a photo search explicitly and can stop it between batches.

  const tags = Array.from(new Set(all.flatMap((x) => x.mp.tags)));
  const rows = useMemo(() => all.filter(({ mp }) =>
    (!q || `${mp.subject.name} ${mp.subject.company} ${mp.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) &&
    (folder === "all" || mp.folder === folder) && (!tag || mp.tags.includes(tag)) && (!favOnly || mp.favorite)).sort((a,b) => {
      const byName = () => a.mp.subject.name.localeCompare(b.mp.subject.name);
      const createdA = Date.parse(a.mp.createdAt || "") || 0;
      const createdB = Date.parse(b.mp.createdAt || "") || 0;
      const updatedA = Date.parse(a.mp.updatedAt || a.mp.createdAt || "") || 0;
      const updatedB = Date.parse(b.mp.updatedAt || b.mp.createdAt || "") || 0;
      switch (sortBy) {
        case "oldest": return createdA - createdB || byName();
        case "updated": return updatedB - updatedA || byName();
        case "name_asc": return byName();
        case "name_desc": return -byName();
        case "confidence": return b.m.overall.score - a.m.overall.score || byName();
        default: return createdB - createdA || byName();
      }
    }), [all, q, folder, tag, favOnly, sortBy]);

  const { rescan, busy: rescanning } = useRescanMindprint();
  const toggle = (id: string, key: "favorite" | "pinned") => setState((s) => ({ ...s, mindprints: s.mindprints.map((m) => m.id === id ? { ...m, [key]: !m[key] } : m) }));
  const merge = () => {
    const [keep, ...rest] = sel;
    const selected = getState().mindprints.filter(m => sel.includes(m.id));
    if(getState().trailNotes?.some(n=>rest.includes(n.mindprintId)&&n.reflection&&!n.deleted)){toast.error("Keep the profile with private self-reflections as the first selected profile. Self-reflections cannot be moved to a different identity.");return;}
    const decisionCases = mergedTrailDecisions(selected);
    if (selected.length !== sel.length || !decisionCases) {
      toast.error("Could not safely combine these records. Check for conflicting decisions or more than 100 cases. Both profiles are unchanged.");
      return;
    }
    setState((s) => {
      const others = s.mindprints.filter((m) => rest.includes(m.id));
      return { ...s, trailNotes:s.trailNotes?.map(n=>rest.includes(n.mindprintId)?{...n,mindprintId:keep}:n), mindprints: s.mindprints.filter((m) => !rest.includes(m.id)).map((m) => m.id === keep ? { ...m, decisionCases, updatedAt: new Date().toISOString(), sources: [...m.sources, ...others.flatMap((o) => o.sources)], evidence: [...m.evidence, ...others.flatMap((o) => o.evidence)], tags: Array.from(new Set([...m.tags, ...others.flatMap((o) => o.tags)])) } : m) };
    });
    audit("Merged Mindprints", keep); toast.success("Merged. Sources and evidence combined; the first selected subject was kept."); setSel([]);
  };
  const del = () => { if (!confirm(`Delete ${sel.length} Mindprint(s) and all underlying source data?`)) return; setState((s) => ({ ...s, mindprints: s.mindprints.filter((m) => !sel.includes(m.id)), trailNotes:s.trailNotes?.filter(n=>!sel.includes(n.mindprintId)), notes: s.notes.filter((n) => !sel.includes(n.mindprintId)) })); audit("Deleted Mindprints", sel.join(", ")); setSel([]); toast.success("Deleted with underlying source data."); };

  const rebuildOne = useRebuildAnalysis();
  const [rebuilding, setRebuilding] = useState<{ done: number; total: number } | null>(null);
  const stopRebuild = useRef(false);
  const weak = useMemo(() => all.filter(({ mp }) => needsRebuild(mp)).map(({ mp }) => mp.id), [all]);
  // Sequential and stoppable: one AI call per profile, no search or scraping credits.
  const rebuildWeak = async () => {
    stopRebuild.current = false;
    setRebuilding({ done: 0, total: weak.length });
    let ok = 0;
    for (const [i, id] of weak.entries()) {
      if (stopRebuild.current) break;
      if (await rebuildOne(id).catch(() => false)) ok++;
      setRebuilding({ done: i + 1, total: weak.length });
    }
    setRebuilding(null);
    toast.success(`Rebuilt the analysis for ${ok} profile(s).`);
  };

  return (
    <div>
      <PageHeader eyebrow="Library" title="Mindprints" actions={<div className="flex flex-wrap gap-2">
        {!!weak.length && (rebuilding
          ? <button type="button" className={btnGhost} onClick={() => { stopRebuild.current = true; }}><Loader2 className="h-4 w-4 animate-spin" />Rebuilding {rebuilding.done}/{rebuilding.total} · Stop</button>
          : <button type="button" className={btnGhost} title="Re-analyze saved sources for profiles with no cited hypotheses. No new searches or page reads." onClick={() => void rebuildWeak()}>Rebuild {weak.length} thin {weak.length === 1 ? "analysis" : "analyses"}</button>)}
        <Link to="/scan" className={btnPrimary}>New Mindprint</Link></div>} />
      <CalibrationPanel mindprints={all.map(({ mp }) => mp)} />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className={cn(inputCls, "max-w-xs")} placeholder="Filter by name, company, tag" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={cn(inputCls, "w-auto")} value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder"><option value="all">All folders</option>{folders.map((f) => <option key={f}>{f}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag"><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={sortBy} onChange={e => setSortBy(e.target.value)} aria-label="Sort Mindprint reports"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="updated">Recently updated</option><option value="name_asc">Name A to Z</option><option value="name_desc">Name Z to A</option><option value="confidence">Highest confidence</option></select>
        <button className={cn(btnGhost, favOnly && "border-amber text-amber")} onClick={() => setFavOnly(!favOnly)}><Star className="h-4 w-4" />Favorites</button>
        <button className={btnGhost} type="button" disabled={findingPortraits} onClick={() => void fillMissingPortraits(true)} title="Look up exact public LinkedIn photos for missing or expired thumbnails; uploaded portraits are preserved">{findingPortraits ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{findingPortraits ? `Finding photos ${photoProgress.done}/${photoProgress.total}` : "Find / refresh face photos"}</button>
        {findingPortraits && <button type="button" className={btnGhost} onClick={() => { stopPortraits.current = true; }}><X className="h-4 w-4" />Stop photo search</button>}
        {sel.length >= 2 && <button className={btnGhost} onClick={merge}><Merge className="h-4 w-4" />Merge {sel.length}</button>}
        {sel.length >= 2 && sel.length <= 4 && <Link to="/compare" search={{ ids: sel.join(",") }} className={btnGhost}>Compare {sel.length}</Link>}
        {sel.length >= 1 && <button className={cn(btnGhost, "text-danger")} onClick={del}><Trash2 className="h-4 w-4" />Delete</button>}
      </div>
      {!rows.length ? <Empty title="No Mindprints match">Adjust filters or create a new scan.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ mp, m }) => (
            <div key={mp.id} className={cn("mp-person-card relative min-w-0 rounded-md border bg-panel/80 p-4", sel.includes(mp.id) ? "border-amber" : "border-line")}>
              <div className="flex items-start gap-3">
                <input type="checkbox" aria-label={`Select ${mp.subject.name}`} className="mt-1 accent-[var(--amber)]" checked={sel.includes(mp.id)} onChange={() => setSel((s) => s.includes(mp.id) ? s.filter((x) => x !== mp.id) : [...s, mp.id])} />
                <SubjectAvatar subject={mp.subject} />
                <div className="min-w-0 flex-1"><PersonLink mp={mp} /><PersonalityColor mp={mp} compact /><div className="truncate text-xs text-fg-dim">{mp.subject.role} · {mp.subject.company}</div></div>
                <button aria-label="Favorite" onClick={() => toggle(mp.id, "favorite")}><Star className={cn("h-4 w-4", mp.favorite ? "fill-amber text-amber" : "text-fg-dim")} /></button>
                <button aria-label="Pin" onClick={() => toggle(mp.id, "pinned")}><Pin className={cn("h-4 w-4", mp.pinned ? "text-amber" : "text-fg-dim")} /></button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ConfidenceBadge score={m.overall.score} />
                <span className="font-mono text-[11px] text-fg-dim">{m.evidenceCount} signals · {m.sourceTypes.length} source types</span>
                {mp.demo && <DemoBadge />}
              </div>
              <div className="mt-3 flex flex-wrap gap-2"><ProfileTools mp={mp} readContext={getState} saveResume={saveResumeDraft} />
                {!mp.demo && <button type="button" className={btnGhost} disabled={rescanning.has(mp.id)} onClick={() => void rescan(mp)}
                  aria-label={"Rescan the web for " + mp.subject.name} title="Search public sources again and update this Mindprint">
                  {rescanning.has(mp.id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  {rescanning.has(mp.id) ? "Rescanning…" : "Rescan web"}
                </button>}</div>
              <div className="mt-3 flex min-h-9 flex-wrap content-start gap-1 pr-12">{mp.folder && <span className="rounded-sm bg-panel-3 px-1.5 py-0.5 text-[11px]">{mp.folder}</span>}{mp.tags.map((t) => <span key={t} className="rounded-sm border border-line px-1.5 py-0.5 text-[11px] text-fg-muted">#{t}</span>)}</div>
              {(mp.attachedGoldenReports?.some(report => !report.deletedAt) || goldenAttachments.personIds.has(mp.id) || mp.goldenReportIds?.some(id => goldenAttachments.reportIds.has(id))) && (
                <span role="img" aria-label="Golden Report attached" title="Golden Report attached"
                  className="absolute bottom-4 right-4 flex h-9 w-9 items-center justify-center rounded-md border"
                  style={{ color: "#CC5500", borderColor: "#CC550066", backgroundColor: "#CC550014" }}>
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
