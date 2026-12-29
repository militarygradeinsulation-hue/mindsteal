import { EnglishEvidenceProvider, EnglishEvidenceText } from "@/components/mp/english-evidence";
import { useAutomaticResearch } from "@/components/mp/automatic-research";
import { PersonalityColor } from "@/components/mp/style-card";
import { MindSpace } from "@/components/mp/mind-space";
import { LifeTrail } from "@/components/mp/life-trail";
import { StyleCard } from "@/components/mp/style-card";
import { InteractionLedger } from "@/components/mp/interaction-ledger";
import { mergeTrailNotes } from "@/lib/mindprint/trail-notes";
import { ProfileTools } from "@/components/mp/profile-tools";
import { BrainCodePanel } from "@/components/mp/brain-code-panel";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { RefreshCw, FileText, Maximize2, Minimize2, FileQuestion, MessageSquareText, Theater, CalendarCheck, Share2, Upload, ShieldQuestion, Trash2, Send, ImageIcon, Loader2, X, Brain } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ConfidenceBadge, DemoBadge, Empty, EvidenceCard, Panel, Stat, WhyButton, btnGhost, btnPrimary, inputCls, useMindprint } from "@/components/mp/kit";
import * as M from "@/components/mp/modules";
import { DossierView } from "@/components/mp/dossier-view";
import { ResearchGraphPanel } from "@/components/mp/research-graph-panel";
import { normalizeLinkedIn } from "@/lib/mindprint/public-report";
import { CompetitiveLandscapePanel } from "@/components/mp/competitive-landscape-panel";
import { PersonAssistant, type PersonConversationRequest } from "@/components/mp/person-assistant";
import { IntentWorkspace } from "@/components/mp/intent-workspace";
import { InvestigationDesk } from "@/components/mp/investigation-desk";
import { IntelligenceView } from "@/components/mp/intelligence-view";
import type { WorkspaceAction } from "@/lib/mindprint/intent-workspace";
import { getPersonGoldenReportLinks } from "@/lib/mindprint/person-golden-reports";
import { SubjectAvatar, PhotoCredit } from "@/components/mp/avatar";
import { askMindprint, goalStrategy, predictQuestions, whyEngine } from "@/lib/mindprint/generators";
import { buildModel, snapshotOf, type Model } from "@/lib/mindprint/model";
import { extractEvidence } from "@/lib/mindprint/extract";
import { mergeResearchSources } from "@/lib/mindprint/source-refresh";
import { mergeDossierBackground, sameDossierSubject } from "@/lib/mindprint/dossier-merge";
import { researchProviderNotices } from "@/lib/mindprint/public-research-notices";
import { optionalRequestedResearch } from "@/lib/mindprint/requested-research";
import { SOURCE_LABEL, ADAPTERS } from "@/lib/mindprint/adapters";
import { autoResearchPerson, researchRequestedPublicTopic } from "@/lib/mindprint/autofill.functions";
import { mergeCompetitiveLandscape } from "@/lib/mindprint/competitor-merge";
import { getState, audit, setState, uid, useStore, saveResumeDraft } from "@/lib/mindprint/store";
import { addReportVersion, type ReportFormat } from "@/lib/mindprint/reports";
import { reportReadinessWarning } from "@/lib/mindprint/report-research-readiness";
import { hasReportValue } from "@/lib/mindprint/facts-only";
import { ResearchReadinessPanel } from "@/components/mp/research-readiness-panel";
import { IdentityPicker } from "@/components/mp/identity-picker";
import { calibration } from "@/lib/mindprint/learning";
import { RebuildAnalysisButton, useRebuildAnalysis } from "@/components/mp/rebuild-analysis";
import { buildPortableMindprintHtml } from "@/lib/mindprint/portable-html";
import { vaultAskReportUrl } from "@/lib/mindprint/report-chat-context";
import { findLinkedInPhoto } from "@/lib/mindprint/photo.functions";
import { processPortrait } from "@/lib/mindprint/portrait";
import { useServerFn } from "@tanstack/react-start";
import { GOALS, type Goal, type Mindprint, type SourceType, type StakeholderRole } from "@/lib/mindprint/types";
import { SCORING } from "@/lib/mindprint/scoring";
import { cn } from "@/lib/utils";
import ChartRadarDither from "@/components/ui/chart-radar-dither";
import { BrainConnectionPathPanel } from "@/components/mp/brain-connection-path-panel";
import { ThinkingGraphPanel } from "@/components/mp/thinking-graph-panel";
import { AetherScrapeResearch } from "@/components/mp/aetherscrape-research";
import { ForensicCasebookPanel } from "@/components/mp/forensic-casebook-panel";
import { PersonGoldenReportConnections, isGoldenReportFile, usePersonGoldenReportUpload } from "@/components/mp/person-golden-report-connections";
import { ReportDocument } from "@/routes/reports.$id";
import { DecisionEvidenceLabPanel } from "@/components/mp/decision-evidence-lab-panel";
import { DetectiveEngagePanel } from "@/components/mp/detective-engage-panel";
import { SellToThemPanel } from "@/components/mp/sell-to-them-panel";
import { MessageIntelligencePanel } from "@/components/mp/message-intelligence-panel";
import { LinkedInConversationPanel } from "@/components/mp/linkedin-conversation-panel";
import { OrganizationalIntelligencePanel } from "@/components/mp/organizational-intelligence-panel";
import { AdaptiveContextPanel } from "@/components/mp/adaptive-context-panel";
import { ExecutiveDecisionIntelligencePanel } from "@/components/mp/executive-decision-intelligence-panel";
import { IntelligenceDashboard } from "@/components/mp/intelligence-dashboard";

