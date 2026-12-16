import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Maximize2, Minimize2, Send, Square } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readGateToken } from "@/lib/gate-client";
import { getState } from "@/lib/mindprint/store";
import { chatWorkingWindow } from "@/lib/mindprint/chat-storage";
import { buildPersonaBrief } from "@/lib/mindprint/persona-chat";
import { factsOnlyMindprint, isAttributedSpeech } from "@/lib/mindprint/facts-only";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { triedForPrompt, withInteractionResult } from "@/lib/mindprint/interaction-log";
import { routeAnswer, routeOmni, type OmniAction, type OmniContext, type OmniMode, type OmniScreen } from "@/lib/mindprint/omni-intents";
import { updateProfile } from "@/components/mp/interaction-ledger";
import type { Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

const TILES: [OmniScreen, string, string][] = [
  ["lock", "Lock", "Identity and evidence"], ["brain", "Brain", "How they think"], ["rehearse", "Rehearse", "Talk track"],
  ["arc", "Arc", "Life arc"], ["print", "Print", "Behaviour print"], ["lab", "Lab", "Cited hypotheses"],
  ["voice", "Voice", "How a line lands"], ["tide", "Tide", "Tone over time"], ["mirror", "Mirror", "Your draft vs them"],
];
const CHIPS: Record<OmniMode, string[]> = {
  ask: ["How do they make decisions?", "What tone do they react to?", "Test: \"We cut install time 18% in one quarter.\"", "Prep me for a pitch meeting", "It landed"],
  talk: ["Can I show you one result from a job like yours?", "We want to roll this out across every site at once.", "What would you need to see before you say yes?"],
};
type Feed = { text: string; tone?: string; at: number };
type Turn = { id: string; sent: boolean; after: number; actions: OmniAction[]; results: { screen: OmniScreen; text: string; tone?: string }[] };

const textOf = (m: UIMessage) => m.parts.map(p => (p.type === "text" ? p.text : "")).join("").trim();

/** One View: all nine Omni View screens at once, driven live by a conversation. */
export function OmniDashboard({ mp, ctx, register }: { mp: Mindprint; ctx: OmniContext; register: (el: HTMLIFrameElement | null, screen: OmniScreen) => void }) {
  const frames = useRef(new Map<OmniScreen, HTMLIFrameElement>());
  const ready = useRef(new Set<OmniScreen>());
  const queue = useRef(new Map<OmniScreen, Record<string, unknown>[]>());
  const [focus, setFocus] = useState<OmniScreen | null>(null);
  const [lit, setLit] = useState<Record<string, number>>({});
  const [feed, setFeed] = useState<Record<string, Feed>>({});
  const [turns, setTurns] = useState<Turn[]>([]);
  const [mode, setMode] = useState<OmniMode>("ask");
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(true);
  const modeRef = useRef(mode); modeRef.current = mode;
  const ctxRef = useRef(ctx); ctxRef.current = ctx;
  const profileRef = useRef(mp); profileRef.current = mp;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, []);

  const post = (screen: OmniScreen, cmd: Record<string, unknown>) => {
    const w = frames.current.get(screen)?.contentWindow;
    if (w && ready.current.has(screen)) w.postMessage({ type: "mp-gev-cmd", cmd }, window.location.origin);
    else queue.current.set(screen, [...(queue.current.get(screen) ?? []), cmd]);
  };
  const run = (actions: OmniAction[]) => {
    const now = Date.now();
    setLit(l => { const n = { ...l }; actions.forEach(a => { n[a.screen] = now; }); return n; });
    setFeed(f => { const n = { ...f }; actions.forEach(a => { n[a.screen] = { text: a.label, at: now }; }); return n; });
    actions.forEach(a => { if (a.cmd) post(a.screen, a.cmd); });
  };

  // Screen pages say when they are ready and what a command produced. Same origin, our frames only.
  useEffect(() => {
    const screenOf = (src: MessageEventSource | null) => [...frames.current].find(([, f]) => f.contentWindow === src)?.[0];
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const screen = screenOf(e.source);
      const d = e.data as Record<string, unknown> | null;
      if (!screen || !d) return;
      if (d.type === "mp-gev-ready") {
        ready.current.add(screen);
        setTimeout(() => {
          const q = queue.current.get(screen) ?? [];
          queue.current.delete(screen);
          const w = frames.current.get(screen)?.contentWindow;
          q.forEach(cmd => w?.postMessage({ type: "mp-gev-cmd", cmd }, window.location.origin));
          if (focus === screen) w?.postMessage({ type: "mp-gev-cmd", cmd: { kind: "tile", on: false } }, window.location.origin);
        }, 700);
      }
      if (d.type === "mp-gev-event" && typeof d.text === "string") {
        const text = d.text.slice(0, 160), tone = typeof d.tone === "string" ? d.tone : undefined;
        setFeed(f => ({ ...f, [screen]: { text, tone, at: Date.now() } }));
        setLit(l => ({ ...l, [screen]: Date.now() }));
        setTurns(t => t.length ? [...t.slice(0, -1), { ...t[t.length - 1], results: [...t[t.length - 1].results, { screen, text, tone }].slice(-8) }] : t);
      }
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [focus]);

  const expand = (s: OmniScreen | null) => {
    const msg = (screen: OmniScreen, on: boolean) => frames.current.get(screen)?.contentWindow?.postMessage({ type: "mp-gev-cmd", cmd: { kind: "tile", on } }, window.location.origin);
    if (focus) msg(focus, true);
    if (s) msg(s, false);
    setFocus(s);
  };
  useEffect(() => {
    if (!focus) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") expand(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const transport = useRef(new DefaultChatTransport({
    api: "/api/mindprint-chat",
    headers: async (): Promise<Record<string, string>> => {
      const headers: Record<string, string> = {};
      const gate = readGateToken();
      if (gate) headers["x-mp-gate"] = gate;
      try { const { data } = await supabase.auth.getSession(); if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`; } catch { /* gate-only users */ }
      return headers;
    },
    prepareSendMessagesRequest: ({ body, messages }) => ({ body: { ...body, messages: chatWorkingWindow(messages) } }),
    body: () => {
      const latest = getState().mindprints.find(p => p.id === profileRef.current.id) ?? profileRef.current;
      const verified = factsOnlyMindprint(withRecoveredEvidence(latest));
      const docs = new Map(verified.sources.map(s => [s.id, s]));
      const evidence = verified.evidence.slice(0, 100).map(e => ({ id: e.id.slice(0, 80), rawExcerpt: e.rawExcerpt.slice(0, 700), sourceName: e.sourceName.slice(0, 150), sourceUrl: e.sourceUrl?.slice(0, 500), confidence: e.confidence, attributed: !!docs.get(e.sourceId) && isAttributedSpeech(docs.get(e.sourceId)!, verified) && !e.signals.includes("fact.professional") }));
      const talk = modeRef.current === "talk";
      return {
        profileContext: talk ? buildPersonaBrief(latest, "") : undefined, tried: triedForPrompt(latest),
        memories: (getState().memories ?? []).filter(x => x.mindprintId === latest.id).slice(-40).map(({ at, ask, learned }) => ({ at, ask, learned })),
        mindprintId: latest.id, subject: latest.subject.name, mindset: talk ? "subject" : "joseph", autoCouncil: false, councilRoles: [], councilPersonIds: [], evidence,
      };
    },
  })).current;
  const { messages, sendMessage, status, stop } = useChat({
    id: "omni-" + mp.id, transport,
    onFinish: ({ message }) => { if (message.role === "assistant") run(routeAnswer(textOf(message), ctxRef.current)); },
    onError: err => toast.error(err.message || "The assistant could not answer."),
  });
  const busy = status === "submitted" || status === "streaming";

  const userMsgs = useMemo(() => messages.filter(m => m.role === "user"), [messages]);
  const userCount = userMsgs.length;
  const chips = (t: Turn) => (t.actions.length > 0 || t.results.length > 0) && <div className="mt-1 flex flex-wrap justify-end gap-1">
    {t.actions.map(a => <button key={a.screen + a.label} type="button" onClick={() => expand(a.screen)} className="rounded-sm border border-cyan-300/40 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-300/10">{a.label}</button>)}
    {t.results.map((r, i) => <span key={i} className={cn("rounded-sm border px-1.5 py-0.5 font-mono text-[10px]", r.tone === "good" ? "border-emerald-400/40 text-emerald-300" : r.tone === "bad" ? "border-rose-400/40 text-rose-300" : "border-line text-fg-muted")}>{r.screen}: {r.text}</span>)}
  </div>;
  const notes = (n: number) => turns.filter(t => !t.sent && t.after === n).map(t => <div key={t.id} className="mb-2">{chips(t)}</div>);
  const send = (raw: string) => {
    const text = raw.trim().slice(0, 2500);
    if (!text || busy) return;
    const route = routeOmni(text, mode, ctx);
    if (route.outcome && !mp.demo) {
      const last = [...(mp.interactions ?? [])].reverse().find(i => i.kind !== "outcome" && !i.result);
      if (last) {
        updateProfile(mp.id, m => withInteractionResult(m, last.id, route.outcome!));
        route.actions = route.actions.map(a => a.screen === "lab" && !a.cmd ? { ...a, label: "Learning loop: “" + last.text.slice(0, 50) + "” marked " + route.outcome } : a);
      } else route.actions = route.actions.filter(a => a.cmd || a.screen !== "lab");
    }
    const id = "t" + Date.now(), sent = !(route.outcome && text.split(/\s+/).length <= 4); // "it landed" needs no answer
    setTurns(t => [...t, { id, sent, after: userCount, actions: route.actions, results: [] }].slice(-40));
    run(route.actions);
    setDraft("");
    if (sent) void sendMessage({ text, metadata: { turn: id } });
  };

  const now = Date.now();
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-1.5 overflow-auto p-1.5 lg:grid-cols-3">
      {TILES.map(([s, label, sub]) => {
        const hot = now - (lit[s] ?? 0) < 4000, f = feed[s], big = focus === s;
        return <section key={s} aria-label={label + " screen"}
          className={cn("relative flex min-h-[150px] flex-col overflow-hidden rounded-sm border bg-black transition-shadow duration-500",
            hot ? "border-cyan-300 shadow-[0_0_24px_rgba(103,232,249,.45)]" : "border-line",
            big && "fixed inset-x-2 top-16 z-40 shadow-2xl", big && (open ? "bottom-[17.5rem]" : "bottom-24"))}>
          <header className="flex items-center gap-2 border-b border-line/70 px-2 py-1 font-mono text-[10px] uppercase tracking-wider">
            <span className={cn("size-1.5 rounded-full", hot ? "animate-pulse bg-cyan-300" : "bg-fg-dim")} aria-hidden />
            <span className="text-white">{label}</span><span className="truncate text-fg-dim normal-case tracking-normal">{sub}</span>
            <button type="button" onClick={() => expand(big ? null : s)} aria-label={big ? "Back to all screens" : "Open " + label + " full size"} className="ml-auto inline-flex min-h-7 items-center gap-1 rounded-sm px-1.5 text-fg-muted hover:text-white">
              {big ? <Minimize2 size={12} /> : <Maximize2 size={12} />}</button>
          </header>
          <div className="relative flex-1">
            <iframe ref={el => { if (el) frames.current.set(s, el); else frames.current.delete(s); register(el, s); }} title={"Omni View " + label + " for " + mp.subject.name}
              src={"/gev/" + s + ".html?live=1&tile=1"} allow="clipboard-write" loading="eager" className="absolute inset-0 h-full w-full border-0" />
            {!big && <button type="button" className="absolute inset-0 cursor-zoom-in" aria-label={"Open " + label + " full size"} onClick={() => expand(s)} />}
          </div>
          <footer className={cn("truncate border-t border-line/70 px-2 py-1 text-[11px]", f?.tone === "good" ? "text-emerald-300" : f?.tone === "bad" ? "text-rose-300" : hot ? "text-cyan-200" : "text-fg-dim")} aria-live="polite">
            {f ? f.text : "Waiting for the conversation"}</footer>
        </section>;
      })}
    </div>
    {focus && <button type="button" aria-label="Close full size screen" className="fixed inset-0 z-30 bg-black/70" onClick={() => expand(null)} />}

    <div className="relative z-50 border-t border-line bg-[#05070a]">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2 text-xs">
        <div role="radiogroup" aria-label="Conversation mode" className="flex overflow-hidden rounded-sm border border-line">
          {(["ask", "talk"] as OmniMode[]).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={busy} onClick={() => setMode(m)}
            className={cn("min-h-8 px-3 font-mono text-[10px] uppercase tracking-wider", mode === m ? "bg-cyan-300 text-black" : "text-fg-muted hover:text-white")}>
            {m === "ask" ? "Ask about them" : "Talk to " + (mp.subject.name.split(" ")[0] || "them")}</button>)}
        </div>
        <span className="text-fg-dim">{mode === "ask" ? "Questions light the screens they touch. Quote a line to test it in Voice." : "Each line you say is tested in Voice and Lab. The reply is an AI simulation from cited evidence."}</span>
        <button type="button" className="ml-auto min-h-8 px-2 text-fg-muted hover:text-white" onClick={() => setOpen(o => !o)}>{open ? "Hide chat" : "Show chat"}</button>
      </div>
      {open && <div className="max-h-44 overflow-y-auto px-3 py-2 text-sm" aria-live="polite">
        {!messages.length && !turns.length && <p className="text-fg-dim">Start the conversation. Every message moves the screens above.</p>}
        {messages.map(m => {
          const ui = userMsgs.indexOf(m), meta = m.metadata as { turn?: string } | undefined, turn = meta?.turn ? turns.find(t => t.id === meta.turn) : undefined;
          return <div key={m.id}>{ui >= 0 && notes(ui)}<div className={cn("mb-2", m.role === "user" ? "text-right" : "")}>
            <div className={cn("inline-block max-w-[90%] whitespace-pre-wrap rounded-sm px-2.5 py-1.5 text-left", m.role === "user" ? "bg-cyan-300/15 text-white" : "bg-white/5 text-fg")}>{textOf(m) || (busy ? "…" : "")}</div>
            {turn && chips(turn)}
          </div></div>;
        })}
        {notes(userCount)}
      </div>}
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-1.5">
        {CHIPS[mode].map(c => <button key={c} type="button" disabled={busy} onClick={() => send(c)} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11px] text-fg-muted hover:border-cyan-300/60 hover:text-white disabled:opacity-50">{c}</button>)}
      </div>
      <form className="flex items-end gap-2 px-3 pb-3" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={2500} aria-label="Message"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
          placeholder={mode === "ask" ? "Ask about " + mp.subject.name + ", or paste a draft with “draft:”…" : "Say something to " + mp.subject.name + "…"}
          className="max-h-28 min-h-11 flex-1 resize-none rounded-sm border border-line bg-black px-3 py-2.5 text-base text-white outline-none focus:border-cyan-300 sm:text-sm" />
        {busy ? <button type="button" onClick={() => void stop()} aria-label="Stop" className="grid size-11 place-items-center rounded-sm border border-line text-white"><Square size={16} /></button>
          : <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-11 place-items-center rounded-sm bg-cyan-300 text-black disabled:opacity-40"><Send size={16} /></button>}
      </form>
    </div>
  </div>;
}
