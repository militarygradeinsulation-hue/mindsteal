import { useEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Maximize2, Send, Square, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readGateToken } from "@/lib/gate-client";
import { getState } from "@/lib/mindprint/store";
import { chatWorkingWindow } from "@/lib/mindprint/chat-storage";
import { buildPersonaBrief } from "@/lib/mindprint/persona-chat";
import { factsOnlyMindprint, isAttributedSpeech } from "@/lib/mindprint/facts-only";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { lineTerms, triedForPrompt, withInteraction, withInteractionResult } from "@/lib/mindprint/interaction-log";
import { routeAnswer, routeOmni, type OmniAction, type OmniMode, type OmniScreen } from "@/lib/mindprint/omni-intents";
import { mirrorRead, voiceRead, type MirrorRead, type VoiceRead } from "@/lib/mindprint/omni-engines";
import type { GevLive, GevLock, GevRehearsal } from "@/lib/mindprint/godseye-brain";
import type { ArcLive, LabLive, MirrorLive, PrintLive, TideLive, VoiceLive } from "@/lib/mindprint/godseye-mind";
import { updateProfile } from "@/components/mp/interaction-ledger";
import type { Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import { Meter } from "@/components/mp/omni/screen-workbench";
import type { ScreenCoverage } from "@/lib/mindprint/omni-coverage";

export type OmniLive = GevLive & { lock: GevLock; rehearsal: GevRehearsal | null; arc: ArcLive | null; print: PrintLive | null; lab: LabLive | null; voice: VoiceLive | null; tide: TideLive | null; mirror: MirrorLive | null };
type Props = {
  mp: Mindprint; live: OmniLive;
  register: (el: HTMLIFrameElement | null, screen: OmniScreen) => void;
  onOutcome: (key: string, result: "confirmed" | "refuted") => void;
  onRebuild: () => void; rebuilding: boolean;
  onOpen: (view: "trail" | "research") => void;
  /** Screens with too little evidence, from omniCoverage: their panel shows what is missing. */
  missing?: Partial<Record<OmniScreen, ScreenCoverage>>;
  onWorkbench?: (s: OmniScreen) => void;
};
type Turn = { id: string; sent: boolean; after: number; actions: OmniAction[] };

// One palette for the whole system.
const C = { cyan: "#36dcff", amber: "#ffb300", green: "#4be3a0", red: "#ff6b5e", violet: "#b9a2ff", dim: "#5d7d8a", line: "rgba(54,220,255,.16)" };
const GROUP_COL: Record<string, string> = { cortex: C.cyan, limbic: C.amber, memory: C.violet, autopilot: C.green, senses: "#6aa8ff" };
const TONE = [["Pride", C.amber], ["Drive", C.cyan], ["Warmth", C.green], ["Caution", C.violet], ["Frustration", C.red]] as const;
const TONE_ID = ["pride", "drive", "warm", "caution", "frus"];
const ARC_COL: Record<string, string> = { mem: C.violet, dec: C.amber, think: C.cyan, lead: C.green };
const CHIPS: Record<OmniMode, string[]> = {
  ask: ["How do they make decisions?", "What tone do they react to?", "Test: \"We cut install time 18% in one quarter.\"", "Prep me for a pitch meeting", "It landed"],
  talk: ["Can I show you one result from a job like yours?", "We want to roll this out across every site at once.", "What would you need to see before you say yes?"],
};
const textOf = (m: UIMessage) => m.parts.map(p => (p.type === "text" ? p.text : "")).join("").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** One View: nine instruments of one system, each built for this layout and driven live by the conversation. */
export function OmniDashboard({ mp, live, register, onOutcome, onRebuild, rebuilding, onOpen, missing = {}, onWorkbench }: Props) {
  const [lit, setLit] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<Record<string, { text: string; tone?: "good" | "bad" }>>({});
  const [focus, setFocus] = useState<OmniScreen | null>(null);
  const [labKey, setLabKey] = useState<string | null>(null);
  const [printDim, setPrintDim] = useState<number | null>(null);
  const [arcYear, setArcYear] = useState<number | null>(null);
  const [tideTheme, setTideTheme] = useState<number | null>(null);
  const [tideMap, setTideMap] = useState(false);
  const [voiceHist, setVoiceHist] = useState<VoiceRead[]>([]);
  const [mirror, setMirror] = useState<(MirrorRead & { text: string }) | null>(null);
  const [brainHits, setBrainHits] = useState<string[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [mode, setMode] = useState<OmniMode>("ask");
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(true);
  const modeRef = useRef(mode); modeRef.current = mode;
  const liveRef = useRef(live); liveRef.current = live;
  const profileRef = useRef(mp); profileRef.current = mp;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 800); return () => clearInterval(t); }, []);
  const ctx = { lab: live.lab, tide: live.tide, arc: live.arc, print: live.print };

  const say = (screen: OmniScreen, text: string, tone?: "good" | "bad") => {
    setStatus(s => ({ ...s, [screen]: { text, tone } }));
    setLit(l => ({ ...l, [screen]: Date.now() }));
  };
  const log = (tool: "voice" | "mirror", text: string, extra: { score?: number; keys?: string[] } = {}) => {
    if (!profileRef.current.demo) updateProfile(profileRef.current.id, m => withInteraction(m, { tool, kind: "tried", text, hypothesisKeys: extra.keys, score: extra.score }));
  };
  /** Apply one action to its instrument. */
  const apply = (a: OmniAction, source: string) => {
    const L = liveRef.current, c = a.cmd ?? {};
    switch (c.kind) {
      case "voice-test": {
        const r = voiceRead(String(c.text), L.voice);
        setVoiceHist(h => [...h, r].slice(-8)); log("voice", r.text, { score: r.d, keys: r.keys });
        return say("voice", (r.d > 0 ? "+" : "") + r.d + " interest · " + clip(r.think, 90), r.d > 0 ? "good" : r.d < 0 ? "bad" : undefined);
      }
      case "mirror-read": {
        if (!L.mirror) return say("mirror", "No trait data to compare yet");
        const r = mirrorRead(String(c.text), L.mirror.dims); setMirror({ ...r, text: String(c.text) }); log("mirror", String(c.text));
        return say("mirror", "Match " + r.match + "% · " + r.clashes + " clashes · fix first: " + L.mirror.dims[r.order[0]].title, r.match >= 75 ? "good" : r.match < 55 ? "bad" : undefined);
      }
      case "lab-select": { const h = L.lab?.h.find(x => x.key === c.key); setLabKey(String(c.key)); return say("lab", h ? h.code + " · " + h.p + "% · " + clip(h.short, 70) : a.label); }
      case "print-dim": { const d = L.print?.dims[Number(c.i)]; setPrintDim(Number(c.i)); return say("print", d ? d.l + " / " + d.r + " · " + d.title : a.label); }
      case "arc-year": { setArcYear(Number(c.year)); const n = L.arc?.rec.filter(r => Math.floor(r.y) === Number(c.year)).length ?? 0; return say("arc", c.year + " · " + n + " dated record" + (n === 1 ? "" : "s")); }
      case "arc-play": { setArcYear(null); return say("arc", "Full life arc"); }
      case "tide-theme": { const t = L.tide?.th[Number(c.i)]; setTideTheme(Number(c.i)); setTideMap(false); return say("tide", t ? t.p + " · " + t.label : a.label, t && /LAND/.test(t.p) ? "good" : t && /FAIL/.test(t.p) ? "bad" : undefined); }
      case "tide-year": { setArcYear(Number(c.year)); return say("tide", "Tone around " + c.year); }
      case "tide-map": { setTideMap(true); return say("tide", "Mood map: valence × arousal"); }
    }
    if (a.screen === "brain") {
      const T = new Set(lineTerms(source));
      const hits = L.nodes.filter(n => n.surf && lineTerms(n.title + " " + n.quote + " " + n.category).some(w => T.has(w))).slice(0, 5).map(n => n.id);
      setBrainHits(hits);
      return say("brain", hits.length ? hits.length + " records light up" : "No saved record uses those words");
    }
    say(a.screen, a.label.replace(/^\w+: /, ""));
  };
  const run = (actions: OmniAction[], source: string) => actions.forEach(a => apply(a, source));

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
  const { messages, sendMessage, status: chatStatus, stop } = useChat({
    id: "omni-" + mp.id, transport,
    onFinish: ({ message }) => { if (message.role === "assistant") { const t = textOf(message), L = liveRef.current; run(routeAnswer(t, { lab: L.lab, tide: L.tide, arc: L.arc, print: L.print }), t); } },
    onError: err => toast.error(err.message || "The assistant could not answer."),
  });
  const busy = chatStatus === "submitted" || chatStatus === "streaming";
  const userMsgs = useMemo(() => messages.filter(m => m.role === "user"), [messages]);

  const send = (raw: string) => {
    const text = raw.trim().slice(0, 2500);
    if (!text || busy) return;
    const route = routeOmni(text, mode, ctx);
    if (route.outcome && !mp.demo) {
      const last = [...(mp.interactions ?? [])].reverse().find(i => i.kind !== "outcome" && !i.result);
      if (last) {
        updateProfile(mp.id, m => withInteractionResult(m, last.id, route.outcome!));
        route.actions = route.actions.map(a => a.screen === "lab" && !a.cmd ? { ...a, label: "Learning loop: “" + clip(last.text, 44) + "” " + route.outcome } : a);
      } else route.actions = route.actions.filter(a => a.cmd || a.screen !== "lab");
    }
    const id = "t" + Date.now(), sent = !(route.outcome && text.split(/\s+/).length <= 4);
    setTurns(t => [...t, { id, sent, after: userMsgs.length, actions: route.actions }].slice(-40));
    run(route.actions, text);
    setDraft("");
    if (sent) void sendMessage({ text, metadata: { turn: id } });
  };

  const now = Date.now();
  const hot = (s: OmniScreen) => now - (lit[s] ?? 0) < 4500;
  const gapBody = (s: OmniScreen, title: string, g: ScreenCoverage) => <div className="flex h-full flex-col gap-2 overflow-y-auto px-3 pb-2 pt-1 text-[11px]">
    <p className="leading-snug text-[#d6f0ee]">{g.missing}</p>
    <div className="grid gap-1.5">{g.reqs.map(r => <Meter key={r.label} label={r.label} have={r.have} need={r.need} />)}</div>
    {onWorkbench && <button type="button" onClick={() => onWorkbench(s)} className="mt-auto min-h-8 self-start border border-amber/60 px-3 text-[10px] uppercase tracking-wider text-amber">Open {title} workbench</button>}
  </div>;
  const panel = (s: OmniScreen, n: string, title: string, sub: string, body: ReactNode) => {
    const g = missing[s];
    return <Panel key={s} n={n} title={title} sub={g ? "Evidence missing" : sub} area={s} hot={hot(s)} status={status[s]} onExpand={() => setFocus(s)}>{g ? gapBody(s, title, g) : body}</Panel>;
  };
  const empty = (text: string, action?: [string, () => void]) => <div className="grid h-full place-items-center p-4 text-center text-[11px] leading-relaxed text-[#9cc4d4]">
    <div><p className="mx-auto max-w-[34ch]">{text}</p>{action && <button type="button" disabled={rebuilding && action[0].startsWith("Rebuild")} onClick={action[1]} className="mt-2 min-h-8 border border-amber/60 px-3 text-[10px] uppercase tracking-wider text-amber disabled:opacity-50">{rebuilding && action[0].startsWith("Rebuild") ? "Rebuilding…" : action[0]}</button>}</div></div>;
  const rebuildAct: [string, () => void] = ["Rebuild analysis", onRebuild];
  const L = live;

  const chips = (t: Turn) => t.actions.length > 0 && <div className="mt-1 flex flex-wrap justify-end gap-1">
    {t.actions.map(a => <span key={a.screen + a.label} className="rounded-sm border border-cyan-300/40 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">{a.label}</span>)}</div>;
  const notes = (n: number) => turns.filter(t => !t.sent && t.after === n).map(t => <div key={t.id} className="mb-2">{chips(t)}</div>);

  return <div className="flex min-h-0 flex-1 flex-col bg-[#020407] text-[#d6f0ee]" style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
    <div className="omni-grid grid min-h-0 flex-1 auto-rows-min content-start gap-px overflow-y-auto bg-[#020407] lg:bg-[rgba(54,220,255,.12)]">
      <style>{`@media (min-width:1024px){.omni-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,minmax(250px,1fr));grid-auto-rows:auto;align-content:stretch;grid-template-areas:"lock brain brain lab" "print brain brain voice" "arc tide rehearse mirror"}${["lock","brain","lab","print","voice","arc","tide","rehearse","mirror"].map(a => `.omni-${a}{grid-area:${a}}`).join("")}}`}</style>
      {panel("lock", "01", "Lock", "Identity and evidence", <LockPanel lock={L.lock} />)}
      {panel("brain", "02", "Brain", "How they think", <BrainPanel live={L} hits={brainHits} />)}
      {panel("lab", "03", "Lab", "Cited hypotheses", L.lab ? <LabPanel lab={L.lab} sel={labKey} onSel={setLabKey} onOutcome={mp.demo ? undefined : onOutcome} /> : empty("No cited hypotheses yet. Rebuild analysis reads the saved sources again.", rebuildAct))}
      {panel("print", "04", "Print", "Behaviour print", L.print ? <PrintPanel print={L.print} sel={printDim} onSel={setPrintDim} /> : empty("Not enough cited language for a behaviour print yet.", rebuildAct))}
      {panel("voice", "05", "Voice", "How a line lands", <VoicePanel hist={voiceHist} rules={L.voice?.rules.length ?? 0} onTry={t => send(mode === "talk" ? t : "test: " + t)} />)}
      {panel("arc", "06", "Arc", "Life arc", L.arc ? <ArcPanel arc={L.arc} year={arcYear} onYear={setArcYear} /> : empty("Fewer than three dated records. Add dates in the Life Trail or run Auto Research.", ["Open Life Trail", () => onOpen("trail")]))}
      {panel("tide", "07", "Tide", "Tone over time", L.tide ? <TidePanel tide={L.tide} theme={tideTheme} map={tideMap} year={arcYear} onTheme={i => { setTideTheme(i); setTideMap(false); }} onMap={() => setTideMap(m => !m)} /> : empty("Fewer than three quotes with a published date. Auto Research can add dated posts and talks.", ["Auto Research", () => onOpen("research")]))}
      {panel("rehearse", "08", "Rehearse", "Talk track", L.rehearsal ? <RehearsePanel r={L.rehearsal} /> : empty("A talk track needs at least two cited hypotheses.", rebuildAct))}
      {panel("mirror", "09", "Mirror", "Your draft vs them", L.mirror ? <MirrorPanel m={L.mirror} read={mirror} onRead={t => send("draft: " + t)} /> : empty("No trait data to compare a draft against yet.", rebuildAct))}
    </div>

    {focus && <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-2 sm:p-4" role="dialog" aria-label={focus + " full screen"}>
      <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wider text-cyan-200">
        <span>{focus} · full instrument</span>
        <button type="button" onClick={() => setFocus(null)} className="inline-flex min-h-9 items-center gap-1 border border-line px-3 text-white"><X size={14} /> Back to One View</button></div>
      <iframe ref={el => register(el, focus)} title={"Omni View " + focus + " for " + mp.subject.name} src={"/gev/" + focus + ".html?live=1"} allow="clipboard-write" className="min-h-0 w-full flex-1 border border-line" />
    </div>}

    <div className="border-t border-[rgba(54,220,255,.22)] bg-[#03080c]" style={{ fontFamily: "Inter, ui-sans-serif, system-ui" }}>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2 text-xs">
        <div role="radiogroup" aria-label="Conversation mode" className="flex overflow-hidden rounded-sm border border-line font-mono">
          {(["ask", "talk"] as OmniMode[]).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={busy} onClick={() => setMode(m)}
            className={cn("min-h-8 px-3 text-[10px] uppercase tracking-wider", mode === m ? "bg-cyan-300 text-black" : "text-fg-muted hover:text-white")}>
            {m === "ask" ? "Ask about them" : "Talk to " + (mp.subject.name.split(" ")[0] || "them")}</button>)}
        </div>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {CHIPS[mode].map(c => <button key={c} type="button" disabled={busy} onClick={() => send(c)} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11px] text-fg-muted hover:border-cyan-300/60 hover:text-white disabled:opacity-50">{c}</button>)}
        </div>
        <button type="button" className="min-h-8 shrink-0 px-2 text-fg-muted hover:text-white" onClick={() => setOpen(o => !o)}>{open ? "Hide chat" : "Show chat"}</button>
      </div>
      {open && (messages.length > 0 || turns.length > 0) && <div className="max-h-24 overflow-y-auto px-3 pt-1.5 text-sm" aria-live="polite">
        {messages.map(m => {
          const ui = userMsgs.indexOf(m), meta = m.metadata as { turn?: string } | undefined, turn = meta?.turn ? turns.find(t => t.id === meta.turn) : undefined;
          return <div key={m.id}>{ui >= 0 && notes(ui)}<div className={cn("mb-2", m.role === "user" ? "text-right" : "")}>
            <div className={cn("inline-block max-w-[90%] whitespace-pre-wrap rounded-sm px-2.5 py-1.5 text-left", m.role === "user" ? "bg-cyan-300/15 text-white" : "bg-white/5 text-fg")}>{textOf(m) || "…"}</div>
            {turn && chips(turn)}</div></div>;
        })}
        {notes(userMsgs.length)}
      </div>}
      <form className="flex items-end gap-2 px-3 pb-2 pt-1.5" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={2500} aria-label="Message"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
          placeholder={mode === "ask" ? "Ask about " + mp.subject.name + ". Quote a line to test it, or start with “draft:” to read an email…" : "Say something to " + mp.subject.name + ". Each line is scored live; replies are an AI simulation from cited evidence."}
          className="max-h-28 min-h-10 flex-1 resize-none rounded-sm border border-line bg-black px-3 py-2.5 text-base text-white outline-none focus:border-cyan-300 sm:text-sm" />
        {busy ? <button type="button" onClick={() => void stop()} aria-label="Stop" className="grid size-11 place-items-center rounded-sm border border-line text-white"><Square size={16} /></button>
          : <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-11 place-items-center rounded-sm bg-cyan-300 text-black disabled:opacity-40"><Send size={16} /></button>}
      </form>
    </div>
  </div>;
}

function Panel({ n, title, sub, area, hot, status, onExpand, children }: { n: string; title: string; sub: string; area: string; hot: boolean; status?: { text: string; tone?: "good" | "bad" }; onExpand: () => void; children: ReactNode }) {
  return <section aria-label={title} className={cn("omni-" + area, "relative flex min-h-[260px] border-b border-[rgba(54,220,255,.14)] lg:border-b-0 flex-col overflow-hidden bg-[#020407] transition-[box-shadow] duration-700 lg:min-h-0", area === "brain" && "min-h-[380px]", hot && "z-10 shadow-[inset_0_0_0_1px_#36dcff,0_0_28px_rgba(54,220,255,.35)]")}>
    <header className="flex items-center gap-2 px-3 pt-2 text-[10px] uppercase tracking-[.14em]">
      <span className="text-[#5d7d8a]">{n}</span>
      <span className={cn("size-1.5 rounded-full", hot ? "animate-pulse bg-[#36dcff]" : "bg-[#1d3440]")} aria-hidden />
      <span className="font-semibold text-white">{title}</span><span className="truncate normal-case tracking-normal text-[#5d7d8a]">{sub}</span>
      <button type="button" onClick={onExpand} aria-label={"Open " + title + " full screen"} className="ml-auto grid size-7 place-items-center text-[#5d7d8a] hover:text-white"><Maximize2 size={12} /></button>
    </header>
    <div className="min-h-0 flex-1">{children}</div>
    <footer aria-live="polite" className={cn("truncate border-t border-[rgba(54,220,255,.1)] px-3 py-1 text-[10.5px]", status?.tone === "good" ? "text-[#4be3a0]" : status?.tone === "bad" ? "text-[#ff6b5e]" : hot ? "text-[#36dcff]" : "text-[#3e5966]")}>
      {status ? "▸ " + status.text : "▸ idle"}</footer>
  </section>;
}

function Bar({ v, col }: { v: number; col: string }) {
  return <span className="block h-1 w-full bg-[#0c1a20]"><span className="block h-full transition-[width] duration-700" style={{ width: Math.max(2, Math.min(100, v)) + "%", background: col }} /></span>;
}

function LockPanel({ lock }: { lock: GevLock }) {
  const pct = Math.round(Number(lock.lock) * 100);
  return <div className="flex h-full flex-col gap-2 px-3 pb-2 pt-1 text-[11px]">
    <div className="flex items-end gap-3">
      <div className="text-3xl font-semibold leading-none" style={{ color: pct >= 60 ? C.green : pct >= 30 ? C.amber : C.red }}>{lock.lock}</div>
      <div className="pb-0.5 text-[10px] uppercase leading-tight text-[#9cc4d4]">identity<br />lock</div>
      <div className="ml-auto grid grid-cols-3 gap-x-3 text-right text-[10px] uppercase text-[#5d7d8a]">
        <span><b className="block text-base text-[#4be3a0]">{lock.kept}</b>kept</span><span><b className="block text-base text-[#ffb300]">{lock.cut}</b>cut</span><span><b className="block text-base text-[#ff6b5e]">{lock.blocked}</b>broker</span></div>
    </div>
    <p className="truncate text-[10px] text-[#9cc4d4]">{lock.subjectLine || "No subject line"}</p>
    <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
      {lock.sources.slice(0, 12).map((s, i) => <li key={i} className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-[9px] font-semibold" style={{ color: s.color }}>{s.status}</span>
        <span className="w-0 min-w-0 flex-1 truncate text-white">{s.host}</span>
        <span className="hidden w-0 min-w-0 flex-[1.4] truncate text-[10px] text-[#5d7d8a] xl:block">{s.why}</span></li>)}
    </ul>
  </div>;
}

// A fixed brain-shaped point shell (two hemispheres with folds), the same for every profile.
const SHELL: [number, number, number][] = (() => {
  const out: [number, number, number][] = []; let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1600; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    let x = r * Math.cos(th), y = u, z = r * Math.sin(th);
    const fold = 1 + 0.05 * Math.sin(x * 14 + y * 9) * Math.sin(z * 11 - y * 7);
    x *= 1.05 * fold; y *= 0.72 * fold; z *= 0.86 * fold;
    if (y < -0.45 && Math.abs(z) > 0.55) continue; // temporal lobes, not a sphere bottom
    x += x > 0 ? 0.04 : -0.04; // the gap between hemispheres
    out.push([x, y, z]);
  }
  return out;
})();

