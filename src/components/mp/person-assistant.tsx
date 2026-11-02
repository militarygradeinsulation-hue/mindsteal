import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Fingerprint, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton, ConversationEmptyState } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { supabase } from "@/integrations/supabase/client";
import { readGateToken } from "@/lib/gate-client";
import { COUNCIL_ROLES, type CouncilRoleId } from "@/lib/mindprint/council-roles";
import { CouncilPeoplePicker } from "@/lib/mindprint/council-people-picker";
import type { Mindprint } from "@/lib/mindprint/types";
import { getState, setState, uid, useStore } from "@/lib/mindprint/store";
import { readLocalConversation, saveLocalConversation, sanitizeChatMessages } from "@/lib/mindprint/chat-storage";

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

export function PersonAssistant({ mp, embedded = false, defaultCouncil = false, allowSubjectLens = true }: {
  mp: Mindprint; embedded?: boolean; defaultCouncil?: boolean; allowSubjectLens?: boolean;
}) {
  const [open, setOpen] = useState(embedded);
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
      // Access-code users still have a working local conversation without Supabase auth.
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
  return <div className={embedded ? "no-print flex h-full min-h-0 min-w-0 flex-col" : "no-print fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6"}>
    {open && <section className={embedded ? "flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line-strong bg-panel" : "mb-3 flex h-[min(760px,calc(100dvh-110px))] w-[min(490px,calc(100vw-32px))] flex-col overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl"} aria-label={embedded ? "Intelligence Council conversation" : `Ask about ${mp.subject.name}`}>
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-panel-2 px-4 py-3"><span className="flex size-9 items-center justify-center border border-amber/40 text-amber"><Fingerprint className="size-5" /></span><div className="min-w-0 flex-1"><div className="font-mono text-xs uppercase text-amber">{embedded ? "MINDPRINT / Intelligence Council" : "MINDPRINT / Analyst"}</div><div className="truncate text-xs text-fg-muted">{mp.subject.name}</div></div>{!embedded && <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant"><X className="size-4" /></Button>}</header>
      <AssistantErrorBoundary key={`${userId ?? "local"}:${mp.id}`} close={() => embedded ? window.location.reload() : setOpen(false)}>
        {!loaded ? <div className="p-5 text-sm text-fg-muted">Loading conversation…</div> : <Chat key={`${userId ?? "local"}:${mp.id}`} mp={mp} initial={initial} defaultCouncil={defaultCouncil} allowSubjectLens={allowSubjectLens} />}
      </AssistantErrorBoundary>
    </section>}
    {!embedded && <Button className="ml-auto flex h-12 items-center gap-2 rounded-sm border border-amber bg-amber px-4 text-primary-foreground shadow-lg hover:bg-gold-2" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close person assistant" : `Ask about ${mp.subject.name}`}><Fingerprint className="size-5" /><span className="font-mono text-xs uppercase">Ask MINDPRINT</span></Button>}
  </div>;
}

