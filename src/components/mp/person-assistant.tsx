import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Fingerprint, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton, ConversationEmptyState } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import type { Mindprint } from "@/lib/mindprint/types";

export function PersonAssistant({ mp }: { mp: Mindprint }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [initial, setInitial] = useState<UIMessage[]>([]);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!open || !userId) return;
    let active = true;
    setLoaded(false);
    supabase.from("mindprint_conversations").select("messages").eq("owner_id", userId).eq("mindprint_id", mp.id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) toast.error("Could not load the conversation.");
      setInitial(Array.isArray(data?.messages) ? data.messages.filter((m) => !!m && typeof m === "object" && "id" in m && "role" in m && "parts" in m && typeof m.id === "string" && Array.isArray(m.parts)).map((m) => m as unknown as UIMessage) : []);
      setLoaded(true);
    });
    return () => { active = false; };
  }, [open, userId, mp.id]);
  return <div className="no-print fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
    {open && <section className="mb-3 flex h-[min(650px,calc(100dvh-110px))] w-[min(410px,calc(100vw-32px))] flex-col overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl" aria-label={`Ask about ${mp.subject.name}`}>
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-panel-2 px-4 py-3"><span className="flex size-9 items-center justify-center border border-amber/40 text-amber"><Fingerprint className="size-5" /></span><div className="min-w-0 flex-1"><div className="font-mono text-xs uppercase text-amber">MINDPRINT / Analyst</div><div className="truncate text-xs text-fg-muted">{mp.subject.name}</div></div><Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant"><X className="size-4" /></Button></header>
      {!userId ? <AssistantSignIn /> : !loaded ? <div className="p-5 text-sm text-fg-muted">Loading conversation…</div> : <Chat key={`${userId}:${mp.id}`} mp={mp} initial={initial} />}
    </section>}
    <Button className="ml-auto flex h-12 items-center gap-2 rounded-sm border border-amber bg-amber px-4 text-primary-foreground shadow-lg hover:bg-gold-2" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close person assistant" : `Ask about ${mp.subject.name}`}><Fingerprint className="size-5" /><span className="font-mono text-xs uppercase">Ask MINDPRINT</span></Button>
  </div>;
}

function AssistantSignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signup, setSignup] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return <div className="flex flex-1 flex-col justify-center gap-3 p-5"><h3 className="font-display text-xl">Sign in to save your analysis</h3><p className="text-xs text-fg-muted">Your conversation stays available when you return, including on another device.</p>
    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); setPending(true); setError(""); const result = signup ? await supabase.auth.signUp({ email, password }) : await supabase.auth.signInWithPassword({ email, password }); setPending(false); if (result.error) setError(result.error.message); else if (signup && !result.data.session) toast.success("Check your email to confirm your account."); }}>
      <input className="w-full rounded-sm border border-line-strong bg-panel-2 px-3 py-2 text-sm" type="email" required placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="w-full rounded-sm border border-line-strong bg-panel-2 px-3 py-2 text-sm" type="password" minLength={6} required placeholder="Password" aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
      <Button className="w-full" disabled={pending}>{signup ? "Create account" : "Sign in"}</Button>
    </form>
    <Button variant="outline" disabled={pending} onClick={async () => { const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin }); if (result.error) setError(result.error.message); }}>Continue with Google</Button>
    <Button variant="link" onClick={() => { setSignup((v) => !v); setError(""); }}>{signup ? "Already have an account? Sign in" : "New here? Create account"}</Button>
  </div>;
}

function Chat({ mp, initial }: { mp: Mindprint; initial: UIMessage[] }) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const transport = useRef(new DefaultChatTransport({ api: "/api/mindprint-chat", headers: async () => {
    const { data } = await supabase.auth.getSession();
    return { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
  }, body: { mindprintId: mp.id, subject: mp.subject.name, evidence: mp.evidence.map((e) => ({ id: e.id, rawExcerpt: e.rawExcerpt, sourceName: e.sourceName, sourceUrl: e.sourceUrl, confidence: e.confidence })) } })).current;
  const { messages, sendMessage, status, stop, error } = useChat({ id: mp.id, messages: initial, transport, onError: (err) => toast.error(err.message || "The assistant could not answer.") });
  useEffect(() => { textarea.current?.focus(); }, [status]);
  const busy = status === "submitted" || status === "streaming";
  return <div className="flex min-h-0 flex-1 flex-col">
    <Conversation className="min-h-0"><ConversationContent className="gap-4 p-4">
      {!messages.length && <ConversationEmptyState title="Evidence analyst" description="Ask about observable communication, decisions or trust signals." icon={<Fingerprint className="size-8 text-amber" />} />}
      {messages.map((message) => <Message key={message.id} from={message.role}><MessageContent className={message.role === "user" ? "rounded-sm border border-amber/30 bg-amber text-primary-foreground" : "bg-transparent p-0 text-foreground"}>
        {message.parts.map((part, index) => part.type === "text" ? <MessageResponse key={index}>{part.text}</MessageResponse> : part.type === "reasoning" ? null : null)}
      </MessageContent></Message>)}
      {status === "submitted" && <div className="text-sm text-fg-muted"><Shimmer>Reviewing evidence…</Shimmer></div>}
      {error && <p className="text-xs text-danger" role="alert">{error.message}</p>}
    </ConversationContent><ConversationScrollButton /></Conversation>
    <div className="shrink-0 border-t border-line p-3"><PromptInput className="border-line-strong bg-panel-2" onSubmit={({ text }) => { if (!text.trim() || busy) return; sendMessage({ text: text.trim() }); textarea.current?.focus(); }}>
      <PromptInputTextarea ref={textarea} autoFocus placeholder="Ask about this person’s evidence…" disabled={busy} />
      <PromptInputFooter className="justify-end"><PromptInputSubmit status={status} onStop={stop} disabled={status === "submitted"} /></PromptInputFooter>
    </PromptInput><p className="mt-2 text-[10px] text-fg-dim">Answers are hypotheses grounded in cited professional evidence.</p></div>
  </div>;
}