function BrainPanel({ live, hits }: { live: GevLive; hits: string[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const nodes = live.nodes, byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const span = useMemo(() => Math.max(0.5, ...nodes.flatMap(n => [Math.abs(n.p[0]), Math.abs(n.p[1]) * 1.3])), [nodes]);
  const hitsRef = useRef(new Set(hits)); hitsRef.current = new Set(hits);
  const selRef = useRef(sel); selRef.current = sel;
  const proj = useRef(new Map<string, [number, number]>());
  useEffect(() => { if (hits.length) setSel(hits[0]); }, [hits]);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const g = c.getContext("2d"); if (!g) return;
    let raf = 0, last = 0; const t0 = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 33) return; last = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
      if (!W || !H) return;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const T = (t - t0) / 1000, yaw = Math.sin(T / 9) * 0.7, pitch = 0.18, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const R = Math.min(W / 2.3, H / 1.75), cx = W / 2, cyy = H / 2 + R * 0.05;
      const P = (x: number, y: number, z: number) => { const X = x * cy + z * sy, Z0 = -x * sy + z * cy, Y = y * cp - Z0 * sp, Z = y * sp + Z0 * cp; const k = 1 / (1 + Z * 0.18); return [cx + X * R * k, cyy - Y * R * k, Z] as const; };
      // glow
      const grd = g.createRadialGradient(cx, cyy, 0, cx, cyy, R * 1.2); grd.addColorStop(0, "rgba(54,220,255,.10)"); grd.addColorStop(1, "rgba(54,220,255,0)");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // shell
      for (const s of SHELL) { const [x, y, z] = P(s[0], s[1], s[2]); const a = 0.16 + 0.55 * (1 - (z + 1.1) / 2.2); g.fillStyle = `rgba(110,210,235,${a.toFixed(3)})`; g.fillRect(x, y, 1.5, 1.5); }
      // records
      const pos = new Map<string, readonly [number, number, number]>();
      for (const n of nodes) pos.set(n.id, P(n.p[0] / span * 0.95, n.p[1] / span * 0.95 * 1.25, n.p[2] / span * 0.95));
      const H1 = hitsRef.current, S = selRef.current;
      g.lineWidth = 0.7;
      for (const [a, b, k] of live.links) { const A = pos.get(a), B = pos.get(b); if (!A || !B) continue; const on = H1.has(a) || H1.has(b) || S === a || S === b;
        g.strokeStyle = on ? "rgba(54,220,255,.85)" : k === "x" ? "rgba(255,179,0,.22)" : "rgba(54,220,255,.13)"; g.lineWidth = on ? 1.2 : 0.6;
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }
      proj.current.clear();
      for (const n of nodes) { const q = pos.get(n.id)!, col = GROUP_COL[n.g] ?? C.cyan, on = H1.has(n.id) || S === n.id;
        proj.current.set(n.id, [q[0], q[1]]);
        const r = (n.id === "core" ? 5 : on ? 4.2 : n.hyp ? 3 : 2.2) / (1 + q[2] * 0.18);
        if (on) { const pr = r * (2.4 + Math.sin(T * 4) * 0.6), gg = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], pr * 2); gg.addColorStop(0, col + "aa"); gg.addColorStop(1, col + "00"); g.fillStyle = gg; g.beginPath(); g.arc(q[0], q[1], pr * 2, 0, 7); g.fill(); }
        g.fillStyle = col; g.globalAlpha = on ? 1 : 0.85; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fill(); g.globalAlpha = 1;
        if (on && n.tag) { g.font = "600 10px 'JetBrains Mono', monospace"; g.fillStyle = "#e8fbff"; const lab = n.code + " " + clip(n.tag, 22), w = g.measureText(lab).width; g.fillText(lab, q[0] + r + 4 + w > W - 4 ? q[0] - r - 4 - w : q[0] + r + 4, q[1] - r - 2); }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nodes, live.links, span]);
  const click = (e: RMouseEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: string | null = null, bd = 18 * 18;
    proj.current.forEach(([px, py], id) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = id; } });
    if (best) setSel(best);
  };
  const s = sel ? byId.get(sel) : undefined;
  const counts = Object.entries(nodes.reduce<Record<string, number>>((a, n) => { a[n.g] = (a[n.g] ?? 0) + 1; return a; }, {}));
  return <div className="flex h-full flex-col lg:flex-row">
    <div className="relative min-h-[220px] flex-1">
      <canvas ref={cv} onClick={click} className="absolute inset-0 h-full w-full cursor-crosshair" role="img" aria-label={nodes.length + " records placed in thinking regions"} />
      <div className="pointer-events-none absolute left-3 top-1 flex flex-wrap gap-x-3 text-[9px] uppercase tracking-wider text-[#5d7d8a]">
        {counts.map(([g, n]) => <span key={g}><span style={{ color: GROUP_COL[g] }}>●</span> {g} {n}</span>)}</div>
      <p className="pointer-events-none absolute bottom-1 left-3 text-[9px] uppercase tracking-wider text-[#3e5966]">Regions are illustrative, not measured activity</p>
    </div>
    <aside className="flex max-h-40 flex-col gap-1 overflow-y-auto border-t border-[rgba(54,220,255,.1)] px-3 py-2 text-[11px] lg:max-h-none lg:w-[36%] lg:border-l lg:border-t-0">
      {s ? <>
        <span className="text-[9px] uppercase tracking-wider" style={{ color: GROUP_COL[s.g] }}>{s.code} · {s.region}</span>
        <b className="font-semibold leading-snug text-white">{clip(s.title, 120)}</b>
        {s.quote && <q className="leading-snug text-[#9cc4d4]">{clip(s.quote.replace(/^[“"]|[”"]$/g, ""), 220)}</q>}
        {s.read && <p className="leading-snug text-[#d6f0ee]">{clip(s.read, 220)}</p>}
        {s.source && <span className="truncate text-[9px] uppercase text-[#5d7d8a]">{s.source}</span>}
      </> : <>
        <span className="text-[9px] uppercase tracking-wider text-[#36dcff]">{live.sources} sources · {Math.max(0, nodes.length - 2)} records</span>
        <p className="leading-snug text-white">{clip(live.headline || live.subject, 160)}</p>
        <p className="leading-snug text-[#5d7d8a]">Click a point, or ask a question. Records your words touch light up.</p>
      </>}
    </aside>
  </div>;
}