function Chat({ mp, initial, defaultCouncil = false, allowSubjectLens = true }: { mp: Mindprint; initial: UIMessage[]; defaultCouncil?: boolean; allowSubjectLens?: boolean }) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [mindset, setMindset] = useState<"joseph" | "subject">("joseph");
  const [councilOpen, setCouncilOpen] = useState(defaultCouncil);
  const [councilExpanded, setCouncilExpanded] = useState(true);
  const [roles, setRoles] = useState<CouncilRoleId[]>(["marketing", "sales", "psychology"]);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const peopleRef = useRef(selectedPeople); peopleRef.current = selectedPeople;
  const mindsetRef = useRef(mindset); mindsetRef.current = mindset;
  const councilRef = useRef(councilOpen); councilRef.current = councilOpen;
  const rolesRef = useRef(roles); rolesRef.current = roles;
  const transport = useRef(new DefaultChatTransport({ api: "/api/mindprint-chat", headers: async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    const gate = readGateToken();
    if (gate) headers["x-mp-gate"] = gate;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
    } catch { /* A missing optional account session must not block gate-only users. */ }
    return headers;
  }, body: () => ({ memories: (getState().memories ?? []).filter((x) => x.mindprintId === mp.id).slice(-40).map(({ at, ask, learned }) => ({ at, ask, learned })), mindprintId: mp.id, subject: mp.subject.name, mindset: mindsetRef.current, councilRoles: councilRef.current ? rolesRef.current : [], councilPersonIds: councilRef.current ? peopleRef.current : [], evidence: mp.evidence.map((e) => ({ id: e.id, rawExcerpt: e.rawExcerpt, sourceName: e.sourceName, sourceUrl: e.sourceUrl, confidence: e.confidence })) }) })).current;
  const { messages, sendMessage, status, stop, error } = useChat({ id: mp.id, messages: initial, transport, onFinish: ({ message, messages: all }) => {
    if (message.role !== "assistant") return;
    const ask = [...all].reverse().find((m) => m.role === "user");
    const learned = textOf(message);
    if (!ask || !learned) return;
    setState((st) => ({ ...st, memories: [...(st.memories ?? []), { id: uid("mem"), mindprintId: mp.id, at: new Date().toISOString(), ask: textOf(ask).slice(0, 300), learned: learned.replace(/\s+/g, " ").slice(0, 500) }].slice(-1000) }));
  }, onError: (err) => toast.error(err.message || "The assistant could not answer.") });
  useEffect(() => {
    // Persistence is best effort; never let limited Safari storage unmount the page.
    saveLocalConversation(mp.id, messages);
  }, [messages, mp.id]);
  const busy = status === "submitted" || status === "streaming";
  const allMemories = useStore((st) => st.memories);
  const memories = useMemo(() => (allMemories ?? []).filter((entry) => entry.mindprintId === mp.id), [allMemories, mp.id]);
  const [showMem, setShowMem] = useState(false);
  return <div className="flex min-h-0 flex-1 flex-col">
    {/* Bound the entire settings area, not just each nested list, on small screens. */}
    <div className="max-h-[42%] shrink-0 overflow-y-auto overscroll-contain border-b border-line">
      <fieldset disabled={busy} className="min-w-0 space-y-2 border-b border-line px-4 py-2 text-xs disabled:opacity-70">
        <button type="button" role="switch" disabled={!allowSubjectLens} aria-checked={mindset === "subject"} onClick={() => setMindset(v => v === "joseph" ? "subject" : "joseph")} className="w-full border border-amber/40 p-2 text-left text-amber">Thinking lens: {mindset === "joseph" ? "Joseph (default)" : "Scanned person (simulation)"}</button>
        <button type="button" role="switch" aria-checked={councilOpen} onClick={() => setCouncilOpen(v => !v)} className="w-full border border-amber/40 p-2 text-left text-amber">Intelligence Council: {councilOpen ? "On" : "Off"} / {roles.length + selectedPeople.length} of 5 perspectives</button>
        {councilOpen && <button type="button" aria-expanded={councilExpanded} onClick={() => setCouncilExpanded(v => !v)} className="text-amber hover:underline">{councilExpanded ? "Hide council controls (council stays on)" : "Edit council members"}</button>}
        {councilOpen && councilExpanded && <>
          <p className="text-[11px] text-fg-muted">AI specialist roles and saved people share five seats.</p>
          <div className="grid grid-cols-2 gap-1">{COUNCIL_ROLES.map(role => <button type="button" key={role.id} aria-pressed={roles.includes(role.id)} disabled={!roles.includes(role.id) && roles.length + selectedPeople.length >= 5} onClick={() => setRoles(prev => prev.includes(role.id) ? prev.filter(id => id !== role.id) : prev.length + selectedPeople.length < 5 ? [...prev, role.id] : prev)} className={"border p-2 text-left text-[11px] disabled:opacity-50 " + (roles.includes(role.id) ? "border-amber bg-amber/10 text-amber" : "border-line text-fg-muted")}>{role.title}</button>)}</div>
          {roles.length > 0 && <button type="button" onClick={() => setRoles([])} className="text-[11px] text-amber hover:underline">Clear AI specialists to use saved people only</button>}
          <CouncilPeoplePicker roles={roles} selectedIds={selectedPeople} onChange={setSelectedPeople} excludeId={mp.id} disabled={busy} />
        </>}
      </fieldset>
      <div className="px-4 py-2 text-xs">
        <button type="button" className="font-mono uppercase text-amber hover:underline" onClick={() => setShowMem((v) => !v)} aria-expanded={showMem}>Memory library ({memories.length}) {showMem ? "▴" : "▾"}</button>
        {showMem && <ul className="mt-2 space-y-2">
          {!memories.length && <li className="text-fg-muted">Nothing yet. Each question you ask about {mp.subject.name} is remembered here.</li>}
          {[...memories].reverse().map((m) => <li key={m.id} className="flex gap-2 rounded-sm border border-line p-2"><div className="w-0 min-w-0 flex-1"><div className="text-fg-dim">{new Date(m.at).toLocaleDateString()} · You asked: {m.ask}</div><div className="mt-1 line-clamp-3 text-fg-muted">{m.learned}</div></div><button type="button" aria-label="Delete memory" className="self-start text-fg-dim hover:text-danger" onClick={() => setState((st) => ({ ...st, memories: (st.memories ?? []).filter((x) => x.id !== m.id) }))}><X className="size-3" /></button></li>)}
          <li className="text-[10px] text-fg-dim">Memories are notes from your chats, not facts about the person.</li>
        </ul>}
      </div>
    </div>
    <Conversation className="min-h-0 flex-1"><ConversationContent className="gap-4 p-4">
      {!messages.length && <ConversationEmptyState title={councilOpen ? "Intelligence Council" : "Evidence analyst"} description={councilOpen ? "Describe your idea. Selected perspectives will explore it together; real-person views are simulations, not attributed opinions." : "Ask about observable communication, decisions or trust signals."} icon={<Fingerprint className="size-8 text-amber" />} />}
      {messages.map((message) => <Message key={message.id} from={message.role}><MessageContent className={message.role === "user" ? "rounded-sm border border-amber/30 bg-amber text-primary-foreground" : "bg-transparent p-0 text-foreground"}>
        {message.parts.map((part, index) => part.type === "text" ? <MessageResponse key={index}>{part.text}</MessageResponse> : null)}
      </MessageContent></Message>)}
      {status === "submitted" && <div className="text-sm text-fg-muted"><Shimmer>Reviewing evidence…</Shimmer></div>}
      {error && <p className="text-xs text-danger" role="alert">{error.message}</p>}
    </ConversationContent><ConversationScrollButton /></Conversation>
    <div className="shrink-0 border-t border-line p-3"><PromptInput className="border-line-strong bg-panel-2" onSubmit={({ text }) => {
      const value = text.trim();
      if (!value || busy) return;
      if (value.length > 2500) { toast.error("Keep your question under 2,500 characters."); return; }
      void sendMessage({ text: value });
    }}>
      <PromptInputTextarea ref={textarea} maxLength={2500} placeholder={councilOpen ? "Describe your idea for the council…" : "Ask about this person's evidence…"} disabled={busy} />
      <PromptInputFooter className="justify-end"><PromptInputSubmit status={status} onStop={stop} disabled={status === "submitted"} /></PromptInputFooter>
    </PromptInput><p className="mt-2 text-[10px] text-fg-dim">Answers are hypotheses grounded in cited professional evidence.</p></div>
  </div>;
}
