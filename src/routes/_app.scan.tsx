import { reviewDiscoveryEvidence } from "@/lib/aetheris/thinking-core";
import { PublicRecords } from "@/components/mp/public-records";
import { linkScanToMember } from "@/lib/mindprint/company-intake";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addReviewedSource, hasVerifiedText, reviewSourceType, samePublicUrl } from "@/lib/mindprint/source-candidate-review";
import type { SearchCandidate } from "@/lib/mindprint/public-search-candidates";
import { toast } from "sonner";
import { Check, Loader2, Upload, AlertTriangle, Plus, X, ExternalLink } from "lucide-react";
import { PageHeader, Panel, btnGhost, btnPrimary, inputCls } from "@/components/mp/kit";
import { ADAPTERS, EXPANSION_TYPES, readUpload } from "@/lib/mindprint/adapters";
import { extractEvidence } from "@/lib/mindprint/extract";
import { autofillTargetKey, mergeAutofillText, mergeAutomaticExpansions, mergeResearchSources, type AutofillText } from "@/lib/mindprint/source-refresh";
import { researchProviderNotices } from "@/lib/mindprint/public-research-notices";
import { mergeDossierBackground, sameDossierSubject } from "@/lib/mindprint/dossier-merge";
import { isUsableScanExpansion, readyAutofillSources } from "@/lib/mindprint/scan-evidence-bridge";
import { buildModel, snapshotOf } from "@/lib/mindprint/model";
import { intakeFlow } from "@/lib/mindprint/research-flow";
import { ResearchFlowPanel } from "@/components/mp/research-flow-panel";
import { duplicateOf } from "@/lib/mindprint/generators";
import { autoResearchPerson, researchCompanyCompetitors, fetchPublicCandidateText, type AutofillResult } from "@/lib/mindprint/autofill.functions";
import { usableCompany } from "@/lib/mindprint/research-attribution";
import { linkedInProfileSlug } from "@/lib/mindprint/public-source-discovery";
import { selectScanDocuments } from "@/lib/mindprint/scan-document-selection";
import { processPortrait } from "@/lib/mindprint/portrait";
import { SubjectAvatar, PhotoCredit } from "@/components/mp/avatar";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { audit, confirmMindprintSave, setState, uid, useStore } from "@/lib/mindprint/store";
import { GOALS, type AppState, type Depth, type Goal, type Mindprint, type SourceDocument, type SourceType } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import OptionWheel from "@/components/ui/option-wheel";