function LabPanel({ lab, sel, onSel, onOutcome }: { lab: LabLive; sel: string | null; onSel: (k: string) => void; onOutcome?: (k: string, r: "confirmed" | "refuted") => void }) {
  const cur = lab.h.find(h => h.key === sel);
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[11px]">
    <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
      {lab.h.map(h => { const col = h.out === "yes" ? C.green : h.out === "no" ? C.red : C.amber;
        return <li key={h.key}><button type="button" onClick={() => onSel(h.key)} aria-pressed={sel === h.key}
          className={cn("w-full border px-2 py-1 text-left", sel === h.key ? "border-[#36dcff] bg-[#36dcff]/10" : "border-transparent hover:border-[rgba(54,220,255,.2)]")}>
          <span className="flex items-center gap-2"><span className="w-9 shrink-0 text-[9px] text-[#5d7d8a]">{h.code}</span><span className="w-0 min-w-0 flex-1 truncate text-white">{h.short}</span>
            <b className="shrink-0" style={{ color: col }}>{h.p}%</b></span>
          <span className="mt-1 block pl-11"><Bar v={h.p} col={col} /></span>
        </button></li>; })}
    </ul>
    {cur && <div className="mt-1 border-t border-[rgba(54,220,255,.1)] pt-1.5">
      <p className="line-clamp-2 leading-snug text-[#d6f0ee]">{cur.claim}</p>
      {cur.test && <p className="line-clamp-1 text-[10px] text-[#9cc4d4]">Test: {cur.test}</p>}
      {onOutcome && <div className="mt-1 flex gap-1"><button type="button" onClick={() => onOutcome(cur.key, "confirmed")} className="min-h-7 flex-1 border border-[#4be3a0]/50 text-[10px] uppercase text-[#4be3a0]">It held</button>
        <button type="button" onClick={() => onOutcome(cur.key, "refuted")} className="min-h-7 flex-1 border border-[#ff6b5e]/50 text-[10px] uppercase text-[#ff6b5e]">It did not</button></div>}
    </div>}
  </div>;
}

