import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { styleBrief, styleProfile } from "@/lib/mindprint/style-profile";
import { triedForPrompt } from "@/lib/mindprint/interaction-log";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Fingerprint, Maximize2, Minimize2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton, ConversationEmptyState } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { AssistantMessageActions } from "./assistant-message-actions";
import { CodeFacePanel, type AvatarReply } from "./code-face-panel";
import { CouncilSpeakerResponse } from "./council-speaker-response";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { supabase } from "@/integrations/supabase/client";
import { readGateToken } from "@/lib/gate-client";
import { COUNCIL_ROLES, type CouncilRoleId } from "@/lib/mindprint/council-roles";
import { CouncilPeoplePicker } from "@/lib/mindprint/council-people-picker";
import { CouncilContextUpload, useCouncilContextFiles } from "./council-context-upload";
import type { Mindprint } from "@/lib/mindprint/types";
import { getPersonGoldenReportLinks } from "@/lib/mindprint/person-golden-reports";
import { getState, setState, uid, useStore } from "@/lib/mindprint/store";
import { captureCouncilMemory, addCouncilMemory } from "@/lib/mindprint/council-memory";
import { readLocalConversation, saveLocalConversation, sanitizeChatMessages, chatWorkingWindow } from "@/lib/mindprint/chat-storage";
import { appendPersonMemory, latestRecallQuestion, profileChatRecall } from "@/lib/mindprint/memory-recall";
import { buildPersonaBrief } from "@/lib/mindprint/persona-chat";
import { factsOnlyMindprint, isAttributedSpeech } from "@/lib/mindprint/facts-only";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { blankNote,mergeTrailNotes } from "@/lib/mindprint/trail-notes";
import { languageMarkers,PATTERNS,selfPatternEntries,summarizePatterns } from "@/lib/mindprint/reasoning-patterns";

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("").trim();

/** A chat-level crash must never replace the entire Mindprint profile. */
class AssistantErrorBoundary extends Component<{ children: ReactNode; close: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Ask MINDPRINT widget render failed", error, info.componentStack);
  }
  override render() {
    if (this.state.failed) {
      return <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-3 p-5" role="alert">
        <p className="font-medium text-foreground">The assistant couldn't open.</p>
        <p className="text-sm text-fg-muted">Your Mindprint and saved notes are unaffected. Close this panel and try again.</p>
        <Button type="button" variant="outline" onClick={this.props.close}>Close assistant</Button>
      </div>;
    }
    return this.props.children;
  }
}