export const Route = createFileRoute("/_app/mindprints/$id")({
  validateSearch: (input: Record<string, unknown>): { view?: "brain" | "resume" | "intelligence" | "trail" } => ({ view: input.view === "resume" ? "resume" : input.view === "brain" ? "brain" : input.view === "intelligence" ? "intelligence" : input.view === "trail" ? "trail" : undefined }),
  head: () => ({
    meta: [
      { title: "Mindprint Profile — MINDPRINT" },
      { name: "description", content: "Evidence-backed professional behavioral model with confidence and source tracing." },
      { property: "og:title", content: "Mindprint Profile" },
      { property: "og:description", content: "Communication DNA, decision and trust architecture, and goal-specific strategy." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

const update = (id: string, fn: (m: Mindprint) => Mindprint) => setState((s) => ({ ...s, mindprints: s.mindprints.map((m) => (m.id === id ? fn(m) : m)) }));

function Profile() {
  const { id } = Route.useParams();
  useAutomaticResearch(id);
  const { view } = Route.useSearch();
  const { mp, model } = useMindprint(id);
  const navigate = useNavigate();
  const [challenge, setChallenge] = useState(false);
  const [activeTab, setActiveTab] = useState(view === "brain" ? "brain" : "model");
  const [conversationRequest, setConversationRequest] = useState<PersonConversationRequest | null>(null);
  useEffect(() => { setActiveTab(view === "brain" ? "brain" : "model"); setConversationRequest(null); }, [id, view]);
  const [transcript, setTranscript] = useState(false);
  const [htmlDialog, setHtmlDialog] = useState(false);
  const [researching, setResearching] = useState(false);
  const [researchRequest, setResearchRequest] = useState("");
  const [inlineReportId, setInlineReportId] = useState<string | null>(null);
  const [inlineFormat, setInlineFormat] = useState<ReportFormat>("quick");
  const reportPreviewRef = useRef<HTMLElement>(null);
  const [goldenDropActive, setGoldenDropActive] = useState(false);
  const goldenUpload = usePersonGoldenReportUpload(mp);
  const uploadHandlerRef = useRef(goldenUpload.upload);
  uploadHandlerRef.current = goldenUpload.upload;
  useEffect(() => {
    const containsFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types || []).includes("Files");
    const onDragEnter = (event: DragEvent) => {
      if (!containsFiles(event)) return;
      event.preventDefault();
      setGoldenDropActive(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!containsFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setGoldenDropActive(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.clientX <= 0 || event.clientY <= 0 ||
          event.clientX >= window.innerWidth || event.clientY >= window.innerHeight) setGoldenDropActive(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!containsFiles(event)) return;
      event.preventDefault();
      setGoldenDropActive(false);
      const files = Array.from(event.dataTransfer?.files || []);
      const chosen = files.find(isGoldenReportFile);
      if (!chosen) { toast.error("Drop a Golden Report PDF, JSON, TXT or Markdown file."); return; }
      if (files.length > 1) toast.info("Uploading the first supported Golden Report.");
      void uploadHandlerRef.current(chosen);
    };
    const clearDrop = () => setGoldenDropActive(false);
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("blur", clearDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("blur", clearDrop);
    };
  }, [id]);
  useEffect(() => { if (inlineReportId) reportPreviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [inlineReportId]);
  useEffect(() => { setInlineReportId(null); }, [id]);
  const research = useServerFn(autoResearchPerson);
  const rebuildAnalysis = useRebuildAnalysis();
  const researchTopic = useServerFn(researchRequestedPublicTopic);
  const trailNotes=useStore(s=>s.trailNotes);
  const [trailRequest,requestTrail]=useState(0);
  const [patternRequest,requestPatterns]=useState(0);
  useEffect(()=>{requestTrail(0);requestPatterns(0)},[id]);
  const deskRelationships = useStore(s => s.relationships);
  const allMindprints = useStore((s) => s.mindprints);
  const cal = useMemo(() => calibration(allMindprints), [allMindprints]);
  const latestReport = useStore((s) => s.reports.find((r) => r.mindprintId === id));
  const latestIntelReport = useStore((s) => s.reports.find((r) => r.mindprintId === id && r.format === "intel"));
  const companyWorkspaces = useStore(s => s.companyWorkspaces);
  const companyWorkspace = useStore((s) => (s.companyWorkspaces ?? []).find((w) => !w.deletedAt && (w.members.some((member) => member.mindprintId === id) || (!!mp?.subject.company && w.name.toLowerCase() === mp.subject.company.toLowerCase()))));
  const learnProps = mp && !mp.demo ? { mp, cal } : undefined;
  if (!mp || !model) return <Empty title="Mindprint not found"><Link to="/mindprints" className="text-amber underline">Back to library</Link></Empty>;
  const m = model;

  const rescan = async (includeTopic = true) => {
    if (researching) return;
    if (!mp.subject.name || mp.subject.name.trim().split(/\s+/).length < 2) {
      toast.error("Add a full name so Mindprint can identify public sources accurately.");
      return;
    }
    setResearching(true);
    try {
      const result = await research({ data: {
        url: mp.subject.linkedinUrl || "",
        name: mp.subject.name,
        company: mp.subject.company === "Company not provided" ? "" : mp.subject.company,
        forceRefresh: true,
        // Retry up to eight previously saved candidate URLs. Search providers
        // may no longer return the same results when a user rescans.
        savedPreviews: mp.sources
          .filter(source => source.observationType === "observed" &&
            source.name.startsWith("Search result corroboration:") && !!source.url)
          .slice(0, 8).map(source => ({
            url: source.url!, title: source.name, excerpt: source.text.slice(0, 480),
          })),
      } });
      const providerNotice = researchProviderNotices(result, { includeProvider: true }).join(" ");
      if (!result.ok) { toast.error(result.error || "Automatic research is unavailable.", { description: providerNotice || undefined }); return; }
      // Ingest already corroborated text as observed public research.
      // Ambiguous candidates are excluded; there is no per-result confirmation.
      const extracted = result.sources.flatMap(source =>
        ADAPTERS[6].ingest({
          text: source.excerpts.join("\n\n"), name: source.title.slice(0, 120), url: source.url,
          type: (source.kind === "linkedin" ? "linkedin_manual" : source.kind) as SourceType,
          observationType: "observed",
        }, { connected: new Set<string>() }).documents
      );
      let added = 0;
      let refreshed = 0;
      const request = includeTopic ? researchRequest.trim() : "";
      const custom = request && mp.subject.company && mp.subject.company !== "Company not provided"
        ? await optionalRequestedResearch({ company: mp.subject.company, request }, researchTopic)
        : null;
      let targetChanged = false;
      update(mp.id, current => {
        if (!sameDossierSubject(current.subject, mp.subject)) { targetChanged = true; return current; }
        const merged = mergeResearchSources(current.sources, current.evidence, extracted);
        added = merged.added;
        refreshed = merged.refreshed;
        const landscape = mergeCompetitiveLandscape(current.competitiveLandscape, result.competitiveLandscape, current.subject.company);
        const priorRequests = current.requestedResearch ?? [];
        const requestedResearch = custom?.ok ? [...priorRequests.filter(item => item.question.toLowerCase() !== request.toLowerCase()), {
          question: request, searchedAt: new Date().toISOString(), findings: custom.findings,
          status: (custom.findings.length ? "found" : "not_found") as "found" | "not_found",
        }] : priorRequests;
        if (!added && !refreshed && !result.dossier &&
          landscape?.competitors.length === (current.competitiveLandscape?.competitors.length ?? 0) &&
          requestedResearch === priorRequests && !result.graphEvidence?.facts.length) return current;
        return {
          ...current,
          sources: merged.sources,
          evidence: merged.evidence,
          researchGraph: result.graphEvidence ?? current.researchGraph,
          dossier: mergeDossierBackground(current.dossier, result.dossier, { previousSubject: current.subject, incomingSubject: mp.subject }),
          competitiveLandscape: landscape,
          requestedResearch,
          updatedAt: new Date().toISOString(),
          snapshots: [...current.snapshots, { id: uid("snap"), date: current.updatedAt, ...snapshotOf(current, buildModel(current)) }],
        };
      });
      if (targetChanged) { toast.info("The saved person changed during research. Run research again for the current person."); return; }
      if (!added && !refreshed && !result.dossier && !result.competitiveLandscape?.competitors.length && !custom?.ok && !result.graphEvidence?.facts.length) {
        toast.info("Search completed, but no new attributable source text was available. Review the candidate sources or configure a search and extraction provider; no evidence was invented.", { description: providerNotice || undefined });
        return;
      }
      if (request && custom?.ok) setResearchRequest("");
      if (request && !custom?.ok) toast.info(custom?.error || "Confirm the employer to research the additional topic. Other completed public research is retained.");
      audit("Automatically researched saved Mindprint", mp.subject.name);
      toast.success(added + " new public source(s), " + refreshed + " refreshed, " + (result.competitiveLandscape?.competitors.length ?? 0) + " competitor candidate(s), " + (custom?.findings.length ?? 0) + " requested finding(s).", { description: providerNotice || undefined });
    } catch {
      toast.error("Could not complete public research. Existing evidence is unchanged.");
    } finally { setResearching(false); }
  };
  const share = () => {
    // Old local-only /brief links were not accessible to external recipients.
    // Only the server-backed Intel share can be sent outside the workspace.
    if (latestIntelReport) navigate({ to: "/reports/$id", params: { id: latestIntelReport.id } });
    else report("intel");
  };
  const report = (format: ReportFormat = "full") => {
    const warning = reportReadinessWarning(mp, format);
    if (warning && !window.confirm(warning)) return;
    const rid = uid("rep");
    setState((s) => addReportVersion(s, { id: rid, mindprintId: mp.id, format, now: new Date().toISOString(), overall: m.overall.score, evidenceCount: m.evidenceCount }));
    audit(format === "quick" ? "Generated quick report" : "Generated report", mp.subject.name);
    setInlineFormat(format);
    setInlineReportId(rid);
  };
  const focusSection = (section: string) => requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: "start" }));
  const executeIntentAction = (action: WorkspaceAction, draft?: string): boolean => {
    switch (action) {
      case "prep": void navigate({ to: "/prep", search: { mp: mp.id } }); return true;
      case "evidence": setActiveTab("evidence"); focusSection("mindprint-analysis"); return true;
      case "mindmap": setActiveTab("mindmap"); focusSection("mindprint-analysis"); return true;
      case "chat": setConversationRequest({ id: uid("intent-chat"), prompt: draft || "What documented professional work should we discuss?" }); return true;
      case "quick-report": report("quick"); return true;
      case "golden-reports": focusSection("mindprint-linked-golden"); return true;
      case "research":
        if (researching || !window.confirm("Start the existing bounded public-source scan? It can use your configured research-provider allowance.")) return false;
        void rescan(false); return true;
    }
  };
  const remove = () => { if (!confirm("Delete this Mindprint and all underlying source data?")) return; setState((s) => ({ ...s, mindprints: s.mindprints.filter((x) => x.id !== mp.id), trailNotes:s.trailNotes?.filter(n=>n.mindprintId!==mp.id), notes: s.notes.filter((n) => n.mindprintId !== mp.id) })); audit("Deleted Mindprint", mp.subject.name); navigate({ to: "/mindprints" }); };

  return (
    <EnglishEvidenceProvider key={mp.id} passages={mp.evidence.map(e => e.rawExcerpt)}>
    <div>
      {goldenDropActive && <div role="status" aria-live="polite" className="pointer-events-none fixed inset-0 z-[200] flex items-center justify-center border-[6px] border-dashed border-amber bg-black/80 p-6">
        <div className="max-w-lg border border-amber bg-panel px-6 py-8 text-center shadow-2xl">
          <Upload className="mx-auto mb-3 h-10 w-10 text-amber" />
          <p className="font-display text-2xl text-white">Drop Golden Report here</p>
          <p className="mt-2 text-sm text-fg-muted">Attach PDF, JSON, TXT or Markdown to {mp.subject.name}. The profile and connection scan update automatically.</p>
        </div>
      </div>}
      <div className="ms-profile-header mb-6">
        <div className="ms-profile-identity flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
          <div className="shrink-0">
            <SubjectAvatar subject={mp.subject} className="h-16 w-16 text-base" />
            <PhotoCredit source={mp.subject.photoSource} />
            <PhotoControls mp={mp} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-[28px] leading-tight sm:text-4xl">{mp.subject.name}</h1>{mp.demo && <DemoBadge />}</div>
            <PersonalityColor mp={mp} />
            {normalizeLinkedIn(mp.subject.linkedinUrl || "") &&
              <a href={normalizeLinkedIn(mp.subject.linkedinUrl || "")!} target="_blank" rel="noopener noreferrer"
                className="mt-2 block break-all font-mono text-xs text-amber underline underline-offset-4">
                LinkedIn: {normalizeLinkedIn(mp.subject.linkedinUrl || "")}
              </a>}
            <p className="mt-2 max-w-3xl break-words text-[15px] leading-6 text-fg-muted">{mp.subject.headline}</p>
            {mp.competitiveLandscape?.company.toLowerCase() === mp.subject.company.toLowerCase() &&
              mp.competitiveLandscape.companyWebsiteUrl?.startsWith("https://") &&
              <a href={mp.competitiveLandscape.companyWebsiteUrl} target="_blank" rel="noreferrer noopener"
                className="mt-2 block break-all font-mono text-xs text-amber underline underline-offset-4">
                Current company website: {mp.competitiveLandscape.companyWebsiteUrl}
              </a>}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs leading-5 text-fg-dim">
              {hasReportValue(mp.subject.company) && <Link to="/accounts/$name" params={{ name: mp.subject.company }} className="break-words hover:text-amber">{mp.subject.company}</Link>}
              
              <span>{mp.goal} · {mp.depth}</span>
            </div>
            <div className="ms-profile-primary-actions mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <MindSpace key={"space-"+mp.id} mp={mp} model={m} notes={trailNotes}/>
              <LifeTrail key={"trail-"+mp.id} mp={mp} notes={trailNotes} request={trailRequest+(view==="trail"?1:0)}
                onAsk={prompt=>executeIntentAction("chat",prompt)}
                onSave={note=>setState(s=>({...s,trailNotes:mergeTrailNotes(s.trailNotes,[note])}))}/>
              <Link to="/godseye/$id" params={{ id: mp.id }} className={cn(btnGhost, "justify-center")}><Brain className="h-4 w-4 shrink-0" />Omni View Brain</Link>
              <ProfileTools readContext={getState} key={"tools-" + mp.id + (view ?? "")} mp={mp} openResume={view==="resume"} saveResume={saveResumeDraft} />
              <button className={cn(btnPrimary, "justify-center")} onClick={() => report("quick")}><FileText className="h-4 w-4 shrink-0" />Quick Report</button>
              <button className={cn(btnGhost, "justify-center")} onClick={() => report("full")}><FileText className="h-4 w-4 shrink-0" />Full Report</button>
              <button className={cn(btnGhost, "justify-center")} onClick={() => report("intel")}><FileText className="h-4 w-4 shrink-0" />Intel Report</button>
              <RebuildAnalysisButton mp={mp} />
              <button className={cn(btnGhost, "justify-center")} onClick={() => latestIntelReport ? navigate({ to: "/reports/$id", params: { id: latestIntelReport.id } }) : report("intel")} title="Open the Intel report to create a private, expiring report-only link"><Share2 className="h-4 w-4 shrink-0" />Share Intel Report</button>
            </div>
          </div>
        </div>
        <StyleCard mp={mp} />
        <BrainCodePanel key={"brain-code-"+mp.id} mp={mp} report={latestIntelReport} onCreateReport={()=>report("intel")} />
        <IntelligenceView key={"research-intelligence-"+mp.id} mp={mp} linkedReports={getPersonGoldenReportLinks(mp,companyWorkspaces??[])}
          profileEntry openRequest={view==="intelligence"?1:0} onAction={executeIntentAction} onTrail={()=>requestTrail(n=>n+1)} notes={trailNotes} patternRequest={patternRequest}
          onSelfConversation={prompt=>setConversationRequest({id:uid("self-reflection"),selfReflection:true,prompt:prompt??"Help me reflect on my own reasoning using concrete examples. Ask me one question about a recent decision, what I considered, what evidence I used, and what I can verify next."})}
          onRemoveReflection={noteId=>setState(s=>{const note=s.trailNotes?.find(n=>n.id===noteId&&n.mindprintId===mp.id&&n.reflection&&!n.deleted);return note?{...s,trailNotes:mergeTrailNotes(s.trailNotes,[{...note,deleted:true,updatedAt:new Date().toISOString()}])}:s;})} />
        <InvestigationDesk key={"desk-"+mp.id} mp={mp} model={m} people={allMindprints} relationships={deskRelationships ?? []}
          workspace={companyWorkspace} linked={getPersonGoldenReportLinks(mp,companyWorkspaces ?? []).map(x=>x.report)}
          reports={getPersonGoldenReportLinks(mp,companyWorkspaces ?? []).length} action={executeIntentAction} suggest={prompt=>executeIntentAction("chat",prompt)}
          update={fn=>update(mp.id,fn)} rehearse={q=>void navigate({to:"/simulator",search:{mp:mp.id,q}})} />
        <IntentWorkspace key={mp.id} mp={mp} linkedReports={getPersonGoldenReportLinks(mp, companyWorkspaces ?? [])} researching={researching} onAction={executeIntentAction} />
        <IdentityPicker mp={mp} onPicked={() => { toast.info("Identity set. Rebuilding the analysis from this person's pages only…"); void rebuildAnalysis(mp.id).then(ok => ok && toast.success("Analysis rebuilt for the selected person.")); }} />
        <section className="mb-5 rounded-lg border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold">Update public sources and fill research gaps</h3>
          <p className="mt-1 text-xs leading-5 text-fg-muted">Each update searches for attributable public sources and competitors. Add a specific missing topic below; source-linked findings are stored in a separate research appendix, not as behavioral evidence.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input className={inputCls + " min-w-0 flex-1"} value={researchRequest} maxLength={500} onChange={event => setResearchRequest(event.target.value)}
              placeholder="What else should we research? e.g. competitors, distribution, brand reputation" aria-label="Additional public research request"/>
            <button type="button" className={btnPrimary} disabled={researching} onClick={() => void rescan()}>{researching ? "Researching…" : "Update public sources"}</button>
          </div>
          {!!mp.requestedResearch?.some(item => item.findings.length) && <div className="mt-4 space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-wider text-amber">Requested research</h4>
            {mp.requestedResearch?.filter(item => item.findings.length).map(item => <div key={item.question} className="rounded border border-line p-3">
              <p className="text-sm font-semibold">{item.question}</p>
              <p className="mt-1 text-xs text-fg-muted">{item.findings.length} source-linked results</p>
              {item.findings.map(hit => <div key={hit.url} className="mt-2"><a href={hit.url} target="_blank" rel="noopener noreferrer" className="block text-xs text-amber underline underline-offset-2">{hit.title}</a><p className="mt-1 text-xs leading-5 text-fg-muted">{hit.excerpt}</p></div>)}
            </div>)}
          </div>}
        </section>
        <CompetitiveLandscapePanel company={mp.subject.company} landscape={mp.competitiveLandscape} draftFor={{ name: mp.subject.name }} />
        <SellToThemPanel mp={mp} model={m} />
        <MessageIntelligencePanel mp={mp} model={m} />
        <LinkedInConversationPanel mp={mp} model={m} />
        <details className="no-print mt-3"><summary className="text-xs text-fg-muted">Research diagnostics</summary><ResearchReadinessPanel mp={mp} /></details>
        <div className="ms-profile-research-actions mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button className={cn(btnPrimary, "justify-center")} disabled={researching} onClick={() => void rescan()}>
            {researching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <RefreshCw className="h-4 w-4 shrink-0" />}
            {researching ? "Searching public sources…" : "Auto Research · Web-wide"}
          </button>
          <Link to="/scan" search={{ existing: mp.id }} className={cn(btnGhost, "justify-center")}><Upload className="h-4 w-4 shrink-0" />Add Own Sources</Link>
          <AetherScrapeResearch personName={mp.subject.name} mindprintId={mp.id} onResearch={rescan} researching={researching} />
        </div>
        <details className="ms-profile-more mt-3 border border-line">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">More tools and actions</summary>
          <div className="grid grid-cols-2 gap-2 border-t border-line p-3 sm:flex sm:flex-wrap">
            {latestReport && <a href={vaultAskReportUrl(latestReport.id, "")} className={btnGhost}><FileQuestion className="h-4 w-4" />Ask This Report</a>}
            <Link to="/prep" search={{ mp: mp.id }} className={btnGhost}><CalendarCheck className="h-4 w-4" />Brief</Link>
            <Link to="/messages" search={{ mp: mp.id }} className={btnGhost}><MessageSquareText className="h-4 w-4" />Message Lab</Link>
            <Link to="/simulator" search={{ mp: mp.id }} className={btnGhost}><Theater className="h-4 w-4" />Simulate</Link>
            <button className={btnGhost} onClick={share}><Share2 className="h-4 w-4" />Share Intel Report</button>
            <button className={btnGhost} onClick={() => setHtmlDialog(true)}><FileText className="h-4 w-4" />Export HTML</button>
            <button className={btnGhost} onClick={() => setTranscript(true)}><Upload className="h-4 w-4" />Post-meeting</button>
            <button className={btnGhost} onClick={() => setChallenge(true)}><ShieldQuestion className="h-4 w-4" />Challenge Model</button>
          </div>
        </details>
      </div>

      {inlineReportId && <section ref={reportPreviewRef} aria-label={inlineFormat + " report preview"} className="mb-6 scroll-mt-20 overflow-hidden border border-line-strong bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Report inside person dashboard</p>
            <h2 className="mt-1 text-lg font-semibold">{inlineFormat === "quick" ? "Quick" : inlineFormat === "full" ? "Full" : "Intel"} Report · {mp.subject.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnGhost} onClick={()=>setConversationRequest({id:uid("person-chat"),prompt:""})}>Person chat</button>
            <Link to="/reports/$id" params={{ id: inlineReportId }} className={cn(btnPrimary, "min-h-10")} title="Open the complete report in a larger view">
              <Maximize2 className="h-4 w-4" /> Expand report
            </Link>
            <button type="button" className={cn(btnGhost, "min-h-10")} onClick={() => setInlineReportId(null)}>
              <Minimize2 className="h-4 w-4" /> Close preview
            </button>
          </div>
        </div>
        <div className="max-h-[80dvh] min-h-[480px] overflow-y-auto overscroll-contain bg-black" role="region" aria-label={"Scroll the " + inlineFormat + " report"}>
          <ReportDocument key={inlineReportId} id={inlineReportId} inline />
        </div>
        <p className="border-t border-line px-4 py-2 text-xs text-fg-muted">The full report is displayed here inside the person dashboard. Expand only when you want a separate full-screen view.</p>
      </section>}
      <AdaptiveContextPanel key={mp.id} mp={mp} />
      <div id="mindprint-linked-golden" className="scroll-mt-20"><PersonGoldenReportConnections mp={mp} upload={goldenUpload.upload} busy={goldenUpload.busy} pdfProgress={goldenUpload.pdfProgress} /></div>
      <OrganizationalIntelligencePanel mp={mp} />
      <ExecutiveDecisionIntelligencePanel mp={mp} model={m} />
      <Panel eyebrow="Executive Snapshot" title="What the evidence suggests" action={<WhyButton claim={{ key: "overall", label: "Overall confidence", statement: "Aggregate support across all evidence, tempered by source breadth.", evidence: mp.evidence, contradicting: [], confidence: m.overall }} />}>
        <div className="ms-profile-stats grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Overall confidence" value={<span className="flex items-center gap-3">{m.overall.score}<ConfidenceBadge score={m.overall.score} compact /></span>} />
          <Stat label="Evidence count" value={m.evidenceCount} />
          <Stat label="Source coverage" value={`${m.sourceTypes.length} types`} hint={m.sourceTypes.map((t) => SOURCE_LABEL[t]).join(", ")} />
          <Stat label="Last analyzed" value={<span className="text-xl">{mp.updatedAt.slice(0, 10)}</span>} hint={new Date(mp.updatedAt).toUTCString().slice(17, 25) + " UTC"} />
        </div>
        <div className="ms-profile-summary mt-5 grid gap-2">{m.synthesis.map((line, i) => <p key={i} className="border-l-2 border-line-strong py-1 pl-3 text-[15px] leading-7 sm:text-base"><EnglishEvidenceText text={line} /></p>)}</div>
      </Panel>

      {mp.dossier && <div className="mt-6"><DossierView d={mp.dossier} name={mp.subject.name} learn={learnProps} /></div>}
      {!mp.demo && <InteractionLedger mp={mp} tool="prep" className="mt-6" title="Learning loop" placeholder="Something you said or sent, or how they responded" />}
      <ResearchGraphPanel graph={mp.researchGraph} />

      <div id="mindprint-analysis" className="scroll-mt-20" />
      {m.evidenceCount === 0 ? (
        <div className="mt-6 space-y-5">
          <Empty title="Insufficient evidence">This saved profile has no attributable evidence yet. Found web links must be reviewed before they become sources. <Link to="/scan" search={{ existing: mp.id }} className="text-amber underline">Research and add sources to this Mindprint</Link></Empty>
          <BrainConnectionPathPanel mp={mp} model={m} />
          <ThinkingGraphPanel mp={mp} model={m} />
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
            {[["model", "Behavioral model"], ["brain", "3D Brain"], ["mindmap", "Mind Map Connections"], ["forensics", "Forensic casebook"], ["decisionlab", "Decision lab"], ["strategy", "Goal intelligence"], ["engage", "Detective / Engage"], ["why", "Why me / them / now"], ["evidence", "Evidence & confidence"], ["intelligence", "Confidence & connections"], ["timeline", "Timeline"], ["ask", "Ask this Mindprint"], ["team", "Notes & team"], ["lens", "Lenses"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v} className="rounded-sm border border-line px-3 py-1.5 text-xs data-[state=active]:border-amber data-[state=active]:bg-amber/10 data-[state=active]:text-amber">{l}</TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="brain" className="mt-6"><BrainConnectionPathPanel mp={mp} model={m} /></TabsContent>
          <TabsContent value="mindmap" className="mt-6"><ThinkingGraphPanel mp={mp} model={m} /></TabsContent>
          <TabsContent value="forensics" className="mt-6"><ForensicCasebookPanel mp={mp} model={m} /></TabsContent>
          <TabsContent value="decisionlab" className="mt-6"><DecisionEvidenceLabPanel mp={mp} model={m} /></TabsContent>
          <TabsContent value="model" className="mt-6 space-y-6">
             {m.thinking.filter(t => t.claim.evidence.length > 0).length >= 3 && (
               <Panel eyebrow="Signal geometry · Observational" title="Evidence-backed thinking patterns">
                 <p className="mb-3 text-xs text-fg-muted">Relative strength from recorded observations. Not a personality diagnosis or psychometric test.</p>
                 <ChartRadarDither title="Thinking signal strength" data={m.thinking.filter(t => t.claim.evidence.length > 0).slice(0, 8).map(t => ({ label: t.label, value: t.strength, max: 100 }))} />
               </Panel>
             )}

            <M.CommunicationDNA m={m} /><M.ThinkingArchitecture m={m} /><M.DecisionArchitecture m={m} /><M.TrustArchitecture m={m} />
            <div className="grid gap-6 xl:grid-cols-2"><M.AttentionMap m={m} /><M.PrioritySignals m={m} /></div>
            <M.LanguageFingerprint m={m} /><M.FrictionMap m={m} /><M.RiskChange m={m} /><M.LeadershipSignals m={m} /><M.ContradictionEngine m={m} /><M.ProofPreferences m={m} />
          </TabsContent>
          <TabsContent value="strategy" className="mt-6"><Strategy mp={mp} m={m} /></TabsContent>
          <TabsContent value="engage" className="mt-6"><DetectiveEngagePanel mp={mp} model={m} workspace={companyWorkspace} /></TabsContent>
          <TabsContent value="why" className="mt-6"><Why mp={mp} m={m} /></TabsContent>
          <TabsContent value="evidence" className="mt-6 space-y-6"><EvidenceTab mp={mp} m={m} /></TabsContent>
          <TabsContent value="intelligence" className="mt-6 space-y-6"><IntelligenceDashboard mp={mp} /></TabsContent>
          <TabsContent value="timeline" className="mt-6"><Timeline mp={mp} m={m} /></TabsContent>
          <TabsContent value="ask" className="mt-6"><Ask mp={mp} /></TabsContent>
          <TabsContent value="team" className="mt-6"><Team mp={mp} /></TabsContent>
          <TabsContent value="lens" className="mt-6"><Lenses mp={mp} /></TabsContent>
        </Tabs>
      )}

      <div className="mt-10 flex justify-end"><button className={cn(btnGhost, "text-danger")} onClick={remove}><Trash2 className="h-4 w-4" />Delete Mindprint & source data</button></div>

      <Dialog open={htmlDialog} onOpenChange={setHtmlDialog}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-line bg-panel sm:max-w-2xl">
          <DialogHeader><DialogTitle>Quick Mindprint · HTML for other websites</DialogTitle>
            <DialogDescription>Standalone responsive HTML based on this saved scan. Review the public summary and get the subject's permission before publishing. No private transcripts, notes, or dossier data are included.</DialogDescription></DialogHeader>
          <p className="text-xs text-fg-muted">Copy into an HTML page or download and host as a separate page. For Wix, Squarespace, and other restricted HTML blocks, host the file and embed its URL in an iframe.</p>
          <div className="flex flex-wrap gap-2">
            <button className={btnPrimary} onClick={async () => {
              try { await navigator.clipboard.writeText(buildPortableMindprintHtml(mp)); toast.success("HTML copied"); }
              catch { toast.error("Clipboard unavailable; download the HTML instead."); }
            }}>Copy HTML</button>
            <button className={btnGhost} onClick={() => {
              const blob = new Blob([buildPortableMindprintHtml(mp)], { type: "text/html;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a"); a.href = url; a.download = "mindprint-quick-report.html"; a.click();
              URL.revokeObjectURL(url);
            }}>Download HTML</button>
          </div>
          <iframe title="HTML quick report preview" sandbox="" srcDoc={buildPortableMindprintHtml(mp)} className="h-80 w-full rounded border border-line bg-black" />
        </DialogContent>
      </Dialog>
      <Dialog open={challenge} onOpenChange={setChallenge}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-line bg-panel sm:max-w-2xl">
          <DialogHeader><DialogTitle className="font-display text-2xl font-light">Challenge the Model</DialogTitle><DialogDescription>Weakest assumptions, contradictory evidence and what cannot be known.</DialogDescription></DialogHeader>
          <div className="space-y-5">
            <div><div className="eyebrow mb-2">Weakest claims</div>{m.weakest.map((c) => <div key={c.key} className="flex items-center justify-between border-b border-line py-2 text-sm"><span>{c.label} <span className="text-fg-dim">— {c.confidence.evidenceCount} records, {c.confidence.sourceBreadth} source type(s)</span></span><span className="flex gap-2"><ConfidenceBadge score={c.confidence.score} /><WhyButton claim={c} /></span></div>)}</div>
            <div><div className="eyebrow mb-2">Contradictory evidence</div>{m.spectrum.filter((s) => s.claim.contradicting.length).slice(0, 4).map((s) => <div key={s.key} className="mb-2"><div className="text-sm">{s.left} ↔ {s.right}: {s.claim.contradicting.length} opposing records</div><EvidenceCard e={s.claim.contradicting[0]} /></div>)}</div>
            <div><div className="eyebrow mb-2">Blind spots</div><ul className="list-disc space-y-1 pl-5 text-sm text-fg-muted">{m.blindSpots.map((b) => <li key={b}>{b}</li>)}</ul></div>
          </div>
        </DialogContent>
      </Dialog>
      <TranscriptDialog open={transcript} setOpen={setTranscript} mp={mp} />
      <PersonAssistant mp={mp} request={conversationRequest} onRequestHandled={() => setConversationRequest(null)} onReviewReflection={()=>{setConversationRequest(null);requestPatterns(n=>n+1)}} />
    </div>
    </EnglishEvidenceProvider>
  );
}

/** Portrait controls for a saved person: free LinkedIn metadata lookup, manual upload, remove. */
function PhotoControls({ mp }: { mp: Mindprint }) {
  const find = useServerFn(findLinkedInPhoto);
  const [finding, setFinding] = useState(false);
  const setPhoto = (photoUrl: string, photoSource: "linkedin_public" | "uploaded") =>
    update(mp.id, (x) => ({ ...x, subject: { ...x.subject, photoUrl, photoSource, photoOptOut:false } }));
  const findPhoto = async () => {
    if (!mp.subject.linkedinUrl) return;
    setFinding(true);
    try {
      const r = await find({ data: { url: mp.subject.linkedinUrl } });
      if (r.ok) { setPhoto(r.photoUrl, "linkedin_public"); audit("Found public LinkedIn photo", mp.subject.name); toast.success("Photo added from the public LinkedIn profile."); }
      else toast.info(r.error);
    } catch { toast.error("Photo lookup failed. You can upload one instead."); }
    finally { setFinding(false); }
  };
  const upload = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    try { setPhoto(await processPortrait(f), "uploaded"); audit("Uploaded portrait", mp.subject.name); toast.success("Photo saved."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not read that image."); }
  };
  const removePhoto = () => { update(mp.id, (x) => { const { photoUrl, photoSource, ...subject } = x.subject; void photoUrl; void photoSource; return { ...x, subject:{...subject,photoOptOut:true} }; }); toast.success("Photo removed — initials are shown instead."); };
  return (
    <div className="mt-2 flex flex-col items-start gap-1.5">
      {!mp.subject.photoUrl && mp.subject.linkedinUrl && (
        <button className="flex items-center gap-1 text-[11px] text-amber hover:underline disabled:opacity-50" onClick={findPhoto} disabled={finding}>
          {finding ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className="h-3 w-3" />}Find LinkedIn photo
        </button>
      )}
      <label className="flex cursor-pointer items-center gap-1 text-[11px] text-fg-muted hover:text-amber">
        <Upload className="h-3 w-3" />{mp.subject.photoUrl ? "Replace photo" : "Upload photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
      </label>
      {mp.subject.photoUrl && <button className="flex items-center gap-1 text-[11px] text-fg-dim hover:text-danger" onClick={removePhoto}><X className="h-3 w-3" />Remove photo</button>}
    </div>
  );
}

function TranscriptDialog({ open, setOpen, mp }: { open: boolean; setOpen: (b: boolean) => void; mp: Mindprint }) {
  const [text, setText] = useState(""); const [kind, setKind] = useState<"meeting_transcript" | "linkedin_post" | "article">("meeting_transcript");
  const save = () => {
    if (text.trim().length < 30) { toast.error("Paste at least a few sentences."); return; }
    const src = { id: uid("src"), type: kind, name: kind === "meeting_transcript" ? `Meeting transcript ${new Date().toISOString().slice(0, 10)}` : "Added content", date: new Date().toISOString().slice(0, 10), text, observationType: "user_provided" as const, reliability: SCORING.sourceReliability[kind], addedAfterMeeting: kind === "meeting_transcript" };
    const ev = extractEvidence([src]);
    update(mp.id, (x) => ({ ...x, snapshots: [...x.snapshots, { id: uid("snap"), date: x.updatedAt, ...snapshotOf(x, buildModel(x)) }], sources: [...x.sources, src], evidence: [...x.evidence, ...ev], updatedAt: new Date().toISOString() }));
    audit("Ingested new evidence", mp.subject.name); toast.success(`${ev.length} new signals added and tagged as new evidence.`); setText(""); setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-line bg-panel sm:max-w-xl">
        <DialogHeader><DialogTitle>Add evidence</DialogTitle><DialogDescription>New content is tagged separately and never overwrites existing observed evidence. Only the counterpart's words should be included.</DialogDescription></DialogHeader>
        <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Source type"><option value="meeting_transcript">Post-meeting transcript</option><option value="linkedin_post">Additional posts</option><option value="article">Article / interview</option></select>
        <textarea className={cn(inputCls, "min-h-40")} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste content…" />
        <button className={btnPrimary} onClick={save}>Ingest as tagged evidence</button>
      </DialogContent>
    </Dialog>
  );
}

function Strategy({ mp, m }: { mp: Mindprint; m: Model }) {
  const [goal, setGoal] = useState<Goal>(mp.goal);
  const items = goalStrategy(goal, m, mp);
  const qs = predictQuestions(m);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5">{GOALS.map((g) => <button key={g} onClick={() => setGoal(g)} className={cn("rounded-sm border px-3 py-1.5 text-xs", goal === g ? "border-amber bg-amber/10 text-amber" : "border-line-strong text-fg-muted")}>{g}</button>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((it) => (
          <Panel key={it.title} title={it.title} action={it.claim ? <WhyButton claim={it.claim} /> : undefined}>
            <ul className="space-y-2 text-sm">{it.items.map((x) => <li key={x} className="flex gap-2"><span className="text-amber">›</span>{x}</li>)}</ul>
          </Panel>
        ))}
      </div>
      <Panel title="Question Predictor" eyebrow="Likely question categories">
        <div className="space-y-2">
          {qs.map((q) => (
            <div key={q.category} className="flex flex-col gap-2 border-b border-line py-2 md:flex-row md:items-center md:justify-between">
              <div><span className="eyebrow mr-2 text-amber">{q.category}</span><span className="text-sm">{q.question}</span></div>
              <div className="flex items-center gap-2"><ConfidenceBadge score={q.claim.confidence.score} /><WhyButton claim={q.claim} /><Link to="/simulator" search={{ mp: mp.id, q: q.question }} className="text-xs text-amber hover:underline">Practice this question</Link></div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Why({ mp, m }: { mp: Mindprint; m: Model }) {
  const about = useStore((s) => s.settings.aboutMe);
  const w = whyEngine(m, mp, mp.aboutMe ?? about);
  const col = (title: string, items: { text: string; evidence: Mindprint["evidence"] }[]) => !items.length ? null : (
    <Panel title={title}>
      <div className="space-y-4">{items.map((i) => (
        <div key={i.text}><p className="text-sm">{i.text}</p>
          {i.evidence.length > 0 && <WhyButton claim={{ key: i.text, label: title, statement: i.text, evidence: i.evidence, contradicting: [], confidence: { ...m.overall, evidenceCount: i.evidence.length } }} label="Evidence" />}
        </div>
      ))}</div>
    </Panel>
  );
  if (!w.whyThem.length && !w.whyMe.length && !w.whyNow.length) return null;
  return <div className="grid gap-4 lg:grid-cols-3">{col("Why Them", w.whyThem)}{col("Why Me", w.whyMe)}{col("Why Now", w.whyNow)}</div>;
}

function EvidenceTab({ mp, m }: { mp: Mindprint; m: Model }) {
  return (
    <>
      <div className="grid gap-6 xl:grid-cols-2"><M.ConfidenceBySource m={m} />
        <Panel title="What would increase confidence?"><ul className="space-y-2 text-sm">{m.increaseConfidence.map((x) => <li key={x} className="flex gap-2"><span className="text-amber">+</span>{x}</li>)}</ul>
          <div className="mt-5 eyebrow mb-2">Blind spots — cannot be known from available evidence</div><ul className="space-y-1.5 text-sm text-fg-muted">{m.blindSpots.map((b) => <li key={b}>· {b}</li>)}</ul></Panel>
      </div>
      <M.CoverageMatrix m={m} mp={mp} />
      <Panel title={`Evidence records (${mp.evidence.length})`} action={<Link to="/evidence" search={{ mp: mp.id }} className="text-xs text-amber hover:underline">Open in Ledger</Link>}>
        <div className="grid gap-2 md:grid-cols-2">{mp.evidence.slice(0, 10).map((e) => <EvidenceCard key={e.id} e={e} />)}</div>
      </Panel>
    </>
  );
}

function Timeline({ mp, m }: { mp: Mindprint; m: Model }) {
  const current = { id: "current", date: mp.updatedAt, ...snapshotOf(mp, m) };
  const snaps = [...mp.snapshots, current];
  const [a, setA] = useState(0); const [b, setB] = useState(snaps.length - 1);
  const A = snaps[a], B = snaps[b];
  const newTopics = B.topics.filter((t) => !A.topics.includes(t)); const dropped = A.topics.filter((t) => !B.topics.includes(t));
  return (
    <div className="space-y-6">
      <Panel title="Scan history">
        <div className="flex flex-wrap gap-2">{snaps.map((s, i) => <div key={s.id} className="rounded-sm border border-line px-3 py-2 text-xs"><div className="font-mono text-amber">{s.date.slice(0, 10)}</div><div>{s.role}</div><div className="text-fg-dim">{s.evidenceCount} signals · conf {s.overall}{i === snaps.length - 1 && " · current"}</div></div>)}</div>
      </Panel>
      <Panel title="What changed?" action={<div className="flex gap-2 text-xs">
        <select className="rounded-sm border border-line-strong bg-panel-2 px-2 py-1" value={a} onChange={(e) => setA(+e.target.value)} aria-label="From">{snaps.map((s, i) => <option key={s.id} value={i}>{s.date.slice(0, 10)}</option>)}</select>→
        <select className="rounded-sm border border-line-strong bg-panel-2 px-2 py-1" value={b} onChange={(e) => setB(+e.target.value)} aria-label="To">{snaps.map((s, i) => <option key={s.id} value={i}>{s.date.slice(0, 10)}</option>)}</select></div>}>
        <div className="grid gap-4 md:grid-cols-2">
          <Diff label="Role" a={A.role} b={B.role} /><Diff label="Headline" a={A.headline} b={B.headline} /><Diff label="Company" a={A.company} b={B.company} />
          <Diff label="Overall confidence" a={String(A.overall)} b={String(B.overall)} /><Diff label="Evidence count" a={String(A.evidenceCount)} b={String(B.evidenceCount)} />
          <div className="rounded-sm border border-line p-3"><div className="eyebrow">Recurring topics</div><div className="mt-1 text-sm"><span className="text-signal-ok">New:</span> {newTopics.join(", ") || "—"}</div><div className="text-sm"><span className="text-danger">Faded:</span> {dropped.join(", ") || "—"}</div></div>
        </div>
        <div className="mt-4 eyebrow mb-2">Language & style emphasis</div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {Object.keys(B.spectrum).map((k) => { const d = (B.spectrum[k] ?? 50) - (A.spectrum[k] ?? 50); return <div key={k} className="rounded-sm border border-line p-2 text-xs"><span className="capitalize">{k}</span><span className={cn("ml-2 font-mono", Math.abs(d) >= 10 ? "text-amber" : "text-fg-dim")}>{d > 0 ? "+" : ""}{d}</span></div>; })}
          {Object.keys(B.language).map((k) => { const d = Math.round((B.language[k] ?? 0) - (A.language[k] ?? 0)); return <div key={k} className="rounded-sm border border-line p-2 text-xs">{k}<span className={cn("ml-2 font-mono", Math.abs(d) >= 5 ? "text-amber" : "text-fg-dim")}>{d > 0 ? "+" : ""}{d}</span></div>; })}
        </div>
        <div className="mt-4 rounded-sm border border-dashed border-line-strong p-3 text-xs text-fg-muted">Change alerts: when a connector is linked, MINDPRINT will flag role changes and new recurring topics here. Currently manual rescans only.</div>
      </Panel>
    </div>
  );
}
function Diff({ label, a, b }: { label: string; a: string; b: string }) {
  return <div className={cn("rounded-sm border p-3", a !== b ? "border-amber/40" : "border-line")}><div className="eyebrow">{label}{a !== b && <span className="ml-2 text-amber">changed</span>}</div><div className="mt-1 text-sm text-fg-dim line-through decoration-fg-dim/40">{a !== b ? a : ""}</div><div className="text-sm">{b}</div></div>;
}

function Ask({ mp }: { mp: Mindprint }) {
  const [q, setQ] = useState(""); const [res, setRes] = useState<ReturnType<typeof askMindprint> | null>(null);
  const examples = ["How do they talk about risk?", "What proof do they respond to?", "How do they describe their team?"];
  return (
    <Panel title="Ask this Mindprint" eyebrow="Evidence-grounded Q&A">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setRes(askMindprint(q, mp)); }}>
        <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question about observable patterns…" /><button className={btnPrimary}><Send className="h-4 w-4" /></button>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">{examples.map((x) => <button key={x} className="text-xs text-fg-muted hover:text-amber" onClick={() => { setQ(x); setRes(askMindprint(x, mp)); }}>{x}</button>)}</div>
      {res && <div className="mt-5"><p className="text-sm">{res.answer}</p><div className="mt-3 space-y-2">{res.evidence.map((e) => <EvidenceCard key={e.id} e={e} />)}</div></div>}
    </Panel>
  );
}

function Team({ mp }: { mp: Mindprint }) {
  const notesAll = useStore((s) => s.notes); const commentsAll = useStore((s) => s.comments); const auditAll = useStore((s) => s.audit);
  const folders = useStore((s) => s.folders); const user = useStore((s) => s.settings.userName);
  const notes = useMemo(() => notesAll.filter((n) => n.mindprintId === mp.id), [notesAll, mp.id]);
  const comments = useMemo(() => commentsAll.filter((n) => n.mindprintId === mp.id), [commentsAll, mp.id]);
  const activity = useMemo(() => auditAll.filter((a) => a.target === mp.subject.name).slice(0, 10), [auditAll, mp.subject.name]);
  const [note, setNote] = useState(""); const [comment, setComment] = useState(""); const [tag, setTag] = useState("");
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title="Private analyst notes" eyebrow="Never merged into observed evidence">
        <textarea className={cn(inputCls, "min-h-20")} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your recollections or hypotheses…" />
        <button className={cn(btnGhost, "mt-2")} onClick={() => { if (!note.trim()) return; setState((s) => ({ ...s, notes: [{ id: uid("n"), mindprintId: mp.id, author: user, text: note, createdAt: new Date().toISOString(), private: true }, ...s.notes] })); setNote(""); }}>Save private note</button>
        <div className="mt-4 space-y-2">{notes.map((n) => <div key={n.id} className="rounded-sm border border-dashed border-gold/40 p-3 text-sm"><div className="mb-1 font-mono text-[10px] uppercase text-gold-2">Private note · {n.author} · {n.createdAt.slice(0, 10)}</div>{n.text}</div>)}</div>
      </Panel>
      <Panel title="Team comments">
        <div className="flex gap-2"><input className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment for your team…" /><button className={btnGhost} onClick={() => { if (!comment.trim()) return; setState((s) => ({ ...s, comments: [...s.comments, { id: uid("c"), mindprintId: mp.id, author: user, text: comment, createdAt: new Date().toISOString() }] })); audit("Commented", mp.subject.name); setComment(""); }}>Post</button></div>
        <div className="mt-4 space-y-2">{comments.map((c) => <div key={c.id} className="border-b border-line pb-2 text-sm"><span className="font-medium">{c.author}</span> <span className="font-mono text-[10px] text-fg-dim">{c.createdAt.slice(0, 10)}</span><p className="text-fg-muted">{c.text}</p></div>)}</div>
      </Panel>
      <Panel title="Organize">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-fg-dim">Folder<select className={cn(inputCls, "mt-1")} value={mp.folder ?? ""} onChange={(e) => update(mp.id, (x) => ({ ...x, folder: e.target.value || undefined }))}><option value="">None</option>{folders.map((f) => <option key={f}>{f}</option>)}</select></label>
          <label className="text-xs text-fg-dim">Assigned to<select className={cn(inputCls, "mt-1")} value={mp.assignee ?? ""} onChange={(e) => { update(mp.id, (x) => ({ ...x, assignee: e.target.value || undefined })); audit(`Assigned to ${e.target.value || "nobody"}`, mp.subject.name); }}><option value="">Unassigned</option>{["Joseph", "Avery (Analyst)", "Sam (AE)"].map((f) => <option key={f}>{f}</option>)}</select></label>
          <label className="text-xs text-fg-dim sm:col-span-2">Stakeholder role (user/CRM-assigned only — never inferred)
            <select className={cn(inputCls, "mt-1")} value={mp.stakeholderRole} onChange={(e) => update(mp.id, (x) => ({ ...x, stakeholderRole: e.target.value as StakeholderRole, stakeholderRoleSource: "user" }))}>{(["Unassigned", "Economic", "Technical", "Operator / User", "Champion", "Skeptic / Blocker"] as StakeholderRole[]).map((r) => <option key={r}>{r}</option>)}</select></label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5">{mp.tags.map((t) => <button key={t} onClick={() => update(mp.id, (x) => ({ ...x, tags: x.tags.filter((y) => y !== t) }))} className="rounded-sm border border-line px-2 py-0.5 text-xs hover:border-danger">#{t} ×</button>)}
          <form onSubmit={(e) => { e.preventDefault(); if (tag.trim()) update(mp.id, (x) => ({ ...x, tags: Array.from(new Set([...x.tags, tag.trim()])) })); setTag(""); }}><input className="w-28 rounded-sm border border-line-strong bg-panel-2 px-2 py-0.5 text-xs" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="+ tag" /></form></div>
      </Panel>
      <Panel title="Activity">
        <div className="space-y-1.5 text-sm">{activity.map((a) => <div key={a.id} className="flex justify-between border-b border-line py-1"><span>{a.actor} · {a.action}</span><span className="font-mono text-[10px] text-fg-dim">{a.at.slice(0, 16).replace("T", " ")}</span></div>)}{!activity.length && <p className="text-fg-muted">No activity yet.</p>}</div>
      </Panel>
    </div>
  );
}

function Lenses({ mp }: { mp: Mindprint }) {
  const lenses = useStore((s) => s.lenses);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {lenses.map((l) => {
        const rows = Object.entries(l.weights).map(([k, w]) => { const ev = mp.evidence.filter((e) => e.signals.includes(k)); return { k, w, n: ev.length, v: ev.reduce((s, e) => s + e.weight * w, 0) }; });
        const total = Math.min(100, Math.round(rows.reduce((s, r) => s + r.v, 0) * 6));
        return (
          <Panel key={l.id} title={l.name} action={<span className="font-mono text-amber">{total}</span>}>
            <p className="mb-3 text-xs text-fg-muted">{l.description}</p>
            {rows.map((r) => <div key={r.k} className="flex justify-between border-b border-line py-1 text-xs"><span className="font-mono">{r.k} ×{r.w}</span><span className="text-fg-dim">{r.n} records</span></div>)}
          </Panel>
        );
      })}
      <Panel title="Build a custom lens"><p className="text-sm text-fg-muted">Create weighted lenses in <Link to="/settings" className="text-amber underline">Settings → Lens builder</Link>.</p></Panel>
    </div>
  );
}