function PrintPanel({ print, sel, onSel }: { print: PrintLive; sel: number | null; onSel: (i: number) => void }) {
  const d = sel !== null ? print.dims[sel] : undefined;
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[10px]">
    <div className="flex min-h-0 flex-1 flex-col justify-around overflow-hidden">
    {print.dims.map((x, i) => <button key={x.l} type="button" onClick={() => onSel(i)} aria-pressed={sel === i} className={cn("grid grid-cols-[4.6rem_1fr_4.6rem] items-center gap-2 text-left uppercase", sel === i ? "text-white" : "text-[#5d7d8a] hover:text-[#9cc4d4]", !x.known && "opacity-40")}>
      <span className="truncate">{x.l}</span>
      <span className="relative h-2.5"><span className="absolute inset-x-0 top-1/2 h-px bg-[#1d3440]" /><span className="absolute left-1/2 top-0 h-full w-px bg-[#1d3440]" />
        {x.known && <span className="absolute top-0 size-2.5 -translate-x-1/2 rounded-full transition-[left] duration-700" style={{ left: x.v + "%", background: sel === i ? C.cyan : C.amber, boxShadow: sel === i ? "0 0 8px #36dcff" : "none" }} />}</span>
      <span className="truncate text-right">{x.r}</span></button>)}
    </div>
    <div className="shrink-0 border-t border-[rgba(54,220,255,.1)] pt-1.5 text-[11px] normal-case">
      {d ? <><b className="line-clamp-1 text-white">{d.title}</b><p className="line-clamp-1 text-[#9cc4d4]">{d.say || d.ht}</p></>
        : <p className="text-[#5d7d8a]">{print.calib.total ? print.calib.conf + " of " + print.calib.total + " logged predictions held." : "Click a trait to see what to say and what to avoid."}</p>}
    </div>
  </div>;
}