export type PersonConversationRequest = { id: string; prompt: string; selfReflection?: boolean };
export function PersonAssistant({ mp, embedded = false, defaultCouncil = false, allowSubjectLens = true, initialCouncilPersonId, request, onRequestHandled,onReviewReflection }: {
  mp: Mindprint; embedded?: boolean; defaultCouncil?: boolean; allowSubjectLens?: boolean; initialCouncilPersonId?: string;
  request?: PersonConversationRequest | null; onRequestHandled?: () => void; onReviewReflection?:()=>void;
}) {
  const [open, setOpen] = useState(embedded);
  useEffect(() => { if (request) setOpen(true); if(request&&!request.prompt.trim())onRequestHandled?.(); }, [request?.id]);
  const [readingExpanded, setReadingExpanded] = useState(false);
  const readingContainer = useRef<HTMLDivElement>(null);
  const readingPanel = useRef<HTMLElement>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [initial, setInitial] = useState<UIMessage[]>([]);
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    try {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setUserId(session?.user.id ?? null);
      });
      unsubscribe = () => data.subscription.unsubscribe();
      void supabase.auth.getUser().then(({ data }) => {
        if (active) setUserId(data.user?.id ?? null);
      }).catch(() => { if (active) setUserId(null); });
    } catch {
      if (active) setUserId(null);
    }
    return () => { active = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoaded(false);
    const local = readLocalConversation(mp.id);
    if (!userId) {
      setInitial(local);
      setLoaded(true);
      return () => { active = false; };
    }
    const fallback = () => {
      if (!active) return;
      setInitial(local);
      setLoaded(true);
    };
    try {
      void Promise.resolve(supabase.from("mindprint_conversations").select("messages")
        .eq("owner_id", userId).eq("mindprint_id", mp.id).maybeSingle())
        .then(({ data, error }) => {
          if (!active) return;
          if (error) { fallback(); return; }
          const cloud = sanitizeChatMessages(data?.messages);
          setInitial(cloud.length ? cloud : local);
          setLoaded(true);
        }).catch(fallback);
    } catch { fallback(); }
    return () => { active = false; };
  }, [open, userId, mp.id]);

  useEffect(() => {
    if (!readingExpanded || !open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const container = readingContainer.current;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    // Fit the visible iPhone viewport, including when its software keyboard opens.
    const viewport = window.visualViewport;
    const resize = () => {
      if (!container) return;
      container.style.height = `${viewport?.height ?? window.innerHeight}px`;
      container.style.top = `${viewport?.offsetTop ?? 0}px`;
    };
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    readingPanel.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setReadingExpanded(false); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(readingPanel.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'
      ) ?? []).filter(element => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) { event.preventDefault(); return; }
      const atPanel = document.activeElement === readingPanel.current;
      if (event.shiftKey && (document.activeElement === first || atPanel)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || atPanel)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      document.removeEventListener("keydown", onKeyDown);
      if (container) { container.style.removeProperty("height"); container.style.removeProperty("top"); }
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [readingExpanded, open]);

  const close = () => { setReadingExpanded(false); setOpen(false); };
  // Change layout in place: do not remount Chat or restart a stream when expanding.
  const outerClass = readingExpanded
    ? "no-print fixed inset-x-0 top-0 z-[100] flex h-[100dvh] min-h-0 min-w-0 flex-col bg-panel pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    : embedded ? "no-print flex h-full min-h-0 min-w-0 flex-col" : "no-print fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6";
  const panelClass = embedded || readingExpanded
    ? "flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line-strong bg-panel"
    : "mb-3 flex h-[min(840px,calc(100dvh-92px))] w-[min(490px,calc(100vw-32px))] flex-col overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl";
  return <div ref={readingContainer} className={outerClass} data-reading-expanded={readingExpanded}>
    {open && <section ref={readingPanel} tabIndex={-1} className={panelClass}
      role={readingExpanded ? "dialog" : undefined} aria-modal={readingExpanded || undefined}
      aria-label={embedded ? "Intelligence Council conversation" : `Ask about ${mp.subject.name}`}>
      <header className="flex shrink-0 items-center gap-2 border-b border-line bg-panel-2 px-3 py-2 sm:px-4">
        <span className="flex size-8 shrink-0 items-center justify-center border border-amber/40 text-amber"><Fingerprint className="size-4" /></span>
        <div className="min-w-0 flex-1"><div className="truncate font-mono text-[11px] uppercase text-amber">{embedded ? "MINDPRINT / Intelligence Council" : "MINDPRINT / Conversation"}</div><div className="truncate text-xs text-fg-muted">{mp.subject.name}</div></div>
        <button type="button" aria-label={readingExpanded ? "Exit expanded reading" : "Expand AI reading area"} aria-pressed={readingExpanded}
          onClick={() => setReadingExpanded(value => !value)} className="flex min-h-10 shrink-0 items-center gap-1.5 border border-amber/40 px-2 text-xs text-amber hover:bg-amber/10">
          {readingExpanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          <span>{readingExpanded ? "Exit reading" : "Expand"}</span>
        </button>
        {!embedded && <Button type="button" variant="ghost" size="icon" onClick={close} aria-label="Close assistant"><X className="size-4" /></Button>}
      </header>
      <AssistantErrorBoundary key={`${userId ?? "local"}:${mp.id}`} close={() => embedded ? window.location.reload() : close()}>
        {!loaded ? <div className="p-5 text-sm text-fg-muted">Loading conversation…</div> : <Chat key={`${userId ?? "local"}:${mp.id}`} mp={mp} initial={initial} defaultCouncil={defaultCouncil} allowSubjectLens={allowSubjectLens} initialCouncilPersonId={initialCouncilPersonId} readingExpanded={readingExpanded} request={request} onRequestHandled={onRequestHandled} onReviewReflection={onReviewReflection?()=>{close();onReviewReflection()}:undefined} />}
      </AssistantErrorBoundary>
    </section>}
    {!embedded && !readingExpanded && <Button className="ml-auto flex h-12 items-center gap-2 rounded-sm border border-amber bg-amber px-4 text-primary-foreground shadow-lg hover:bg-gold-2" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close person assistant" : `Ask about ${mp.subject.name}`}><Fingerprint className="size-5" /><span className="font-mono text-xs uppercase">Ask MINDPRINT</span></Button>}
  </div>;
}

function Chat({ mp, initial, defaultCouncil = false, allowSubjectLens = true, readingExpanded = false, initialCouncilPersonId, request, onRequestHandled,onReviewReflection }: {
  mp: Mindprint; initial: UIMessage[]; defaultCouncil?: boolean; allowSubjectLens?: boolean; readingExpanded?: boolean; initialCouncilPersonId?: string;
  request?: PersonConversationRequest | null; onRequestHandled?: () => void; onReviewReflection?:()=>void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const context = useCouncilContextFiles();
  const [mindset, setMindset] = useState<"joseph" | "subject">(allowSubjectLens && !defaultCouncil ? "subject" : "joseph");
  const [councilOpen, setCouncilOpen] = useState(defaultCouncil);
  const [councilExpanded, setCouncilExpanded] = useState(false);
  const [autoCouncil, setAutoCouncil] = useState(defaultCouncil);
  const autoCouncilRef = useRef(autoCouncil); autoCouncilRef.current = autoCouncil;
  const [roles, setRoles] = useState<CouncilRoleId[]>(["marketing", "sales", "psychology"]);
  const [selectedPeople, setSelectedPeople] = useState<string[]>(() => initialCouncilPersonId ? [initialCouncilPersonId] : []);
  const [showMem, setShowMem] = useState(false);
  const [avatarReply, setAvatarReply] = useState<AvatarReply | null>(null);
  useEffect(() => { if (mindset !== "subject" || councilOpen) setAvatarReply(null); }, [mindset, councilOpen]);
  const [captureSelf,setCaptureSelf]=useState(false);
  const [lastReflection,setLastReflection]=useState<string[]>([]);
  const reflectionNotes=useStore(st=>st.trailNotes);
  const reflectionEntries=useMemo(()=>captureSelf?selfPatternEntries(reflectionNotes,mp.id):[],[captureSelf,reflectionNotes,mp.id]);
  const reflectionPatterns=useMemo(()=>summarizePatterns(reflectionEntries),[reflectionEntries]);
  const nextCheck=reflectionPatterns.find(p=>p.id==="evidence"&&!p.entries.length)??reflectionPatterns.find(p=>p.id==="outcomes"&&!p.entries.length)??reflectionPatterns.find(p=>p.entries.length)??reflectionPatterns[0];
  useEffect(()=>{if(request?.selfReflection){setMindset("joseph");setCouncilOpen(false);setCaptureSelf(false)}},[request?.id]);
  const peopleRef = useRef(selectedPeople); peopleRef.current = selectedPeople;
  const mindsetRef = useRef(mindset); mindsetRef.current = mindset;
  const councilRef = useRef(councilOpen); councilRef.current = councilOpen;
  const rolesRef = useRef(roles); rolesRef.current = roles;
  const profileRef = useRef(mp); profileRef.current = mp;
  const transport = useRef(new DefaultChatTransport({ api: "/api/mindprint-chat", headers: async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    const gate = readGateToken();
    if (gate) headers["x-mp-gate"] = gate;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
    } catch { /* A missing optional account session must not block gate-only users. */ }
    return headers;
  }, prepareSendMessagesRequest: ({ body, messages }) => {
    const state = getState();
    const latest = state.mindprints.find(p => p.id === profileRef.current.id) ?? profileRef.current;
    const recall = councilRef.current ? {} : profileChatRecall(latest, state.memories ?? [], latestRecallQuestion(messages));
    return { body: { ...body, ...recall, messages: chatWorkingWindow(messages) } };
  }, body: () => {
    const latest = getState().mindprints.find(person => person.id === profileRef.current.id) ?? profileRef.current;
    const verified = factsOnlyMindprint(withRecoveredEvidence(latest));
    const docs = new Map(verified.sources.map(s => [s.id, s]));
    const evidence = verified.evidence.slice(0, 100).map(e => ({ id: e.id.slice(0, 80), rawExcerpt: e.rawExcerpt.slice(0, 700), sourceName: e.sourceName.slice(0, 150), sourceUrl: e.sourceUrl?.slice(0, 500), confidence: e.confidence, attributed: !!docs.get(e.sourceId) && isAttributedSpeech(docs.get(e.sourceId)!, verified) && !e.signals.includes("fact.professional") }));
    const profileContext = mindsetRef.current === "subject" && !councilRef.current ? buildPersonaBrief(latest, "") : undefined;
    return ({ profileContext, style: councilRef.current ? undefined : styleBrief(styleProfile(latest)) || undefined, tried: triedForPrompt(latest), contextFiles: context.filesRef.current, memories: (getState().memories ?? []).filter((x) => x.mindprintId === mp.id).slice(-40).map(({ at, ask, learned }) => ({ at, ask, learned })), mindprintId: mp.id, subject: mp.subject.name,
    goldenReports: getPersonGoldenReportLinks(
      getState().mindprints.find(person => person.id === mp.id) ?? mp,
      getState().companyWorkspaces || [],
    ).map(({ report, workspaceName }) => ({
        id: report.id, linkedMindprintId: mp.id, name: report.fileName,
        company: report.companyName || workspaceName || "",
        executiveSummary: report.executiveSummary.slice(0, 900),
        findings: report.findings.slice(0, 14).map(f => ({
          title: f.title.slice(0, 150), summary: f.summary.slice(0, 550),
          verified: f.verified, evidence: f.evidence.slice(0, 3).map(x => x.slice(0, 250)),
        })),
        leaks: report.leaks.slice(0, 8).map(l => ({
          name: l.name.slice(0, 150), rootCause: (l.rootCause || "").slice(0, 500),
          annualLow: l.annualLow, annualHigh: l.annualHigh,
        })),
      })).slice(0, 4),
    mindset: mindsetRef.current, autoCouncil: councilRef.current && autoCouncilRef.current, councilRoles: councilRef.current && !autoCouncilRef.current ? rolesRef.current : [], councilPersonIds: councilRef.current ? peopleRef.current : [], evidence }) } })).current;
  const { messages, sendMessage, status, stop, error } = useChat({ id: mp.id, messages: initial, transport, onFinish: ({ message, messages: all, isAbort, isError }) => {
    if (message.role !== "assistant") return;
    const ask = [...all].reverse().find((m) => m.role === "user");
    const learned = textOf(message);
    if (!ask || !learned) return;
    if (!isAbort && !isError && !councilRef.current && mindsetRef.current === "subject") setAvatarReply({id: message.id, text: learned});
    if (councilRef.current) {
      const memo = captureCouncilMemory(textOf(ask), learned, new Date().toISOString());
      if (memo) setState(st => ({ ...st, councilMemories: addCouncilMemory(st.councilMemories ?? [], memo) }));
      return; // Council history is not personal memory.
    }
    if (!mp.demo) setState((st) => ({ ...st, memories: appendPersonMemory(st.memories ?? [], { id: uid("mem"), mindprintId: mp.id, at: new Date().toISOString(), ask: textOf(ask).slice(0, 300), learned: learned.replace(/\s+/g, " ").slice(0, 500) }) }));
  }, onError: (err) => toast.error(err.message || "The assistant could not answer.") });
  useEffect(() => { saveLocalConversation(mp.id, messages); }, [messages, mp.id]);
  useEffect(() => {
    if (readingExpanded) { setCouncilExpanded(false); setShowMem(false); }
  }, [readingExpanded]);
  const busy = status === "submitted" || status === "streaming";
  const allMemories = useStore((st) => st.memories);
  const councilMemories = useStore(st => st.councilMemories.filter(m => !m.deletedAt));
  const memories = useMemo(() => (allMemories ?? []).filter((entry) => entry.mindprintId === mp.id), [allMemories, mp.id]);
  return <div className="flex min-h-0 flex-1 flex-col">
    {/* One compact toolbar replaces the permanently expanded roster. Council stays active. */}
    {!readingExpanded && <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-1.5 text-xs">
      <button type="button" aria-expanded={councilExpanded} onClick={() => { setCouncilExpanded(v => !v); setShowMem(false); }}
        className="min-h-9 min-w-0 text-left text-amber hover:underline">
        {councilExpanded ? "Done editing" : councilOpen ? autoCouncil ? "Auto Council · Edit mode" : `Council ${roles.length + selectedPeople.length}/5 · Edit members` : "Thinking lens & council"}
      </button>
      <button type="button" className="min-h-9 shrink-0 text-fg-muted hover:text-amber" onClick={() => { setShowMem(v => !v); setCouncilExpanded(false); }} aria-expanded={showMem}>Memory ({councilOpen ? councilMemories.length : memories.length})</button>
    </div>}
    {allowSubjectLens && !councilOpen && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-panel-2 px-3 py-2 text-xs" data-testid="subject-conversation-mode">
      <span className="min-w-0 text-fg-muted">{mindset === "subject" ? <><span className="font-semibold text-amber">Conversation with {mp.subject.name}</span> <span className="text-fg-dim">· Mindprint AI simulation based on saved professional evidence</span></> : "Joseph's investigative lens · evidence analyst"}</span>
      <div className="flex shrink-0 gap-1" role="group" aria-label="Conversation perspective">
        <button type="button" aria-pressed={mindset === "subject"} disabled={busy} onClick={() => { mindsetRef.current = "subject"; setMindset("subject"); }}
          className={"min-h-9 border px-2 disabled:opacity-50 " + (mindset === "subject" ? "border-amber bg-amber/15 font-semibold text-amber" : "border-line text-fg-muted")}>Talk as person</button>
        <button type="button" aria-pressed={mindset === "joseph"} disabled={busy} onClick={() => { mindsetRef.current = "joseph"; setMindset("joseph"); }}
          className={"min-h-9 border px-2 disabled:opacity-50 " + (mindset === "joseph" ? "border-amber bg-amber/15 font-semibold text-amber" : "border-line text-fg-muted")}>Analyst</button>
      </div>
    </div>}
    {allowSubjectLens && !councilOpen && mindset === "subject" && <CodeFacePanel key={mp.id} name={mp.subject.name} photoUrl={mp.subject.photoOptOut ? undefined : mp.subject.photoUrl} busy={busy} reply={avatarReply}/>}
    {/* This drawer never takes the majority of the reading space. Hidden, not remounted. */}
    <div hidden={readingExpanded || (!councilExpanded && !showMem)} className="max-h-[28%] shrink-0 overflow-y-auto overscroll-contain border-b border-line sm:max-h-[35%]" data-testid="council-settings-drawer">
      <fieldset hidden={!councilExpanded} disabled={busy} className="min-w-0 space-y-2 px-3 py-2 text-xs disabled:opacity-70">
        <button type="button" role="switch" disabled={!allowSubjectLens} aria-checked={mindset === "subject"} onClick={() => setMindset(v => v === "joseph" ? "subject" : "joseph")} className="w-full border border-amber/40 p-2 text-left text-amber">Thinking lens: {mindset === "joseph" ? "Joseph / analyst" : `Conversation as ${mp.subject.name}`}</button>
        <button type="button" role="switch" aria-checked={councilOpen} onClick={() => setCouncilOpen(v => !v)} className="w-full border border-amber/40 p-2 text-left text-amber">Intelligence Council: {councilOpen ? "On" : "Off"} / {roles.length + selectedPeople.length} of 5 perspectives</button>
        {councilOpen && <>
          <button type="button" role="switch" aria-checked={autoCouncil} onClick={() => setAutoCouncil(value => !value)}
            className={"w-full rounded border p-2 text-left text-xs " + (autoCouncil ? "border-amber bg-amber/10 text-amber" : "border-line text-fg-muted")}>
            Auto-pick experts as we talk: {autoCouncil ? "ON" : "OFF"}
          </button>
          <p className="text-[11px] text-fg-muted">{autoCouncil ? "Mindprint selects expert titles and areas of experience from each new question, switching specialists when your topic changes. Responses show named AI specialist speakers, not real people's participation. Saved people can be added manually." : "Select the specialist seats yourself."}</p>
          {!autoCouncil && <>
          <p className="text-[11px] text-fg-muted">AI specialist roles and saved people share five seats. Hide these controls to read; the council stays on.</p>
          <div className="grid grid-cols-2 gap-1">{COUNCIL_ROLES.map(role => <button type="button" key={role.id} aria-pressed={roles.includes(role.id)} disabled={!roles.includes(role.id) && roles.length + selectedPeople.length >= 5} onClick={() => setRoles(prev => prev.includes(role.id) ? prev.filter(id => id !== role.id) : prev.length + selectedPeople.length < 5 ? [...prev, role.id] : prev)} className={"border p-2 text-left text-[11px] disabled:opacity-50 " + (roles.includes(role.id) ? "border-amber bg-amber/10 text-amber" : "border-line text-fg-muted")}>{role.title}</button>)}</div>
          {roles.length > 0 && <button type="button" onClick={() => setRoles([])} className="text-[11px] text-amber hover:underline">Clear AI specialists to use saved people only</button>}
          </>}
          <CouncilPeoplePicker roles={autoCouncil ? [] : roles} selectedIds={selectedPeople} onChange={setSelectedPeople} excludeId={mp.id} disabled={busy} />
        </>}
      </fieldset>
      <div hidden={!showMem} className="px-3 py-2 text-xs">
      {allowSubjectLens&&!defaultCouncil&&!mp.demo&&!councilOpen&&<div className="mb-3 rounded border border-line p-2 text-xs" data-testid="self-reflection-settings"><label className="flex items-start gap-2"><input type="checkbox" checked={captureSelf} disabled={busy} onChange={e=>{setCaptureSelf(e.target.checked);if(e.target.checked){setMindset("joseph");mindsetRef.current="joseph";}}}/> <span><strong>This is my own profile. Save my typed statements for self-reflection.</strong><br/><span className="text-fg-muted">Optional for this conversation. Only your typed messages are recorded in the private vault, not AI replies or suggested questions. Review and remove them in Patterns &amp; reflection.</span></span></label>{captureSelf&&<details className="mt-2" open={lastReflection.length>0?true:undefined}><summary className="cursor-pointer text-amber">Live self-reflection · {reflectionEntries.length} saved statements</summary>{lastReflection.length>0&&<p className="mt-1 text-amber" role="status">Latest language markers: {lastReflection.join(" · ")}</p>}<div className="mt-1 flex flex-wrap gap-1">{reflectionPatterns.filter(p=>p.entries.length).map(p=><span key={p.id} className="rounded border border-line px-1.5 py-1" style={{color:p.color}}>{p.label}: {p.entries.length}</span>)}</div><p className="mt-1 text-fg-muted">Next check: {nextCheck.question}</p>{onReviewReflection&&<button type="button" disabled={busy} className="mt-1 text-amber underline" onClick={onReviewReflection}>Open updated pattern map</button>}</details>}</div>}
        {councilOpen && <section className="mb-3 space-y-2" aria-label="Council long-term memory">
          <p className="font-mono text-amber">Council learning memory ({councilMemories.length}/120)</p>
          <p className="text-[11px] text-fg-muted">Saved prompts are past user ideas, not verified results. Relevant notes and cited report snippets are retrieved automatically from your vault. Files remain session-only. Delete memories here if priorities change.</p>
          <ul className="max-h-48 space-y-1 overflow-y-auto">{[...councilMemories].reverse().slice(0, 25).map(entry => <li key={entry.id} className="flex gap-2 border border-line p-2"><span className="min-w-0 flex-1 break-words"><strong>{entry.kind}: </strong>{entry.text}</span><button type="button" aria-label="Forget council note" onClick={() => setState(st => ({ ...st, councilMemories: st.councilMemories.map(m => m.id === entry.id ? { ...m, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : m) }))} className="shrink-0 text-danger"><X className="size-3.5" /></button></li>)}</ul>
          {councilMemories.length > 0 && <button type="button" className="text-danger underline" onClick={() => setState(st => ({ ...st, councilMemories: st.councilMemories.map(m => ({ ...m, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })) }))}>Clear Council memory</button>}
        </section>}
        {!councilOpen && <p className="mb-2 text-[11px] text-fg-muted">Conversation notes about this person. The assistant recalls relevant notes and source excerpts across saved history; old replies are not evidence. Council memory remains separate.</p>}
        <ul className="space-y-2">
          {!memories.length && <li className="text-fg-muted">No saved chat notes yet. Completed conversations about {mp.subject.name} are saved here.</li>}
          {[...memories].reverse().map((m) => <li key={m.id} className="flex gap-2 rounded-sm border border-line p-2"><div className="w-0 min-w-0 flex-1"><div className="text-fg-dim">{new Date(m.at).toLocaleDateString()} · You asked: {m.ask}</div><div className="mt-1 line-clamp-3 text-fg-muted">{m.learned}</div></div><button type="button" aria-label="Delete memory" className="self-start text-fg-dim hover:text-danger" onClick={() => setState((st) => ({ ...st, memories: (st.memories ?? []).filter((x) => x.id !== m.id) }))}><X className="size-3" /></button></li>)}
          <li className="text-[10px] text-fg-dim">Memories are notes from your chats, not facts about the person.</li>
        </ul>
      </div>
    </div>
    <Conversation className="min-h-0 flex-1 [&>div]:overscroll-contain" initial="instant" resize="instant" aria-label="AI conversation replies" data-testid="ai-reading-area"><ConversationContent className="gap-5 px-4 py-5 sm:px-5">
      {!messages.length && <ConversationEmptyState title={councilOpen ? "Intelligence Council" : mindset === "subject" ? "Talk with " + mp.subject.name : "Evidence analyst"} description={councilOpen ? "Describe your idea or upload context. Use Edit members to choose perspectives." : mindset === "subject" ? `Ask ${mp.subject.name} a question directly. This is an AI simulation grounded in documented professional information.` : "Ask about observable communication, decisions or trust signals."} icon={<Fingerprint className="size-8 text-amber" />} />}
      {messages.map((message) => <Message key={message.id} from={message.role}><MessageContent className={message.role === "user" ? "rounded-sm border border-amber/30 bg-amber text-primary-foreground" : "bg-transparent p-0 text-foreground"}>
        {message.parts.map((part, index) => part.type === "text" ? message.role === "assistant" && councilOpen && defaultCouncil ? <CouncilSpeakerResponse key={index} text={part.text} /> : <MessageResponse key={index} className="text-base leading-7 [overflow-wrap:anywhere]">{part.text}</MessageResponse> : null)}
      </MessageContent>{message.role === "assistant" && <AssistantMessageActions text={textOf(message)} messageId={message.id} label={councilOpen ? "Intelligence Council" : mp.subject.name} disabled={busy && message.id === messages[messages.length - 1]?.id} />}</Message>)}
      {status === "submitted" && <div className="text-sm text-fg-muted"><Shimmer>Reviewing evidence and attached context…</Shimmer></div>}
      {error && <p className="text-xs text-danger" role="alert">{error.message}</p>}
    </ConversationContent><ConversationScrollButton aria-label="Jump to latest response" /></Conversation>
    <div className="shrink-0 border-t border-line p-2 sm:p-3" data-testid="compact-chat-composer">
      {request?.prompt.trim() && allowSubjectLens && <div className="mb-2 rounded border border-amber/40 p-3" aria-label="Suggested conversation question">
        <p className="text-xs font-medium text-amber">From your selected objective</p>
        <p className="mt-1 break-words text-sm">{request.prompt}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={busy || context.reading} onClick={() => {
            if (busy || context.readingRef.current) return;
            mindsetRef.current = request.selfReflection?"joseph":"subject"; setMindset(mindsetRef.current); councilRef.current = false; setCouncilOpen(false);
            const prompt = request.prompt.slice(0, 2500); onRequestHandled?.(); void sendMessage({ text: prompt });
          }}>Send suggested question</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onRequestHandled}>Dismiss</Button>
        </div>
        <p className="mt-1 text-[10px] text-fg-muted">Sending starts a normal AI conversation request.</p>
      </div>}
      <CouncilContextUpload context={context} disabled={busy} />
      <PromptInput className="relative border-line-strong bg-panel-2" onSubmit={({ text }) => {
      const value = text.trim();
      if (!value || busy || context.readingRef.current) return;
      if (value.length > 2500) { toast.error("Keep your question under 2,500 characters."); return; }
      // Hide settings, not participants. Reclaim the keyboard space for the reply on phones.
      setCouncilExpanded(false);
      setShowMem(false);
      if (window.matchMedia("(pointer: coarse)").matches) textarea.current?.blur();
      if(captureSelf&&mindsetRef.current==="joseph"&&!councilRef.current&&!mp.demo){
        const note={...blankNote,id:uid("trail"),mindprintId:mp.id,updatedAt:new Date().toISOString(),reflection:true,title:"Conversation statement",event:value,source:"Self-reflection conversation"};
        setState(st=>({...st,trailNotes:mergeTrailNotes(st.trailNotes,[note])}));
        const markers=languageMarkers(value);
        setLastReflection(markers.length?markers.map(m=>PATTERNS.find(p=>p.id===m.id)!.label):["Statement saved; no matching marker"]);
      }
      void sendMessage({ text: value });
    }}>
      <PromptInputTextarea ref={textarea} rows={1} className="min-h-12 max-h-24 resize-none py-3 pr-14 text-base" maxLength={2500} aria-label="Message to Mindprint" placeholder={context.files.length ? "Ask about your attached context…" : councilOpen ? autoCouncil ? "Ask anything · experts switch automatically…" : "Ask your council…" : mindset === "subject" ? `Talk with ${mp.subject.name}…` : "Ask about this person…"} disabled={busy || context.reading} />
      <PromptInputFooter className="absolute right-1 bottom-1 w-auto justify-end p-0"><PromptInputSubmit className="size-10" aria-label={busy ? "Stop response" : "Send message"} status={status} onStop={stop} disabled={status === "submitted" || context.reading} /></PromptInputFooter>
    </PromptInput><p className="mt-1 text-[10px] text-fg-dim">Evidence-based AI perspectives, not people's actual participation.</p></div>
  </div>;
}
