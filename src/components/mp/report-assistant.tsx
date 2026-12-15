import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ArrowUp, FileQuestion, RotateCcw, ShieldCheck, X } from "lucide-react";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { AssistantMessageActions } from "./assistant-message-actions";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { readGateToken } from "@/lib/gate-client";
import { sanitizeChatMessages } from "@/lib/mindprint/chat-storage";
import { COUNCIL_ROLES, type CouncilRoleId } from "@/lib/mindprint/council-roles";
import { CouncilPeoplePicker } from "@/lib/mindprint/council-people-picker";
import type { ReportChatMode, ReportChatScope } from "@/lib/mindprint/report-chat-context";

const MODE_OPTIONS: { id: ReportChatMode; label: string; description: string }[] = [
  { id: "report", label: "Ask the report", description: "Explain the evidence and working-style hypotheses." },
  { id: "business", label: "Business scenarios", description: "Explore conditional 30/60/90-day possibilities." },
  { id: "life", label: "Life scenarios", description: "Think through a choice without predicting private life." },
];
const SUGGESTIONS: Record<ReportChatMode, string[]> = {
  report: [
    "What does this report actually support about their thinking and decision-making?",
    "Which findings are strongest, and which need more evidence?",
    "What communication approach could work best, based on the cited material?",
  ],
  business: [
    "If this person leads a new team, what are three plausible 90-day scenarios?",
    "Where might communication handoffs break down in a business partnership?",
    "What should a leader measure over the next 30, 60 and 90 days?",
  ],
  life: [
    "If they are considering a career change, what scenarios and trade-offs could they explore?",
    "How might someone evaluate a work-life balance decision without assuming private facts?",
    "What additional information is needed to build a useful personal decision scenario?",
  ],
};
function chatKey(scope: ReportChatScope, reportId: string, token?: string) {
  return "mindprint:ask-report:" + scope + ":" + reportId + (scope === "shared" ? ":" + (token?.slice(-16) ?? "") : "");
}
function browserStore(scope: ReportChatScope): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return scope === "paid" || scope === "shared" ? window.sessionStorage : window.localStorage;
  } catch { return null; }
}
function readHistory(scope: ReportChatScope, reportId: string, token?: string): UIMessage[] {
  try {
    return sanitizeChatMessages(JSON.parse(browserStore(scope)?.getItem(chatKey(scope, reportId, token)) ?? "[]"));
  } catch { return []; }
}
function saveHistory(scope: ReportChatScope, reportId: string, messages: UIMessage[], token?: string) {
  try { browserStore(scope)?.setItem(chatKey(scope, reportId, token), JSON.stringify(sanitizeChatMessages(messages))); }
  catch { /* Storage may be disabled on mobile or in private browsing. */ }
}
class ReportChatBoundary extends Component<{ children: ReactNode; onClose?: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Ask This Report panel failed", error, info.componentStack);
  }
  override render() {
    if (this.state.failed) return <div className="flex min-h-[280px] flex-col items-start justify-center gap-3 p-6" role="alert">
      <h3 className="text-lg font-semibold text-white">The report assistant could not open.</h3>
      <p className="text-sm text-fg-muted">Your report is safe. Reload this page and try again.</p>
      {this.props.onClose && <Button type="button" variant="outline" onClick={this.props.onClose}>Close</Button>}
    </div>;
    return this.props.children;
  }
}
export function ReportChatPanel({
  scope, reportId, subject, token, onClose,
}: {
  scope: ReportChatScope; reportId: string; subject: string;
  token?: string; onClose?: () => void;
}) {
  const identity = scope + ":" + reportId + (scope === "shared" ? ":" + token?.slice(-12) : "");
  const [initial, setInitial] = useState<{ identity: string; messages: UIMessage[] } | null>(null);
  useEffect(() => { setInitial({ identity, messages: readHistory(scope, reportId, token) }); }, [identity, scope, reportId, token]);
  return <section className="flex h-full min-h-0 flex-col overflow-hidden bg-[#080808] text-white" aria-label={"Ask this report about " + subject}>
    <header className="flex shrink-0 items-center gap-3 border-b border-[#6b442e] bg-[#111] px-4 py-4">
      <div className="flex size-10 shrink-0 items-center justify-center border border-[#a16b47] text-[#e2a277]"><FileQuestion className="size-5" /></div>
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#e2a277]">MINDPRINT / Ask This Report</div>
        <div className="truncate text-sm text-white">{subject}</div>
      </div>
      {onClose && <button type="button" aria-label="Close report assistant" onClick={onClose} className="shrink-0 border border-[#604331] p-2 text-white hover:bg-[#24170f]"><X size={18} /></button>}
    </header>
    <ReportChatBoundary key={identity} onClose={onClose}>
      {initial === null || initial.identity !== identity ? <div className="p-6 text-sm text-fg-muted">Opening report conversation…</div>
        : <ReportChatConversation key={identity} scope={scope} reportId={reportId} subject={subject} token={token} initial={initial.messages} />}
    </ReportChatBoundary>
  </section>;
}
function ReportChatConversation({
  scope, reportId, subject, token, initial,
}: {
  scope: ReportChatScope; reportId: string; subject: string;
  token?: string; initial: UIMessage[];
}) {
  const [mode, setMode] = useState<ReportChatMode>("report");
  const [mindset, setMindset] = useState<"joseph" | "subject">(scope === "paid" ? "joseph" : "subject");
  const mindsetRef = useRef(mindset);
  mindsetRef.current = mindset;
  const [input, setInput] = useState("");
  const [councilOpen, setCouncilOpen] = useState(false);
  const [councilExpanded, setCouncilExpanded] = useState(true);
  const [councilRoles, setCouncilRoles] = useState<CouncilRoleId[]>(["marketing", "sales", "psychology"]);
  const [councilPeople, setCouncilPeople] = useState<string[]>([]);
  const peopleRef = useRef(councilPeople);
  peopleRef.current = councilPeople;
  const councilRef = useRef(councilRoles);
  councilRef.current = councilRoles;
  const councilEnabledRef = useRef(councilOpen);
  councilEnabledRef.current = councilOpen;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/report-chat",
    headers: (): Record<string, string> => {
      const gate = scope === "vault" ? readGateToken() : null;
      return gate ? { "x-mp-gate": gate } : {};
    },
    body: () => ({
      scope, reportId, token: scope === "paid" || scope === "shared" ? token : undefined,
      mode: modeRef.current,
      mindset: mindsetRef.current,
      councilRoles: councilEnabledRef.current ? councilRef.current : [],
      councilPersonIds: councilEnabledRef.current && scope === "vault" ? peopleRef.current : [],
    }),
  }), [scope, reportId, token]);
  const { messages, sendMessage, status, stop, error, setMessages } = useChat({
    id: "ask-report:" + scope + ":" + reportId + (scope === "shared" ? ":" + token?.slice(-16) : ""),
    messages: initial,
    transport,
  });
  const busy = status === "submitted" || status === "streaming";
  useEffect(() => { saveHistory(scope, reportId, messages, token); }, [scope, reportId, messages, token]);
  const ask = (question: string) => {
    const value = question.trim();
    if (!value || busy || value.length > 2500) return;
    setInput("");
    void sendMessage({ text: value });
  };
  const clear = () => {
    stop();
    setMessages([]);
    saveHistory(scope, reportId, [], token);
    setInput("");
    inputRef.current?.focus();
  };
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="max-h-[42%] shrink-0 overflow-y-auto overscroll-contain border-b border-[#3d2c22]">
      <fieldset disabled={busy} className="min-w-0 space-y-2 px-4 py-3 disabled:opacity-70">
        {scope === "shared" ? <p className="rounded border border-[#6b442e] p-3 text-xs leading-5 text-white/80">Conversation with a Mindprint AI simulation of {subject}, grounded in this report’s professional evidence. This is not the actual person or a live connection.</p> : <div className="flex items-center justify-between gap-2 rounded border border-[#6b442e] p-2 text-xs">
          <div className="min-w-0"><span className="font-mono text-[#e2a277]">{councilOpen ? "COUNCIL ACTIVE" : mindset === "subject" ? "PERSON SIMULATION" : "EVIDENCE ANALYST"}</span>{mindset === "subject" && !councilOpen && <p className="mt-1 text-white/65">AI simulation of {subject}, not the actual person.</p>}</div>
          <div role="group" aria-label="Conversation perspective" className="flex shrink-0 gap-1">
            <button type="button" aria-pressed={mindset === "subject" && !councilOpen} onClick={() => { mindsetRef.current = "subject"; setMindset("subject"); councilEnabledRef.current = false; setCouncilOpen(false); }} className={"rounded border px-2 py-2 " + (mindset === "subject" && !councilOpen ? "border-[#e2a277] bg-[#382217] text-white" : "border-[#49352a] text-white/70")}>Talk as person</button>
            <button type="button" aria-pressed={mindset === "joseph" && !councilOpen} onClick={() => { mindsetRef.current = "joseph"; setMindset("joseph"); councilEnabledRef.current = false; setCouncilOpen(false); }} className={"rounded border px-2 py-2 " + (mindset === "joseph" && !councilOpen ? "border-[#e2a277] bg-[#382217] text-white" : "border-[#49352a] text-white/70")}>Analyst</button>
          </div>
        </div>}
        {scope !== "shared" && <><div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Question mode">
          {MODE_OPTIONS.map(option => <button key={option.id} type="button" role="tab"
            aria-selected={mode === option.id} title={option.description} onClick={() => setMode(option.id)}
            className={"min-w-0 border px-2 py-2 text-center font-mono text-[10px] uppercase leading-4 transition-colors sm:text-[11px] " +
              (mode === option.id ? "border-[#e2a277] bg-[#382217] text-[#f4c19e]" : "border-[#49352a] text-white/75 hover:border-[#a16b47]")}>
            {option.label}
          </button>)}
        </div>
        <p className="text-[11px] leading-5 text-white/65">{MODE_OPTIONS.find(x => x.id === mode)?.description}</p>
        <button type="button" role="switch" aria-checked={councilOpen} onClick={() => setCouncilOpen(v => !v)} className="w-full border border-[#a16b47] p-2 text-left text-xs text-[#f4c19e]">Intelligence Council: {councilOpen ? "On" : "Off"} / {councilRoles.length + (scope === "vault" ? councilPeople.length : 0)} of 5 perspectives</button>
        {councilOpen && <button type="button" aria-expanded={councilExpanded} onClick={() => setCouncilExpanded(v => !v)} className="text-[11px] text-[#f4c19e] hover:underline">{councilExpanded ? "Hide council controls (council stays on)" : "Edit council members"}</button>}
        {councilOpen && councilExpanded && <div className="space-y-2 rounded border border-[#49352a] p-2">
          <p className="text-[11px] text-white/70">AI specialist roles and saved people share five seats. Named perspectives are simulations, not live participation.</p>
          <div className="grid grid-cols-2 gap-1.5">{COUNCIL_ROLES.map(role => <button key={role.id} type="button" aria-pressed={councilRoles.includes(role.id)} disabled={!councilRoles.includes(role.id) && councilRoles.length + councilPeople.length >= 5} onClick={() => setCouncilRoles(prev => prev.includes(role.id) ? prev.filter(id => id !== role.id) : prev.length + councilPeople.length < 5 ? [...prev, role.id] : prev)} className={"border p-2 text-left text-[11px] leading-4 disabled:opacity-50 " + (councilRoles.includes(role.id) ? "border-[#e2a277] bg-[#382217] text-white" : "border-[#49352a] text-white/70")}>{role.title}</button>)}</div>
          {councilRoles.length > 0 && <button type="button" onClick={() => setCouncilRoles([])} className="text-[11px] text-[#f4c19e] hover:underline">Clear AI specialists</button>}
          {scope === "vault" && <CouncilPeoplePicker roles={councilRoles} selectedIds={councilPeople} onChange={setCouncilPeople} disabled={busy} />}
        </div>}</>}
      </fieldset>
    </div>
    <Conversation className="min-h-0 flex-1">
      <ConversationContent className="gap-4 p-4">
        {!messages.length && <>
          <ConversationEmptyState title={councilOpen ? "Intelligence Council" : mindset === "subject" ? "Talk with " + subject : "Ask about " + subject}
            description={scope === "shared" ? "Explore your professional perspective in a natural, first-person AI conversation. Its answers are hypotheses based on the report, not your actual beliefs." : councilOpen ? "Describe your idea. The selected perspectives will explore it together, grounded in available evidence." : mindset === "subject" ? "Ask a direct question in a simulated professional conversation." : "Grounded in this person's report, with citations and explicit uncertainty."}
            icon={<FileQuestion className="size-8 text-[#e2a277]" />} />
          <div className="grid gap-2">
            {(scope === "shared" ? ["What strengths and blind spots should I consider based on this report?", "How might I approach a difficult decision?", "Challenge one of my assumptions based on my professional record."] : mindset === "subject" && !councilOpen ? ["What is a distinctive part of your professional background?", "How would you approach a difficult work decision?", "What would you ask before starting a new project?"] : SUGGESTIONS[mode]).map(question => <button key={question} type="button" onClick={() => ask(question)}
              className="border border-[#543b2b] bg-[#12100f] p-3 text-left text-xs leading-5 text-white/85 transition-colors hover:border-[#df9c71] hover:bg-[#211710]">
              {question}
            </button>)}
          </div>
        </>}
        {messages.map(message => <Message key={message.id} from={message.role}>
          <MessageContent className={message.role === "user" ? "rounded-sm border border-[#91613f] bg-[#25190f] text-white" : "bg-transparent p-0 text-white"}>
            {message.parts.map((part, index) => part.type === "text" ? <MessageResponse key={index}>{part.text}</MessageResponse> : null)}
          </MessageContent>
          {message.role === "assistant" && <AssistantMessageActions text={message.parts.map(p => p.type === "text" ? p.text : "").join("").trim()} messageId={message.id} label={councilOpen ? "Intelligence Council" : subject} disabled={busy && message.id === messages[messages.length - 1]?.id} />}
        </Message>)}
        {status === "submitted" && <p className="text-xs text-white/70"><Shimmer>Reviewing this report's evidence…</Shimmer></p>}
        {error && <div className="border border-red-800 bg-red-950/30 p-3 text-xs text-red-200" role="alert">
          {error.message || "The report assistant could not respond."} Try again, or check your report access.
        </div>}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
    <div className="shrink-0 space-y-2 border-t border-[#604331] bg-[#0d0b0a] p-3">
      <form onSubmit={event => { event.preventDefault(); ask(input); }} className="flex items-end gap-2">
        <textarea ref={inputRef} rows={2} maxLength={2500} aria-label="Question about this report"
          placeholder={scope === "shared" ? "Talk with your Mindprint perspective…" : councilOpen ? "Describe your idea for the council…" : mindset === "subject" ? `Talk with ${subject}…` : mode === "life" ? "What life decision or scenario should we explore?" : mode === "business" ? "Ask a business forecasting question…" : "Ask a question about this report…"}
          value={input} onChange={event => setInput(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); ask(input); } }}
          className="min-h-14 min-w-0 flex-1 resize-none border border-[#6b442e] bg-[#171310] p-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#d39266]" />
        {busy ? <Button type="button" variant="outline" onClick={stop} className="h-14 shrink-0 border-[#b2784d] text-white">Stop</Button>
          : <Button type="submit" disabled={!input.trim()} className="h-14 shrink-0 bg-[#c7814f] px-4 text-black hover:bg-[#e3a777]" aria-label="Send question"><ArrowUp size={18} /></Button>}
      </form>
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1 text-[10px] leading-4 text-white/60"><ShieldCheck size={12} className="shrink-0 text-[#d39266]" />Simulated professional perspective · not verified private thoughts.</p>
        {messages.length > 0 && <button type="button" onClick={clear} className="flex shrink-0 items-center gap-1 text-[10px] text-[#dba47d] hover:underline"><RotateCcw size={12} />Clear</button>}
      </div>
    </div>
  </div>;
}
export function ReportAssistant({
  reportId, subject, open, onClose,
}: {
  reportId: string; subject: string; open: boolean; onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  if (!open) return null;
  return <div className="no-print fixed inset-3 z-[80] overflow-hidden border border-[#a16b47] bg-black shadow-2xl sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(750px,calc(100dvh-50px))] sm:w-[min(530px,calc(100vw-40px))]">
    <ReportChatPanel scope="vault" reportId={reportId} subject={subject} onClose={onClose} />
  </div>;
}