function VoicePanel({ hist, rules, onTry }: { hist: VoiceRead[]; rules: number; onTry: (t: string) => void }) {
  const [t, setT] = useState("");
  const cur = hist[hist.length - 1];
  const d = cur?.d ?? 0, ang = (d / 20) * 80;
  const col = d > 0 ? C.green : d < 0 ? C.red : C.dim;
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[11px]">
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 100 58" className="h-20 w-32 shrink-0" role="img" aria-label={"Interest change " + d}>
        <path d="M10 52 A40 40 0 0 1 90 52" fill="none" stroke="#0c1a20" strokeWidth="7" />
        <path d="M10 52 A40 40 0 0 1 50 12" fill="none" stroke="rgba(255,107,94,.35)" strokeWidth="2" /><path d="M50 12 A40 40 0 0 1 90 52" fill="none" stroke="rgba(75,227,160,.35)" strokeWidth="2" />
        <line x1="50" y1="52" x2="50" y2="18" stroke={col} strokeWidth="2.2" strokeLinecap="round" style={{ transform: `rotate(${ang}deg)`, transformOrigin: "50px 52px", transition: "transform .7s cubic-bezier(.2,1.4,.4,1)" }} />
        <circle cx="50" cy="52" r="3" fill={col} />
        <text x="50" y="44" textAnchor="middle" fontSize="11" fill={col} fontWeight="700">{cur ? (d > 0 ? "+" : "") + d : "—"}</text>
      </svg>
      <div className="min-w-0 flex-1">
        {cur ? <><q className="line-clamp-2 text-white">{cur.text}</q><p className="mt-1 line-clamp-3 leading-snug" style={{ color: col }}>{cur.think}</p></>
          : <p className="text-[#5d7d8a]">{rules ? rules + " cited rules ready. Type a line here or quote one in the chat." : "No cited rules yet. Lines score from general patterns only."}</p>}
      </div>
    </div>
    {cur && <p className="mt-1 line-clamp-1 text-[10px] text-[#5d7d8a]">{cur.cite}</p>}
    <div className="mt-auto flex items-end gap-1">
      {hist.length > 1 && <svg viewBox={`0 0 ${hist.length * 10} 24`} className="mr-1 h-6 w-20 shrink-0" aria-hidden><polyline fill="none" stroke={C.cyan} strokeWidth="1.2" points={hist.map((h, i) => `${i * 10 + 5},${12 - h.d * .5}`).join(" ")} /></svg>}
      <form className="flex flex-1 gap-1" onSubmit={e => { e.preventDefault(); if (t.trim()) { onTry(t.trim()); setT(""); } }}>
        <input value={t} onChange={e => setT(e.target.value)} aria-label="Line to test" placeholder="Test a line…" className="min-h-8 w-0 min-w-0 flex-1 border border-[rgba(54,220,255,.2)] bg-black px-2 text-[11px] text-white outline-none focus:border-[#36dcff]" />
        <button type="submit" className="min-h-8 border border-[#36dcff]/50 px-2 text-[10px] uppercase text-[#36dcff]">Run</button></form>
    </div>
  </div>;
}