export const Route = createFileRoute("/_app/scan")({
  validateSearch: (s: Record<string, unknown>): { existing?: string; sample?: number; companyWorkspace?: string; companyMember?: string; companyReturn?: "companies" | "company-mindprint" } => ({ existing: typeof s.existing === "string" ? s.existing.slice(0, 140) : undefined, companyReturn: s.companyReturn === "company-mindprint" ? "company-mindprint" : s.companyReturn === "companies" ? "companies" : undefined, sample: s.sample ? Number(s.sample) : undefined, companyWorkspace: typeof s.companyWorkspace === "string" ? s.companyWorkspace : undefined, companyMember: typeof s.companyMember === "string" ? s.companyMember : undefined }),
  head: () => ({
    meta: [
      { title: "New Scan — MINDPRINT" },
      { name: "description", content: "Create an evidence-backed Mindprint from LinkedIn content, documents and public sources." },
      { property: "og:title", content: "New Mindprint scan" },
      { property: "og:description", content: "Paste, upload or connect sources and run the ten-stage analysis pipeline." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Scan,
});

const DEPTHS: Depth[] = ["Quick Scan", "Deep Scan", "Full Intelligence"];

function Scan() {
  const [limit,setLimit]=useState(-1);
  const requests=useRef(0);
  const [used,setUsed]=useState(0);
  function reserveLookup(){
    if(limit>=0 && requests.current>=limit){
      toast.info("Lookup limit reached. Paste a source or adjust the limit.");
      return false;
    }
    setUsed(++requests.current);
    return true;
  }
  const { sample, existing, companyWorkspace, companyMember, companyReturn } = Route.useSearch();
  const workspaces = useStore(s => s.companyWorkspaces);
  const contextWorkspace = workspaces?.find(w => w.id === companyWorkspace && !w.deletedAt);
  const contextMember = contextWorkspace?.members.find(m => m.id === companyMember);
  const navigate = useNavigate();
  const all = useStore((s) => s.mindprints);
  const targetMp = existing ? all.find(m => m.id === existing && !m.demo) : undefined;
  const integrations = useStore((s) => s.integrations);
  const aboutDefault = useStore((s) => s.settings.aboutMe);
  const connected = useMemo(() => new Set(integrations.filter((i) => i.status === "demo_connected").map((i) => i.id)), [integrations]);

  const [name, setName] = useState(""); const [role, setRole] = useState(""); const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [profileDraft, setProfileDraft] = useState<AutofillText>({ text: "", auto: false });
  const [postsDraft, setPostsDraft] = useState<AutofillText>({ text: "", auto: false });
  const profile = profileDraft.text; const posts = postsDraft.text;
  const [uploads, setUploads] = useState<{ name: string; text: string }[]>([]);
  const [expansions, setExpansions] = useState<{ type: SourceType; name: string; url: string; text: string; auto?: boolean }[]>([]);
  const [resumeAfterSave,setResumeAfterSave] = useState(false);
  const [goal, setGoal] = useState<Goal>("Sell"); const [depth, setDepth] = useState<Depth>("Deep Scan");
  const [about, setAbout] = useState(aboutDefault);
  const pendingScan = useRef<{ id: string; slug: string | null; companyLinked: boolean; sourceCount: number; evidenceCount: number; name: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [analysisSnapshot,setAnalysisSnapshot] = useState<{ready:number;extracted:number;sources:{label:string;url?:string}[]}|null>(null);
  const [dupDecision, setDupDecision] = useState<"merge" | "separate" | null>(null);
  const [batch, setBatch] = useState("");
  const queue = useStore((s) => s.queue);

  void sample;
  useEffect(() => {
    if (!contextMember || !contextWorkspace) return;
    if (!contextMember.name.startsWith("Pending scan · ")) setName(contextMember.name); setRole(contextMember.role); setCompany(contextWorkspace.name); if (contextMember.linkedinUrl) setUrl(contextMember.linkedinUrl);
  }, [contextMember?.id, contextWorkspace?.id]);
  const autofill = useServerFn(autoResearchPerson);
  const retrieveCandidate = useServerFn(fetchPublicCandidateText);
  const [filling, setFilling] = useState(false);
  const [researchingCompetitors, setResearchingCompetitors] = useState(false);
  const [filled, setFilled] = useState<AutofillResult | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoSource, setPhotoSource] = useState<"linkedin_public" | "uploaded" | null>(null);
  const [reviewCandidate, setReviewCandidate] = useState<SearchCandidate | null>(null);
  const [reviewText, setReviewText] = useState("");
  const [reviewType, setReviewType] = useState<SourceType>("website");
  const [verified, setVerified] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [focusedSourceUrl, setFocusedSourceUrl] = useState<string | null>(null);
  const [retrievingUrl, setRetrievingUrl] = useState<string | null>(null);
  const [retrievalMessage, setRetrievalMessage] = useState("");
  const candidateRef = useRef<string | null>(null);
  const lastSuccessfulAutofillTarget = useRef<string | null>(null);
  const researchRequestId = useRef(0);
  const inFlightResearch = useRef(false);
  const lastResearchSlug = useRef<string | null>(null);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [researchLoadError, setResearchLoadError] = useState("");
  useEffect(() => {
    if (!targetMp) return;
    setName(targetMp.subject.name);
    setRole(targetMp.subject.role === "Role not provided" ? "" : targetMp.subject.role);
    setCompany(targetMp.subject.company === "Company not provided" ? "" : targetMp.subject.company);
    setUrl(targetMp.subject.linkedinUrl ?? "");
    setGoal(targetMp.goal);
    setDepth(targetMp.depth);
  }, [targetMp?.id]);

  const visibleCandidates = (filled?.candidates ?? []).filter(c => !dismissed.includes(c.url));

  useEffect(() => {
    if (!focusedSourceUrl) return;
    const target = Array.from(document.querySelectorAll<HTMLTextAreaElement>("[data-public-source-url]"))
      .find(x => samePublicUrl(x.dataset.publicSourceUrl || "", focusedSourceUrl));
    if (!target) return;
    target.closest("[data-public-source-card]")?.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus({ preventScroll: true });
    setFocusedSourceUrl(null);
  }, [focusedSourceUrl, expansions]);

  async function retrieveText(candidate: SearchCandidate) {
    if(!reserveLookup())return;
    setRetrievingUrl(candidate.url);
    setRetrievalMessage("");
    try {
      const result = await retrieveCandidate({ data: { url: candidate.url } });
      if (candidateRef.current !== candidate.url) return;
      if (result.ok) setReviewText(current => current.trim() ? current : result.text);
      setRetrievalMessage(result.ok
        ? "Page text retrieved. Verify that it belongs to the subject, then add it."
        : result.error || "Could not retrieve text. Open the page and paste it manually.");
    } catch {
      if (candidateRef.current === candidate.url)
        setRetrievalMessage("Public text could not be retrieved. Open the source and paste it.");
    } finally { setRetrievingUrl(x => x === candidate.url ? null : x); }
  }
  function openCandidate(candidate: SearchCandidate) {
    candidateRef.current = candidate.url;
    const existing = expansions.find(x => samePublicUrl(x.url, candidate.url));
    setReviewCandidate(candidate);
    setReviewType(existing?.type ?? reviewSourceType(candidate.platform));
    setReviewText(existing?.text ?? "");
    setVerified(false);
    setRetrievalMessage("");
    if (!existing?.text.trim()) void retrieveText(candidate);
  }

  function saveReviewedCandidate() {
    if (!reviewCandidate || !verified || !hasVerifiedText(reviewText)) {
      toast.error("Verify the identity and paste at least 30 characters of attributable source text.");
      return;
    }
    const updated = addReviewedSource(expansions, reviewCandidate, reviewText, reviewType);
    if (updated === expansions) {
      toast.error("The source URL is invalid. Please review it.");
      return;
    }
    const sourceUrl = reviewCandidate.url;
    setExpansions(updated);
    setReviewCandidate(null);
    candidateRef.current = null;
    setReviewText("");
    setVerified(false);
    setFocusedSourceUrl(sourceUrl);
    toast.success("Source text added. Review the source below before running the scan.");
  }


  async function onPhotoUpload(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    try {
      setPhotoUrl(await processPortrait(f)); setPhotoSource("uploaded");
      toast.success("Photo added — saved with this Mindprint.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not read that image."); }
  }

  async function runAutofill(
    target = url,
    overrideHints?: { name?: string; company?: string; role?: string },
    forceRefresh = false,
  ): Promise<boolean> {
    const slug = linkedInProfileSlug(target);
    const previousProfile = lastResearchSlug.current;
    const switchingPerson = !!slug && !!previousProfile && previousProfile !== slug;
    const suppliedName = overrideHints?.name ?? (switchingPerson ? "" : name.trim());
    const suppliedCompany = overrideHints?.company ?? (switchingPerson ? "" : company.trim());
    const suppliedRole = overrideHints?.role ?? (switchingPerson ? "" : role.trim());
    if (target.trim() && !slug) {
      toast.error("Use a valid LinkedIn profile URL, such as linkedin.com/in/username.");
      return false;
    }
    if (!slug && suppliedName.trim().split(/\s+/).filter(Boolean).length < 2) {
      toast.error("Paste a LinkedIn profile URL or enter the person's full name.");
      return false;
    }
    if (inFlightResearch.current) {
      toast.info("Research is already running. Try Load again after it completes.");
      return false;
    }
    if(!reserveLookup())return false;
    if (switchingPerson) {
      setName(""); setCompany(""); setRole("");
      setProfileDraft({ text: "", auto: false });
      setPostsDraft({ text: "", auto: false });
      setExpansions([]); setPhotoUrl(null); setPhotoSource(null);
      lastSuccessfulAutofillTarget.current = null;
      setDupDecision(null);
    }
    lastResearchSlug.current = slug;
    inFlightResearch.current = true;
    const requestId = ++researchRequestId.current;
    const canonical = slug ? "https://www.linkedin.com/in/" + slug : "";
    setFilling(true);
    setFilled(null);
    setResearchLoadError("");
    try {
      const ask = { url: canonical, name: suppliedName.trim(), company: suppliedCompany.trim(), role: suppliedRole.trim(), forceRefresh };
      let result: AutofillResult;
      try {
        result = await autofill({ data: { ...ask,
          deepResearch: depth !== "Quick Scan",
        } });
      } catch (first) {
        // A long first pass can be cut off by the host or a phone network.
        // Pages it fetched are cached, so one quick pass usually finishes.
        const reason = first instanceof Error ? first.message : "";
        if (requestId !== researchRequestId.current || /401|403|unauthoriz|unlock|429|quota|rate.limit|402/i.test(reason)) throw first;
        console.warn("[mindprint scan] first research pass failed; retrying quick pass", reason.slice(0, 180));
        toast.info("The first research pass was cut off. Retrying with the pages already found…");
        result = await autofill({ data: { ...ask, deepResearch: false } });
      }
      if (requestId !== researchRequestId.current) return false;
      setFilled(result);
      if (!result.ok) {
        const message = result.error || "Research sources are unavailable. Your input was kept so you can retry.";
        setResearchLoadError(message);
        toast.error(message);
        return false;
      }
      // Preserve user-entered values when the research result is incomplete.
      if (result.name) setName(result.name);
      if (result.role) setRole(result.role);
      if (result.company) setCompany(result.company);
      if (result.photoUrl) { setPhotoUrl(result.photoUrl); setPhotoSource("linkedin_public"); }
      // Search listings are identity context only. Do not import their
      // headline or snippet as if it were an authored LinkedIn profile.
      const li = result.sources.filter(source => source.kind === "linkedin" &&
        source.evidenceClass !== "search_excerpt" &&
        !source.title.startsWith("Search result corroboration:"));
      const foundProfile = [result.about, ...li.flatMap(source => source.excerpts)].filter(Boolean).join("\n\n");
      const sourceKey = autofillTargetKey(canonical || li[0]?.url || "", result.name || suppliedName, result.company || suppliedCompany);
      const targetChanged = lastSuccessfulAutofillTarget.current !== null && lastSuccessfulAutofillTarget.current !== sourceKey;
      setProfileDraft(current => mergeAutofillText(current, foundProfile, sourceKey));
      setPostsDraft(current => mergeAutofillText(current,
        result.sources.some(source => source.kind === "linkedin_post") ? "" : result.posts.join("\n\n"), sourceKey));
      const newSources = readyAutofillSources(result.sources, result.graphEvidence);
      setExpansions(current => mergeAutomaticExpansions(current, newSources, targetChanged));
      lastSuccessfulAutofillTarget.current = sourceKey;
      const totalReady = newSources.length;
      const hasProfileOrPosts = !!(foundProfile.trim() || result.posts.length);
      // Honor the chosen research depth in a single server request instead
      // of spending the quick-pass budget before starting the same scan again.
      if (!totalReady && !hasProfileOrPosts) {
        const message = "Research did not retrieve attributable source text. Missing categories will remain unverified. Add public source documents or try another confirmed employer.";
        setResearchLoadError(message);
        toast.info(message);
        return false;
      }
      toast.success(totalReady + " source(s) ready from public research. Review source coverage before generating an Intel report.");
      return true;
    } catch (cause) {
      if (requestId !== researchRequestId.current) return false;
      const original = cause instanceof Error ? cause.message : "";
      const message = /load failed|failed to fetch|networkerror|network connection/i.test(original)
        ? "The connection dropped while research was running. Your URL is preserved. Keep the app open on a stable connection and retry."
        : /timeout|abort|504|502|503|524/i.test(original)
        ? "Research timed out. The URL is still here. Retry with the person's name and company, or save the URL for later."
        : /401|403|unauthoriz|unlock/i.test(original)
          ? "Research access was rejected. Unlock Mindprint again, then retry."
          : /429|quota|rate.limit|402/i.test(original)
            ? "The research provider is rate-limited or out of credits. Retry later or save the URL without running a paid scan."
            : "The research service could not load this person. Your URL is preserved. Retry or save it for later.";
      setResearchLoadError(message);
      console.error("[mindprint scan] public research request failed", original.slice(0, 180));
      toast.error(message);
      return false;
    } finally {
      if (requestId === researchRequestId.current) {
        inFlightResearch.current = false;
        setFilling(false);
      }
    }
  }

  async function loadQueuedEntry(entry: { id: string; input: string }) {
    if (inFlightResearch.current) {
      toast.info("Wait for the current research to finish before loading another entry.");
      return;
    }
    const target = entry.input.trim();
    const slug = linkedInProfileSlug(target);
    if (!slug) {
      setName(target);
      setUrl("");
      setActiveQueueId(entry.id);
      toast.info("Name loaded. Add the person's company or role, then run public research.");
      return;
    }
    const canonical = "https://www.linkedin.com/in/" + slug;
    const otherSubject = !!(url.trim() || name.trim() || company.trim() || role.trim()) && linkedInProfileSlug(url) !== slug;
    if (otherSubject) {
      // Never silently mix the previous person's text and sources into a new Mindprint.
      setName(""); setRole(""); setCompany("");
      setProfileDraft({ text: "", auto: false });
      setPostsDraft({ text: "", auto: false });
      setExpansions([]);
      setFilled(null);
      lastSuccessfulAutofillTarget.current = null;
      setDupDecision(null);
      setPhotoUrl(null);
      setPhotoSource(null);
    }
    lastResearchSlug.current = slug;
    setUrl(canonical);
    setActiveQueueId(entry.id);
    // Use no prior person's identity as hints. Keep the queue entry for retry
    // and remove it only after the Mindprint is actually saved.
    await runAutofill(canonical, otherSubject ? { name: "", company: "", role: "" } : undefined);
  }

  function queueUrlForLater() {
    const slug = linkedInProfileSlug(url);
    if (!slug) {
      toast.error("Enter a valid LinkedIn profile URL before saving it for later.");
      return;
    }
    const canonical = "https://www.linkedin.com/in/" + slug;
    if (queue.some(item => linkedInProfileSlug(item.input) === slug)) {
      toast.info("This LinkedIn URL is already saved in the scan queue.");
      return;
    }
    setState(state => ({
      ...state,
      queue: [{ id: uid("q"), input: canonical, status: "awaiting_content" as const, createdAt: new Date().toISOString() }, ...state.queue],
    }));
    toast.success("LinkedIn URL saved to the queue. No research credits were used.");
  }

  const dup = duplicateOf(name, url, all);
  const readyExpansions = expansions.filter(isUsableScanExpansion);
  const hasContent = !!(profile.trim() || posts.trim() || uploads.length || readyExpansions.length);

  async function onUpload(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files)) {
      const text = await readUpload(f);
      if (!text.trim()) { toast.error(`${f.name}: no extractable text. Try TXT/CSV/JSON or paste the content.`); continue; }
      setUploads((u) => [...u, { name: f.name, text }]);
    }
  }

  const researchCompetitors = useServerFn(researchCompanyCompetitors);
  async function loadCompetitors() {
    if (!usableCompany(company) || researchingCompetitors) return;
    if(!reserveLookup())return;
    setResearchingCompetitors(true);
    try {
      const result = await researchCompetitors({ data: { company: company.trim() } });
      setFilled(current => current ? { ...current, competitiveLandscape: result } : current);
      toast.info(result.competitors.length + " corroborated competitor(s) found. You can now save the Mindprint.");
    } catch {
      toast.error("Competitor lookup did not complete. Person research remains ready to save.");
    } finally { setResearchingCompetitors(false); }
  }
  async function finishSavedScan() {
    const pending = pendingScan.current;
    if (!pending) return;
    await confirmMindprintSave(pending.id);
    pendingScan.current = null;
    if (pending.slug) setState(state => ({ ...state, queue: state.queue.filter(item => linkedInProfileSlug(item.input) !== pending.slug) }));
    setActiveQueueId(null);
    toast.success("Mindprint saved to cloud. " + pending.sourceCount + " sources and " + pending.evidenceCount + " evidence records.");
    if (companyWorkspace && companyMember) {
      audit(pending.companyLinked ? "Linked company member scan; authorization pending" : "Company scan saved; manual linking required", pending.name);
      toast.info(pending.companyLinked ? "Linked to company member. Authorize inclusion in Team." : "Scan saved. Return to Team and link the saved Mindprint manually.");
      navigate({ to: companyReturn === "company-mindprint" ? "/company-mindprint" : "/companies", search: { workspace: companyWorkspace, tab: "Team" } });
      return;
    }
    navigate({ to: "/mindprints/$id", params: { id: pending.id }, search: { view: resumeAfterSave ? "resume" : "intelligence" } });
  }

  async function run() {
    // The first verified sources are enough to save. Optional extended research
    // must never lock the user out of a report that is already ready.
    if (running || filling) return;
    if (pendingScan.current) {
      setRunning(true);
      try { await finishSavedScan(); }
      catch { setRunning(false); toast.error("Cloud save not confirmed. Retry Analyze & Save; no new research is needed."); }
      return;
    }
    if (!name.trim()) { toast.error("Add the subject's name."); return; }
    if (existing && !targetMp) { toast.error("Saved Mindprint not found."); return; }
    const mergeTarget = targetMp || (dupDecision === "merge" ? dup : undefined);
    if (mergeTarget && !sameDossierSubject(mergeTarget.subject, { name, linkedinUrl: url })) {
      toast.error("This scan identifies a different person. Create a separate Mindprint for their research.");
      return;
    }
    if (!hasContent) { toast.error("No attributable text available. Review a source before analyzing."); return; }
    if (dup && !dupDecision && !targetMp) { toast.warning("Possible duplicate — choose merge or create separate."); return; }
    setRunning(true); setAnalysisSnapshot(null);
    try {
    const ctx = { connected };
    const ingestedPosts = ADAPTERS[2].ingest({ text: posts }, ctx);
    const postSources = postsDraft.auto ? {
      ...ingestedPosts,
      documents: ingestedPosts.documents.map(source => ({ ...source, name: source.name.replace("Pasted", "Public"), observationType: "observed" as const })),
      message: ingestedPosts.documents.length ? "Public posts ingested as observed." : "",
    } : ingestedPosts;
    const results = [
      ADAPTERS[0].ingest({ url }, ctx),
      profileDraft.auto
        ? ADAPTERS[6].ingest({ text: profile, url, type: "linkedin_manual", observationType: "observed", name: "Public LinkedIn profile" }, ctx)
        : ADAPTERS[1].ingest({ text: profile, url }, ctx),
      postSources,
      ...uploads.map((u) => ADAPTERS[3].ingest({ text: u.text, name: u.name }, ctx)),
      ...readyExpansions.map((e) => ADAPTERS[6].ingest({ text: e.text, type: e.type, name: e.name || e.type, url: e.url, observationType: e.auto ? "observed" : "user_provided" }, ctx)),
    ];
    const { selected: used } = selectScanDocuments(results, uploads.length, depth);
    if (!used.length) { setRunning(false); toast.error("No readable content. Add a source before analyzing."); return; }
    // Person scan/save must never wait on optional competitor lookup:
    // that endpoint makes several sequential public searches and can exceed
    // the request lifetime. Operators can request it separately if needed.
    const companyName = company.trim();
    const competitiveLandscape = filled?.competitiveLandscape?.company.toLowerCase() === companyName.toLowerCase()
      ? filled.competitiveLandscape : undefined;
    const evidence = extractEvidence(used);
    setAnalysisSnapshot({ready:used.length,extracted:evidence.length,sources:used.map(d=>({label:d.name,url:d.url}))});
    // The source extraction above is synchronous. Do not imitate ten timed
    // stages or claim that downstream reports already ran.
    // A headshot is optional. Do not make a finished person's evidence wait
    // on an additional LinkedIn photo request at the final Save step.
    const savedPortrait = photoUrl;
    let id: string;
    let companyLinked = false;
    const linkCompany = (s: AppState, scanId: string): AppState => {
      if (!companyWorkspace || !companyMember) return s;
      const mp = s.mindprints.find(m => m.id === scanId);
      if (!mp) return s;
      const r = linkScanToMember(s, companyWorkspace, companyMember, mp, new Date().toISOString());
      companyLinked = r.linked; return r.state;
    };
    if (targetMp || (dup && dupDecision === "merge")) {
      id = targetMp?.id ?? dup!.id;
      setState((s) => linkCompany({ ...s, mindprints: s.mindprints.map((m) => {
        if (m.id !== id) return m;
        // Never overwrite an existing portrait — especially an uploaded one — during refresh.
        const keepPhoto = m.subject.photoUrl && (m.subject.photoSource === "uploaded" || !savedPortrait);
        const subject = keepPhoto ? m.subject : { ...m.subject, ...(savedPortrait ? { photoUrl: savedPortrait, photoSource: photoSource ?? "linkedin_public" } : {}) };
        const refreshed = mergeResearchSources(m.sources, m.evidence, used);
        const merged = { ...m, subject: { ...subject, name: name.trim() || m.subject.name, role: role.trim() || m.subject.role, company: company.trim() || m.subject.company },
          dossier: mergeDossierBackground(m.dossier, filled?.dossier, { previousSubject: m.subject, incomingSubject: { name, linkedinUrl: url } }),
          researchGraph: filled?.graphEvidence ?? m.researchGraph,
          competitiveLandscape: competitiveLandscape && competitiveLandscape.company.toLowerCase() === (company.trim() || m.subject.company).toLowerCase()
            ? competitiveLandscape
            : (companyName.toLowerCase() === m.subject.company.toLowerCase() ? m.competitiveLandscape : undefined),
          sources: refreshed.sources, evidence: refreshed.evidence, updatedAt: new Date().toISOString() };
        const snap = { id: uid("snap"), date: m.updatedAt, ...snapshotOf(m, buildModel(m)) };
        return { ...merged, snapshots: [...m.snapshots, snap] };
      }) }, id));
      audit("Merged new sources into Mindprint", targetMp?.subject.name ?? dup?.subject.name);
    } else {
      id = uid("mp");
      const mp: Mindprint = {
        id, subject: { name: name.trim(), role: role.trim() || "Role not provided", company: company.trim() || "Company not provided", headline: [role, company].filter(Boolean).join(", ") || "Headline not provided", linkedinUrl: url || undefined, ...(photoUrl ? { photoUrl, photoSource: photoSource ?? "linkedin_public" } : {}) },
        goal, depth, sources: used, evidence, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), demo: false, favorite: false, pinned: false,
        dossier: filled?.dossier ?? undefined, researchGraph: filled?.graphEvidence, competitiveLandscape, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced", aboutMe: about,
      };
      setState((s) => linkCompany({ ...s, mindprints: [mp, ...s.mindprints] }, mp.id));
      audit("Created Mindprint", mp.subject.name);
    }
    // Do not remove the queued URL or navigate until the database acknowledges this profile.
    pendingScan.current = { id, slug: linkedInProfileSlug(url), companyLinked, sourceCount: used.length, evidenceCount: evidence.length, name };
    await finishSavedScan();
    } catch (cause) {
      // A failed optional step must not strand the user on the analyzing screen.
      // Preserve research inputs so a second attempt never needs a new scrape.
      console.error("[mindprint scan] save pipeline failed",
        cause instanceof Error ? cause.message.slice(0, 200) : "unknown");
      setRunning(false);
      toast.error(pendingScan.current ? "Cloud save not confirmed. Retry Analyze & Save; no new research is needed." : "Mindprint could not be saved. Your source text is still here. Retry Analyze & Save.");
    }
  }

  function addBatch() {
    const lines = batch.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setState((s) => ({ ...s, queue: [...lines.map((l) => ({ id: uid("q"), input: l, status: "awaiting_content" as const, createdAt: new Date().toISOString() })), ...s.queue] }));
    setBatch(""); toast.success(`${lines.length} target(s) queued.`);
  }

  if (running) {
    const snapshot=analysisSnapshot??(pendingScan.current?{ready:pendingScan.current.sourceCount,extracted:pendingScan.current.evidenceCount,sources:[]}:null);
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader eyebrow="Analysis pipeline" title={`Building Mindprint: ${name}`} description={`${depth} · Goal: ${goal}`} />
        <ResearchFlowPanel flow={intakeFlow({name,role,company,phase:snapshot?"saving":"extracting",ready:snapshot?.ready,extracted:snapshot?.extracted,sources:snapshot?.sources})}/>
      </div>
    );
  }

  return (
    <div>
      <PageHeader eyebrow="New Scan" title={targetMp ? "Update Mindprint Research" : "Create a Mindprint"} description="Corroborated public pages are retrieved and attached automatically. Only uncertain identities remain optional."
/>
      {(filling||filled||researchLoadError)&&<div className="mb-5">
        <ResearchFlowPanel flow={intakeFlow({name,role,company,phase:filling?"searching":researchLoadError||!filled?.ok?"limited":"review",stats:filled?.researchStats,
          ready:readyExpansions.length+uploads.length+(profile.trim()?1:0)+(posts.trim()?1:0),
          sources:readyExpansions.map(e=>({label:e.name||e.type,url:e.url}))})}/>
      </div>}
      <div className="mb-5 rounded-lg border border-line bg-panel p-4 text-sm">
        <label>Public research limit <select className={inputCls+" ml-1 max-w-full"} value={limit} onChange={e=>setLimit(Number(e.target.value))}>
          <option value={-1}>Standard</option><option value={0}>Pasted and uploaded sources only</option>
          {[1,3,5,10].map(n=><option key={n} value={n}>{n} lookup{n===1?"":"s"}</option>)}
        </select></label>
        <p className="mt-2 text-xs text-fg-muted">{used} lookups started on this page. Includes person, competitor and page retrieval requests. One lookup can use several provider calls. Reloading resets this limit.</p>
      </div>
      {!(companyWorkspace && companyMember) && <label className="mb-5 flex cursor-pointer items-start gap-3 rounded-lg border border-amber/40 bg-gradient-to-r from-amber/10 to-sky-400/10 p-4 text-sm">
        <input type="checkbox" className="mt-1 accent-[var(--amber)]" checked={resumeAfterSave} onChange={e=>setResumeAfterSave(e.target.checked)} />
        <span><strong>Build a résumé after this scan</strong><span className="mt-1 block text-xs text-fg-muted">Use a profile link, public bio or pasted work history. Review the draft after you save the Mindprint. No existing résumé required.</span></span>
      </label>}
      {targetMp && <div className="mb-6 rounded border border-amber/50 p-3 text-sm">Updating <strong>{targetMp.subject.name}</strong>. Existing sources and evidence are preserved.</div>}
      {contextWorkspace && contextMember && <div className="mb-6 border border-line p-4 text-sm">Company scan: {contextWorkspace.name} / {contextMember.name}. Saving returns to Team and links this report; inclusion requires authorization. <Link to="/companies" search={{ workspace: contextWorkspace.id, tab: "Team" }} className="text-amber underline">Return to Team</Link></div>}
      <Dialog open={reviewCandidate !== null} onOpenChange={open => { if (!open) { candidateRef.current = null; setReviewCandidate(null); setVerified(false); setRetrievalMessage(""); } }}>
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto bg-panel p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Review and add public source</DialogTitle>
            <DialogDescription>Verify this is the correct person's public profile. The search snippet is not sufficient evidence.</DialogDescription>
          </DialogHeader>
          {reviewCandidate && <div className="space-y-4">
            <div className="rounded border border-line p-3 text-xs">
              <div className="font-mono text-amber">{reviewCandidate.platform} · {reviewCandidate.provider} · Unverified result</div>
              <p className="mt-2 break-words font-medium">{reviewCandidate.title}</p>
              <a href={reviewCandidate.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 break-all text-amber underline">
                <ExternalLink className="h-3.5 w-3.5 shrink-0" /> Open source in a new tab
              </a>
              <button type="button" disabled={retrievingUrl === reviewCandidate.url}
                className={cn(btnGhost, "mt-3 min-h-10 text-xs")} onClick={() => void retrieveText(reviewCandidate)}>
                {retrievingUrl === reviewCandidate.url ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {retrievingUrl === reviewCandidate.url ? "Retrieving…" : "Retrieve page text"}
              </button>
              {reviewCandidate.snippet && <p className="mt-2 break-words text-fg-muted">Search snippet (not saved as evidence): {reviewCandidate.snippet}</p>}
            </div>
            <label className="block text-xs text-fg-muted">Type of source
              <select value={reviewType} onChange={e => setReviewType(e.target.value as SourceType)} className={cn(inputCls, "mt-1")}>
                {EXPANSION_TYPES.map(t => <option key={t.type} value={t.type}>{t.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-fg-muted">Verified source text
              <textarea className={cn(inputCls, "mt-1 min-h-40 w-full")} value={reviewText}
                onChange={e => setReviewText(e.target.value)} maxLength={16000}
                placeholder="After confirming the identity, copy the person's attributable public post, biography or transcript text here." />
            </label>
            <label className="flex items-start gap-2 text-xs leading-5 text-fg-muted">
              <input type="checkbox" className="mt-1" checked={verified} onChange={e => setVerified(e.target.checked)}/>
              <span>I checked the original source and confirmed it belongs to the person being scanned. I have permission or a legitimate basis to use this public text.</span>
            </label>
            {retrievingUrl === reviewCandidate.url && <p className="flex items-center gap-2 text-xs text-amber"><Loader2 className="h-4 w-4 animate-spin" /> Fetching readable public page content…</p>}
            {retrievalMessage && <p aria-live="polite" className="text-xs leading-5 text-amber">{retrievalMessage}</p>}
            <p className="text-xs text-fg-muted">{reviewText.trim().length} characters · Minimum 30 · Confirm attribution before adding.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={cn(btnGhost, "min-h-10")} onClick={() => setReviewCandidate(null)}>Cancel</button>
              <button type="button" className={cn(btnPrimary, "min-h-10")} disabled={!verified || !hasVerifiedText(reviewText)}
                onClick={saveReviewedCandidate}><Check className="h-4 w-4" /> Add verified source</button>
            </div>
          </div>}
        </DialogContent>
      </Dialog>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Search public professional sources" eyebrow="01">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className={inputCls} placeholder="LinkedIn link (optional) — or use full name and company below" value={url} onChange={(e) => setUrl(e.target.value)} onPaste={(e) => { const pasted = e.clipboardData.getData("text").trim(); if (/linkedin\.com\/in\//i.test(pasted)) { e.preventDefault(); setUrl(pasted); if (!inFlightResearch.current) void runAutofill(pasted); } }} onKeyDown={(e) => { if (e.key === "Enter") void runAutofill(); }} aria-label="Optional LinkedIn URL" />
              <button className={cn(btnPrimary, "shrink-0")} type="button" onClick={() => void runAutofill(url, undefined, !!filled?.ok)} disabled={filling}>{filling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{filling ? (depth === "Quick Scan" ? "Finding sources…" : "Researching public sources…") : filled?.ok ? "Sync & Research Again (deep)" : "Research Public Web"}</button>
            </div>
            <p className="mt-2 text-xs text-fg-dim">Paste a LinkedIn profile link to start searching LinkedIn and the wider public web automatically. You can also enter a full name and company to research without LinkedIn.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" className={cn(btnGhost, "min-h-10 text-xs")} onClick={queueUrlForLater} disabled={!linkedInProfileSlug(url)}>
                Save URL for later (no research credits)
              </button>
              {activeQueueId && <span className="text-xs text-fg-muted">Queued entry retained until Mindprint is saved.</span>}
            </div>
            {researchLoadError && <div role="alert" className="mt-3 rounded border border-amber/40 bg-amber/5 p-3 text-sm leading-6 text-fg">
              <p>{researchLoadError}</p>
              <p className="mt-2 text-xs text-fg-muted">The URL has not been discarded. You can retry, enter the person's company or role, or save the URL without scanning.</p>
            </div>}
            {filled && (filled.ok || filled.researchStats || filled.error) && (
              <section className="mt-3 rounded-sm border border-line px-3 py-3 text-xs" aria-label="Research results">
                {filled.sources.length ? <>
                  <strong className="text-sm text-fg">Research sources</strong>
                  <ul className="mt-2 space-y-1">
                    {filled.sources.slice(0, 3).map((source, i) => <li key={source.url + ":" + i}>
                      <a href={source.url} target="_blank" rel="noopener noreferrer"
                        className="break-words text-amber underline">{source.title}</a>
                    </li>)}
                  </ul>
                </> : <>
                  <p className="text-sm font-medium text-fg">{url.trim() ? "This LinkedIn profile was not verified. Add the company or role and search again, or paste a professional statement below." : "Add the person's full name and company, or paste a professional statement below."}</p>
                  <p className="mt-1 text-xs text-fg-muted">A LinkedIn address alone may not expose readable professional writing.</p>
                </>}
                {usableCompany(company) && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <button type="button" className={cn(btnGhost, "min-h-9")} disabled={researchingCompetitors} onClick={() => void loadCompetitors()}>
                    {researchingCompetitors ? "Finding competitors…" : "Find 3 competitors (optional)"}
                  </button>
                  <span className="text-fg-muted">Optional company research never blocks saving this person.</span>
                  {filled.competitiveLandscape && <span className="text-amber">{filled.competitiveLandscape.competitors.length} corroborated competitor(s)</span>}
                </div>}
                {filled.graphEvidence && <div className="mt-3 rounded-lg border border-[#d39266]/30 bg-[#d39266]/5 p-3" aria-label="Source-verified research graph">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-fg">Verified research graph</strong>
                    <span className="font-mono text-[10px] uppercase text-amber">{filled.graphEvidence.facts.length} extracted facts · {filled.graphEvidence.engine === "scrapegraphai" ? "ScrapeGraphAI + local" : "Local evidence graph"}</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-fg-muted">Quoted directly from identity-matched public webpages. These facts supplement existing Mindprint sources and are not psychological diagnoses or confirmed business outcomes.</p>
                  {filled.graphEvidence.facts.length ? <div className="mt-3 grid gap-2">
                    {filled.graphEvidence.facts.slice(0, 6).map((fact, index) => <div key={fact.sourceUrl + ":" + index} className="min-w-0 rounded border border-line bg-black/20 p-3">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-amber">{fact.kind}</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-fg">“{fact.quote}”</p>
                      <a className="mt-2 block break-all text-xs text-amber underline" href={fact.sourceUrl} target="_blank" rel="noopener noreferrer">{fact.sourceTitle}</a>
                    </div>)}
                  </div> : <p className="mt-3 text-xs text-fg-muted">No exact-quote findings passed verification. Existing retrieved sources remain available.</p>}
                </div>}
                <details className="mt-3 border-t border-line pt-2 text-fg-muted">
                  <summary className="cursor-pointer text-xs text-amber">
                    Research diagnostics and source details
                  </summary>
                  <div className="mt-3 space-y-2 leading-5">
                    {filled.error && !filled.ok && <p role="alert" className="text-amber">{filled.error}</p>}
                    <p className="border-l-2 border-amber/50 pl-2">Thinking Core: {reviewDiscoveryEvidence(filled.sources ?? []).nextAction}</p>
                    {researchProviderNotices(filled, { includeProvider: true }).map(notice =>
                      <p key={notice} className="border-l-2 border-amber/50 pl-2">{notice}</p>)}
                    {filled.researchStats && <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {([
                        ["Discovered", filled.researchStats.discovered],
                        ["Attached", filled.researchStats.autoAdded ?? filled.researchStats.attributed],
                        ["Excluded", filled.researchStats.excluded ?? 0],
                        ["Review", filled.researchStats.forReview],
                        ["Reused pages", filled.researchStats.cacheHits ?? 0],
                        ["Updated pages", filled.researchStats.cacheWrites ?? 0],
                      ] as const).map(([label, count]) =>
                        <div key={label} className="border border-line p-2">
                          <dt>{label}</dt><dd className="font-mono text-fg">{count}</dd>
                        </div>)}
                    </dl>}
                    {filled.researchStats?.extractorConfigured === false &&
                      <p>Page extraction is not configured. Ask the administrator to connect a retrieval service.</p>}
                    {filled.sources.length ? <ul className="space-y-1">
                      {filled.sources.map((source, i) => <li key={source.url + i}>
                        <a href={source.url} target="_blank" rel="noopener noreferrer" className="break-words text-amber underline">{source.title}</a>
                      </li>)}
                    </ul> : <p>No identity-matched full source text was attached. Search previews are not treated as evidence.</p>}
                  </div>
                </details>
              </section>
            )}
            {visibleCandidates.length > 0 && <details className="mt-3 rounded-sm border border-line p-3 text-xs">
              <summary className="cursor-pointer font-mono text-xs text-amber">Optional: {visibleCandidates.length} uncertain identity match(es), not added</summary>
              <p className="my-3 leading-5 text-fg-muted">These matches do not have enough corroboration to attach automatically. They are excluded from the scan unless you explicitly verify them.</p>
              {visibleCandidates.length === 0 ? <p className="text-fg-muted">No candidates left to review.</p> :
                <ul className="space-y-3">{visibleCandidates.map(candidate => {
                  const existing = expansions.find(x => samePublicUrl(x.url, candidate.url));
                  return <li key={candidate.url} className="min-w-0 rounded-sm border border-line-strong p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-amber">{candidate.platform} · {candidate.provider}</span>
                      <span className="font-mono text-fg-dim">{existing?.text.trim() ? "Source added to form" : "Identity unverified"}</span>
                    </div>
                    <a href={candidate.url} target="_blank" rel="noopener noreferrer" className="mt-2 block break-words text-fg hover:text-amber hover:underline">{candidate.title}</a>
                    {candidate.snippet && <p className="mt-1 break-words leading-5 text-fg-muted">{candidate.snippet}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button type="button" className={cn(btnGhost, "min-h-10 py-2 text-xs")} onClick={() => openCandidate(candidate)}>
                        {existing?.text.trim() ? "Review / Edit Source" : "Review / Add Source Text"}
                      </button>
                      <a href={candidate.url} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, "inline-flex min-h-10 items-center gap-2 py-2 text-xs")}>
                        <ExternalLink className="h-3.5 w-3.5" /> Open profile
                      </a>
                      <button type="button" className="min-h-10 rounded border border-line px-3 py-2 text-xs text-fg-muted hover:text-fg"
                        onClick={() => setDismissed(old => [...old, candidate.url])}>Not this person</button>
                    </div>
                  </li>;
                })}</ul>}
            </details>}
          </Panel>

          <Panel title="Subject" eyebrow="02">
            <div className="grid gap-3 sm:grid-cols-3">
              <input className={inputCls} placeholder="Full name *" value={name} onChange={(e) => setName(e.target.value)} aria-label="Full name" />
              <input className={inputCls} placeholder="Role" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role" />
              <input className={inputCls} placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Company" />
            </div>
            <div className="mt-4 flex items-center gap-3">
              <SubjectAvatar subject={{ name: name || "?", photoUrl: photoUrl ?? undefined }} className="h-14 w-14 text-base" />
              <div>
                <div className="flex flex-wrap gap-2">
                  <label className={cn(btnGhost, "cursor-pointer py-1 text-xs")}><Upload className="h-3.5 w-3.5" />Upload photo<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void onPhotoUpload(e.target.files); e.target.value = ""; }} /></label>
                  {photoUrl && <button className={cn(btnGhost, "py-1 text-xs")} onClick={() => { setPhotoUrl(null); setPhotoSource(null); }}><X className="h-3.5 w-3.5" />Remove photo</button>}
                </div>
                <PhotoCredit source={photoSource ?? undefined} />
                {!photoUrl && <p className="mt-1.5 text-xs text-fg-dim">Optional. Autofill uses the public LinkedIn photo when available; otherwise initials are shown.</p>}
              </div>
            </div>
            {dup && (
              <div className="mt-4 rounded-sm border border-gold/40 bg-gold/10 p-3 text-sm">
                <div className="flex items-center gap-2 text-gold-2"><AlertTriangle className="h-4 w-4" />Possible duplicate: {dup.subject.name} ({dup.subject.company})</div>
                <div className="mt-2 flex gap-2">
                  {(["merge", "separate"] as const).map((d) => <button key={d} onClick={() => setDupDecision(d)} className={cn(btnGhost, "py-1 text-xs", dupDecision === d && "border-amber text-amber")}>{d === "merge" ? "Merge into existing" : "Create separate"}</button>)}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Evidence sources" eyebrow="03">
            <PublicRecords key={JSON.stringify([name,company,url])} name={name} sources={expansions} add={source => setExpansions(current => current.some(s => samePublicUrl(s.url, source.url)) ? current : [...current, source])} />
            <label className="eyebrow mb-1.5 block">Profile text / About section</label>
            <textarea className={cn(inputCls, "min-h-28")} value={profile} onChange={(e) => setProfileDraft({ text: e.target.value, auto: false })} placeholder="Paste headline, About section and experience…" />
            <label className="eyebrow mb-1.5 mt-4 block">Posts & comments (separate with a blank line)</label>
            <textarea className={cn(inputCls, "min-h-28")} value={posts} onChange={(e) => setPostsDraft({ text: e.target.value, auto: false })} placeholder="Paste recent posts or comments…" />
            <div className="mt-4">
              <label className={cn(btnGhost, "cursor-pointer")}><Upload className="h-4 w-4" />Upload PDF / TXT / CSV / JSON<input type="file" multiple accept=".pdf,.txt,.csv,.json" className="hidden" onChange={(e) => onUpload(e.target.files)} /></label>
              <div className="mt-2 flex flex-wrap gap-2">{uploads.map((u, i) => <span key={i} className="flex items-center gap-1 rounded-sm border border-line px-2 py-1 text-xs">{u.name}<button aria-label="Remove" onClick={() => setUploads((x) => x.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button></span>)}</div>
            </div>
          </Panel>

          <Panel id="public-source-expansions" title="Public-source expansion" eyebrow="04 · Optional" action={
            <select className="rounded-sm border border-line-strong bg-panel-2 px-2 py-1 text-xs" value="" onChange={(e) => { const t = EXPANSION_TYPES.find((x) => x.type === e.target.value); if (t) setExpansions((x) => [...x, { type: t.type, name: t.label, url: "", text: "" }]); }} aria-label="Add source">
              <option value="">+ Add source</option>{EXPANSION_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
            </select>}>
            {!expansions.length && <p className="text-sm text-fg-muted">Add a company bio, article, podcast or video transcript, X posts or meeting notes. Autofill adds these automatically when it finds them.</p>}
            <div className="space-y-4">
              {expansions.map((ex, i) => (
                <div key={i} data-public-source-card className="rounded-sm border border-line p-3">
                  <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-amber">{ex.name}</span><button aria-label="Remove source" onClick={() => setExpansions((x) => x.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button></div>
                  <input className={inputCls} placeholder="Source URL (optional)" value={ex.url} onChange={(e) => setExpansions((x) => x.map((y, j) => j === i ? { ...y, url: e.target.value, auto: false } : y))} />
                  <textarea data-public-source-url={ex.url} className={cn(inputCls, "mt-2 min-h-20")} placeholder="Paste verified source text (search snippets alone are not enough)" value={ex.text} onChange={(e) => setExpansions((x) => x.map((y, j) => j === i ? { ...y, text: e.target.value, auto: false } : y))} />
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Goal & depth" eyebrow="05">
            <p className="mb-3 text-xs leading-relaxed text-fg-muted">Scroll, drag, or use arrow keys. The amber band identifies the active choice.</p>
             <div className="space-y-4">
               <div>
                 <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-amber">Objective</span><span className="font-mono text-[11px] text-amber">{goal}</span></div>
                 <div className="ms-option-panel relative h-48 overflow-hidden">
                   <div className="ms-wheel-target pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2" />
                   <OptionWheel items={[...GOALS]} defaultSelected={GOALS.indexOf(goal)} onChange={(_, value) => setGoal(value as Goal)} fontSize={1.18} spacing={2.2} tilt={6} curve={0.6} blur={0.5} fade={0.22} minOpacity={0.2} smoothing={140} inset={18} className="z-10" aria-label="Select scan objective" />
                 </div>
               </div>
               <div>
                 <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-amber">Analysis depth</span><span className="font-mono text-[11px] text-amber">{depth}</span></div>
                 <div className="ms-option-panel relative h-44 overflow-hidden">
                   <div className="ms-wheel-target pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2" />
                   <OptionWheel items={DEPTHS} defaultSelected={DEPTHS.indexOf(depth)} onChange={(_, value) => setDepth(value as Depth)} fontSize={1.05} spacing={2.35} tilt={5} curve={0.55} blur={0.35} fade={0.28} minOpacity={0.23} smoothing={140} inset={18} className="z-10" aria-label="Select analysis depth" />
                 </div>
               </div>
             </div>
            <label className="eyebrow mb-1.5 mt-4 block">About me / my company (two-sided fit)</label>
            <textarea className={cn(inputCls, "min-h-24")} value={about} onChange={(e) => setAbout(e.target.value)} />
            {filled?.researchStats?.analysisStatus === "source_only" && <p className="mt-3 text-xs text-amber">First-pass sources are ready. Save this Mindprint now, or use Sync & Research Again (deep) to run longer AI analysis.</p>}
            <p className="mt-3 text-xs text-fg-muted">{readyExpansions.length + uploads.length + (profile.trim() ? 1 : 0) + (posts.trim() ? 1 : 0)} text source(s) ready · uncertain matches excluded</p>
            <button className={cn(btnPrimary, "mt-4 w-full")} disabled={running || filling || (!hasContent && !pendingScan.current)} onClick={run}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {running ? (pendingScan.current ? "Saving to cloud…" : "Analyzing…") : pendingScan.current ? "Retry Cloud Save" : resumeAfterSave ? "Save Mindprint & Build Résumé" : targetMp ? "Add Sources & Update Mindprint" : "Analyze & Save Mindprint"}
            </button>
            {!hasContent && <p className="mt-2 text-xs text-amber">No attributable page text or verified quotes ready. Run public research or add a reviewed source before analysis.</p>}
            {readyExpansions.some(source => source.name.startsWith("Verified quoted excerpts:")) && <p className="mt-2 text-xs text-fg-muted">Some sources contain verified quotes rather than full pages. You can save them now; unsupported behavioral dimensions remain unassessed until more full text is available.</p>}
          </Panel>

          <Panel title="Batch scan queue" eyebrow="Upgrade">
            <textarea className={cn(inputCls, "min-h-20")} value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="One name or LinkedIn URL per line" />
            <button className={cn(btnGhost, "mt-2 w-full")} onClick={addBatch}><Plus className="h-4 w-4" />Add to queue</button>
            <div className="mt-3 space-y-1.5">
              {queue.slice(0, 6).map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2 rounded-sm border border-line px-2 py-1.5 text-xs">
                  <span className="truncate">{q.input}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase text-gold-2">Awaiting content</span>
                    <button type="button" disabled={filling} className="text-amber hover:underline disabled:opacity-50" onClick={() => void loadQueuedEntry(q)}>{filling && activeQueueId === q.id ? "Loading…" : "Load"}</button>
                  </span>
                </div>
              ))}
              {!queue.length && <p className="text-xs text-fg-dim">Queued targets wait for content — nothing is scraped without an authorized source.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