function ArcPanel({ arc, year, onYear }: { arc: ArcLive; year: number | null; onYear: (y: number) => void }) {
  const W = 300, H = 120, x = (y: number) => 12 + ((y - arc.y0) / Math.max(1, arc.y1 - arc.y0)) * (W - 24);
  const lanes = ["mem", "dec", "think", "lead"], laneY = (c: string) => 26 + Math.max(0, lanes.indexOf(c)) * 18;
  const pick = year !== null ? arc.rec.filter(r => Math.floor(r.y) === year) : [];
  const near = pick[0] ?? (year !== null ? [...arc.rec].sort((a, b) => Math.abs(a.y - year) - Math.abs(b.y - year))[0] : arc.rec[arc.rec.length - 1]);
  const ticks = [...new Set(Array.from({ length: 6 }, (_, i) => Math.round(arc.y0 + (i * (arc.y1 - arc.y0)) / 5)))];
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[11px]">
    <div className="flex gap-3 text-[9px] uppercase text-[#5d7d8a]">{[["Career", "mem"], ["Decisions", "dec"], ["Work", "think"], ["Appearances", "lead"]].map(([n, c]) => <span key={c}><span style={{ color: ARC_COL[c] }}>●</span> {n}</span>)}</div>
    <svg viewBox={`0 0 ${W} ${H}`} className="min-h-[70px] w-full flex-1" preserveAspectRatio="none" role="img" aria-label={"Life arc " + arc.y0 + " to " + arc.y1}>
      {arc.eras.map((e, i) => <g key={i}><rect x={x(e.a)} y="8" width={Math.max(1, x(e.b) - x(e.a))} height={H - 26} fill={e.col} opacity=".07" /><text x={x(e.a) + 2} y="15" fontSize="6" fill={e.col}>{clip(e.name.toUpperCase(), 18)}</text></g>)}
      {lanes.map(c => <line key={c} x1="12" x2={W - 12} y1={laneY(c)} y2={laneY(c)} stroke="#0f222a" strokeWidth=".6" />)}
      {arc.rec.map((r, i) => <circle key={i} cx={x(r.y)} cy={laneY(r.c)} r={near === r ? 3.6 : 2.2} fill={ARC_COL[r.c] ?? C.cyan} opacity={year === null || Math.floor(r.y) === year ? 1 : .35} className="cursor-pointer" onClick={() => onYear(Math.floor(r.y))}><title>{r.t}</title></circle>)}
      {year !== null && <line x1={x(year + .5)} x2={x(year + .5)} y1="8" y2={H - 18} stroke={C.cyan} strokeWidth=".8" />}
      {ticks.map(t => <text key={t} x={x(t)} y={H - 6} fontSize="6.5" fill="#5d7d8a" textAnchor="middle">{t}</text>)}
    </svg>
    {near && <p className="line-clamp-2 leading-snug"><span className="text-[#36dcff]">{Math.floor(near.y)} · {near.code}</span> <span className="text-white">{near.t}</span></p>}
  </div>;
}

function TidePanel({ tide, theme, map, year, onTheme, onMap }: { tide: TideLive; theme: number | null; map: boolean; year: number | null; onTheme: (i: number) => void; onMap: () => void }) {
  const W = 300, H = 110;
  const th = theme !== null ? tide.th[theme] : undefined;
  const inTheme = (c: number) => !th || (th.w[TONE_ID[c]] ?? 0) !== 0;
  const xYear = (y: number) => 12 + ((y - tide.y0) / Math.max(1, tide.y1 - tide.y0)) * (W - 24);
  const X = (q: TideLive["q"][number]) => map ? 12 + ((q.v + 100) / 200) * (W - 24) : xYear(q.y);
  const Y = (q: TideLive["q"][number]) => map ? H - 12 - (q.a / 100) * (H - 22) : H / 2 - (q.v / 100) * (H / 2 - 10);
  const pts = [...tide.q].sort((a, b) => a.y - b.y);
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[11px]">
    <div className="flex flex-wrap items-center gap-x-2 text-[9px] uppercase text-[#5d7d8a]">
      {TONE.map(([n, c]) => <span key={n}><span style={{ color: c }}>●</span> {n}</span>)}
      <button type="button" onClick={onMap} className="ml-auto border border-[rgba(54,220,255,.2)] px-1.5 py-0.5 text-[#9cc4d4]">{map ? "Over time" : "Mood map"}</button></div>
    <svg viewBox={`0 0 ${W} ${H}`} className="min-h-[70px] w-full flex-1" preserveAspectRatio="none" role="img" aria-label={map ? "Mood map of dated quotes" : "Tone of dated quotes over time"}>
      {map ? <><line x1={W / 2} x2={W / 2} y1="6" y2={H - 10} stroke="#0f222a" /><text x="14" y={H - 2} fontSize="6" fill="#5d7d8a">NEGATIVE</text><text x={W - 14} y={H - 2} fontSize="6" fill="#5d7d8a" textAnchor="end">POSITIVE</text><text x={W / 2 + 3} y="10" fontSize="6" fill="#5d7d8a">HIGH ENERGY</text></>
        : <><line x1="12" x2={W - 12} y1={H / 2} y2={H / 2} stroke="#0f222a" /><polyline fill="none" stroke="rgba(54,220,255,.35)" strokeWidth=".8" points={pts.map(q => `${X(q)},${Y(q)}`).join(" ")} />
          {year !== null && year >= tide.y0 && year <= tide.y1 && <line x1={xYear(year + .5)} x2={xYear(year + .5)} y1="4" y2={H - 4} stroke={C.cyan} strokeWidth=".8" />}
          <text x="12" y={H - 2} fontSize="6.5" fill="#5d7d8a">{tide.y0}</text><text x={W - 12} y={H - 2} fontSize="6.5" fill="#5d7d8a" textAnchor="end">{tide.y1}</text></>}
      {pts.map((q, i) => <circle key={i} cx={X(q)} cy={Y(q)} r={2 + q.i * 2} fill={TONE[q.c]?.[1] ?? C.cyan} opacity={inTheme(q.c) ? .9 : .15} className="transition-opacity duration-500"><title>{q.t}</title></circle>)}
    </svg>
    <div className="grid grid-cols-2 gap-1">
      {tide.th.map((t, i) => <button key={i} type="button" onClick={() => onTheme(i)} aria-pressed={theme === i}
        className={cn("truncate border px-1.5 py-1 text-left text-[10px]", theme === i ? "border-[#36dcff] text-white" : "border-[rgba(54,220,255,.12)] text-[#9cc4d4]")}>
        <span style={{ color: /LAND/.test(t.p) ? C.green : /FAIL/.test(t.p) ? C.red : C.dim }}>●</span> {t.label}</button>)}
    </div>
    {th && <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#9cc4d4]">{th.verdict}</p>}
    {tide.basis === "keywords" && !th && <p className="mt-1 text-[9px] uppercase text-[#5d7d8a]">Estimated from tone words. Rebuild analysis adds cited appraisals.</p>}
  </div>;
}

function RehearsePanel({ r }: { r: GevRehearsal }) {
  const [pick, setPick] = useState<Record<string, number>>({});
  const total = r.seg.reduce((a, s) => a + (s.opts[pick[s.k] ?? 0]?.d[0] ?? 0), 0);
  return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[11px]">
    <div className="flex items-baseline justify-between"><span className="truncate text-[9px] uppercase text-[#5d7d8a]">{r.hypotheses} cited hypotheses · {r.basis}</span>
      <b style={{ color: total >= 0 ? C.green : C.red }}>{total >= 0 ? "+" : ""}{total}</b></div>
    <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
      {r.seg.map(s => { const i = pick[s.k] ?? 0, o = s.opts[i]; if (!o) return null;
        const col = o.r === "g" ? C.green : o.r === "a" ? C.amber : C.red;
        return <li key={s.k} className="grid grid-cols-[3.6rem_1fr] items-start gap-2">
          <span className="pt-0.5 text-[9px] uppercase tracking-wider text-[#5d7d8a]">{s.k}</span>
          <button type="button" onClick={() => setPick(p => ({ ...p, [s.k]: (i + 1) % s.opts.length }))} className="border-l-2 pl-2 text-left" style={{ borderColor: col }} title="Tap for the next option">
            <span className="line-clamp-1 text-white">{o.short}</span><span className="line-clamp-1 text-[10px] text-[#9cc4d4]">{o.says}</span></button></li>; })}
    </ol>
    <p className="text-[9px] uppercase text-[#5d7d8a]">Tap a step to switch option · green = cited</p>
  </div>;
}

function MirrorPanel({ m, read, onRead }: { m: MirrorLive; read: (MirrorRead & { text: string }) | null; onRead: (t: string) => void }) {
  const [t, setT] = useState("");
  const col = !read ? C.dim : read.match >= 75 ? C.green : read.match >= 55 ? C.amber : C.red;
    return <div className="flex h-full flex-col px-3 pb-2 pt-1 text-[10px]">
    <div className="flex items-center gap-3">
      <div className="text-3xl font-semibold leading-none" style={{ color: col }}>{read ? read.match + "%" : "—"}</div>
      <div className="text-[9px] uppercase leading-tight text-[#9cc4d4]">{read ? read.clashes + " clashes" : "paste a draft"}<br />you vs them</div>
      <div className="ml-auto flex gap-2 text-[9px] uppercase text-[#5d7d8a]"><span><span style={{ color: C.amber }}>●</span> them</span><span><span style={{ color: C.cyan }}>○</span> you</span></div>
    </div>
    <div className="mt-1 flex min-h-0 flex-1 flex-col justify-around overflow-hidden">
      {m.dims.map((d, i) => <div key={d.l} className={cn("grid grid-cols-[4.2rem_1fr] items-center gap-2 uppercase", !d.known && "opacity-35")}>
        <span className="truncate text-[#5d7d8a]">{d.l}</span>
        <span className="relative h-2"><span className="absolute inset-x-0 top-1/2 h-px bg-[#1d3440]" />
          {d.known && <span className="absolute top-0 size-2 -translate-x-1/2 rounded-full" style={{ left: d.v + "%", background: C.amber }} />}
          {read && <span className="absolute top-0 size-2 -translate-x-1/2 rounded-full border transition-[left] duration-700" style={{ left: read.you[i] + "%", borderColor: C.cyan }} />}</span></div>)}
    </div>
    <form className="mt-1 flex gap-1" onSubmit={e => { e.preventDefault(); if (t.trim().length > 20) { onRead(t.trim()); setT(""); } }}>
      <input value={t} onChange={e => setT(e.target.value)} aria-label="Draft to compare" placeholder="Paste a draft…" className="min-h-8 w-0 min-w-0 flex-1 border border-[rgba(54,220,255,.2)] bg-black px-2 text-[11px] text-white outline-none focus:border-[#36dcff]" />
      <button type="submit" className="min-h-8 border border-[#36dcff]/50 px-2 uppercase text-[#36dcff]">Read</button></form>
  </div>;
}
