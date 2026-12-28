import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Send, Square, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readGateToken } from "@/lib/gate-client";
import { getState, setState, uid } from "@/lib/mindprint/store";
import { appendPersonMemory, latestRecallQuestion, profileChatRecall } from "@/lib/mindprint/memory-recall";
import { chatWorkingWindow } from "@/lib/mindprint/chat-storage";
import { buildPersonaBrief } from "@/lib/mindprint/persona-chat";
import { factsOnlyMindprint, isAttributedSpeech } from "@/lib/mindprint/facts-only";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { lineTerms, triedForPrompt, withInteraction, withInteractionResult } from "@/lib/mindprint/interaction-log";
import { styleBrief, styleProfile } from "@/lib/mindprint/style-profile";
import { resolveFocus, type OmniFocus, type OmniLinks } from "@/lib/mindprint/omni-links";
import { routeAnswer, routeOmni, type OmniAction, type OmniMode, type OmniScreen } from "@/lib/mindprint/omni-intents";
import { mirrorRead, voiceRead, type MirrorRead, type VoiceRead } from "@/lib/mindprint/omni-engines";
import { updateProfile } from "@/components/mp/interaction-ledger";
import type { Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import type { BankQuote, Coverage, ScreenCoverage } from "@/lib/mindprint/omni-coverage";
import type { ProofGraph } from "@/lib/mindprint/provenance";
import { inferredArc, inferredDims, tileFacts, type TileLive } from "@/lib/mindprint/omni-tiles";
import { inferMindprint, unitFromBank, type MindprintInference } from "@/lib/mindprint/omni-infer";
import { ArcTile, BrainTile, GapBody, InferDatesTile, InferLabTile, InferPrintTile, InferRehearseTile, LabTile, LockTile, MirrorTile, PrintTile, RehearseTile, TideTile, Tile, TileEmpty, VoiceTile } from "@/components/mp/omni/tiles";

export type OmniLive = TileLive;
type Props = {
  mp: Mindprint; live: OmniLive;
  register: (el: HTMLIFrameElement | null, screen: OmniScreen) => void;
  onOutcome: (key: string, result: "confirmed" | "refuted") => void;
  onRebuild: () => void; rebuilding: boolean;
  onOpen: (view: "trail" | "research") => void;
  /** Screens with too little evidence, from omniCoverage: their panel shows what is missing. */
  missing?: Partial<Record<OmniScreen, ScreenCoverage>>;
  onWorkbench?: (s: OmniScreen) => void;
  /** Real counts, verified claims and verbatim quotes for the tile readouts. */
  coverage: Coverage; proof: ProofGraph | null; bank: BankQuote[];
  /** Deterministic inferences from the quote bank (omni-infer). Shown labelled, never saved. */
  inference?: MindprintInference;
};
type Turn = { id: string; sent: boolean; after: number; actions: OmniAction[] };

const CHIPS: Record<OmniMode, string[]> = {
  ask: ["How do they make decisions?", "What tone do they react to?", "Test: \"We cut install time 18% in one quarter.\"", "Prep me for a pitch meeting", "It landed"],
  talk: ["Can I show you one result from a job like yours?", "We want to roll this out across every site at once.", "What would you need to see before you say yes?"],
};
const textOf = (m: UIMessage) => m.parts.map(p => (p.type === "text" ? p.text : "")).join("").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** One View: nine instruments of one system, each built for this layout and driven live by the conversation. */
export function OmniDashboard({ mp, live, register, onOutcome, onRebuild, rebuilding, onOpen, missing = {}, onWorkbench, coverage, proof, bank, inference }: Props) {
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
  const [rehearseStep, setRehearseStep] = useState<string | undefined>();
  const [thread, setThread] = useState<(OmniLinks & { from: OmniScreen }) | null>(null);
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
  const I = useMemo(() => inference ?? inferMindprint(bank.map(unitFromBank)), [inference, bank]);
  const infDims = useMemo(() => inferredDims(I.traits), [I]);
  const infArc = useMemo(() => inferredArc(I), [I]);
  const infDimsRef = useRef(infDims); infDimsRef.current = infDims;

  const say = (screen: OmniScreen, text: string, tone?: "good" | "bad") => {
    setStatus(s => ({ ...s, [screen]: { text, tone } }));
    setLit(l => ({ ...l, [screen]: Date.now() }));
  };
  /** One selection moves every related instrument, and the thread strip shows the chain. */
  const link = (f: OmniFocus, from: OmniScreen) => {
    const L = liveRef.current;
    const r = resolveFocus(f, { brain: L, lab: L.lab, print: L.print, arc: L.arc, tide: L.tide, voice: L.voice, rehearsal: L.rehearsal });
    if (r.labKey) setLabKey(r.labKey);
    if (r.printDim !== undefined) setPrintDim(r.printDim);
    setBrainHits(r.brainHits);
    if (r.year !== undefined) setArcYear(r.year);
    if (r.tideTheme !== undefined) { setTideTheme(r.tideTheme); setTideMap(false); }
    setRehearseStep(r.rehearseStep);
    setThread({ ...r, from });
    r.chain.forEach(x => { if (x.screen !== from) say(x.screen, "Linked from " + from + " · " + x.label); });
    return r;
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
        if (r.keys[0]) link({ kind: "hypothesis", key: r.keys[0] }, "voice");
        return say("voice", (r.d > 0 ? "+" : "") + r.d + " interest · " + clip(r.think, 90), r.d > 0 ? "good" : r.d < 0 ? "bad" : undefined);
      }
      case "mirror-read": {
        const dims = L.mirror?.dims ?? (infDimsRef.current.some(d => d.known) ? infDimsRef.current : null);
        if (!dims) return say("mirror", "No trait data to compare yet");
        const r = mirrorRead(String(c.text), dims); setMirror({ ...r, text: String(c.text) }); log("mirror", String(c.text));
        if (L.print && (r.gaps[r.order[0]] ?? 0) >= 18) link({ kind: "trait", i: r.order[0] }, "mirror");
        return say("mirror", (L.mirror ? "" : "Against inferred traits · ") + "Match " + r.match + "% · " + r.clashes + " clashes · fix first: " + dims[r.order[0]].title, r.match >= 75 ? "good" : r.match < 55 ? "bad" : undefined);
      }
      case "lab-select": { const h = L.lab?.h.find(x => x.key === c.key); link({ kind: "hypothesis", key: String(c.key) }, "lab"); return say("lab", h ? h.code + " · " + h.p + "% · " + clip(h.short, 70) : a.label); }
      case "print-dim": { const d = L.print?.dims[Number(c.i)]; if (d) link({ kind: "trait", i: Number(c.i) }, "print"); else setPrintDim(Number(c.i)); return say("print", d ? d.l + " / " + d.r + " · " + d.title : a.label); }
      case "arc-year": { link({ kind: "year", year: Number(c.year) }, "arc"); const n = L.arc?.rec.filter(r => Math.floor(r.y) === Number(c.year)).length ?? 0; return say("arc", c.year + " · " + n + " dated record" + (n === 1 ? "" : "s")); }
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
    prepareSendMessagesRequest: ({ body, messages }) => {
      const state = getState();
      const latest = state.mindprints.find(p => p.id === profileRef.current.id) ?? profileRef.current;
      return { body: { ...body, ...profileChatRecall(latest, state.memories ?? [], latestRecallQuestion(messages)), messages: chatWorkingWindow(messages) } };
    },
    body: () => {
      const latest = getState().mindprints.find(p => p.id === profileRef.current.id) ?? profileRef.current;
      const verified = factsOnlyMindprint(withRecoveredEvidence(latest));
      const docs = new Map(verified.sources.map(s => [s.id, s]));
      const evidence = verified.evidence.slice(0, 100).map(e => ({ id: e.id.slice(0, 80), rawExcerpt: e.rawExcerpt.slice(0, 700), sourceName: e.sourceName.slice(0, 150), sourceUrl: e.sourceUrl?.slice(0, 500), confidence: e.confidence, attributed: !!docs.get(e.sourceId) && isAttributedSpeech(docs.get(e.sourceId)!, verified) && !e.signals.includes("fact.professional") }));
      const talk = modeRef.current === "talk";
      return {
        profileContext: talk ? buildPersonaBrief(latest, "") : undefined, style: styleBrief(styleProfile(latest)) || undefined, tried: triedForPrompt(latest),
        memories: (getState().memories ?? []).filter(x => x.mindprintId === latest.id).slice(-40).map(({ at, ask, learned }) => ({ at, ask, learned })),
        mindprintId: latest.id, subject: latest.subject.name, mindset: talk ? "subject" : "joseph", autoCouncil: false, councilRoles: [], councilPersonIds: [], evidence,
      };
    },
  })).current;
  const { messages, sendMessage, status: chatStatus, stop } = useChat({
    id: "omni-" + mp.id, transport,
    onFinish: ({ message, messages: all }) => { if (message.role === "assistant") { const t = textOf(message), L = liveRef.current; run(routeAnswer(t, { lab: L.lab, tide: L.tide, arc: L.arc, print: L.print }), t);
      const profile = profileRef.current;
      const ask = latestRecallQuestion(all);
      if (!profile.demo && ask && t) setState(st => ({ ...st, memories: appendPersonMemory(st.memories ?? [], { id: uid("mem"), mindprintId: profile.id, at: new Date().toISOString(), ask: ask.slice(0, 300), learned: t.replace(/\s+/g, " ").slice(0, 500) }) }));
    } },
    onError: err => toast.error(err.message || "The assistant could not answer."),
  });
  const busy = chatStatus === "submitted" || chatStatus === "streaming";
  const userMsgs = useMemo(() => messages.filter(m => m.role === "user"), [messages]);

  const send = (raw: string, m: OmniMode = mode) => {
    const text = raw.trim().slice(0, 2500);
    if (!text || busy) return;
    const route = routeOmni(text, m, ctx);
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
  const facts = useMemo(() => tileFacts({ mp, live, coverage, proof, bank, labKey, inference: I }), [mp, live, coverage, proof, bank, labKey, I]);
  /** `inf` is the inferred body used when the confirmed payload is missing: it replaces the gap, labelled with its probability. */
  const tile = (s: OmniScreen, n: string, title: string, sub: string, body: ReactNode, inf?: { body: ReactNode; p: number; inline?: boolean } | null) => {
    const g: ScreenCoverage | undefined = missing[s];
    return <Tile key={s} area={s} n={n} title={title} sub={sub} facts={facts[s]} hot={hot(s)} litAt={lit[s]} status={status[s]} onExpand={() => setFocus(s)} inferredP={inf?.p} citesInline={inf?.inline}
      gap={g && !inf ? <GapBody title={title} g={g} onWorkbench={onWorkbench ? () => onWorkbench(s) : undefined} /> : undefined}>{inf ? inf.body : body}</Tile>;
  };
  const avg = (xs: { p: number }[]) => Math.round(xs.reduce((a, x) => a + x.p, 0) / Math.max(1, xs.length));
  const infTraits = Object.values(I.traits).filter(Boolean) as { p: number }[];
  const infLab = !L0(live.lab) && I.hypotheses.length ? { p: avg(I.hypotheses), inline: true, body: <InferLabTile hyps={I.hypotheses} /> } : null;
  const infRehearse = !L0(live.rehearsal) && I.hypotheses.length >= 2 ? { p: avg(I.hypotheses), inline: true, body: <InferRehearseTile hyps={I.hypotheses} /> } : null;
  const infPrint = !L0(live.print) && infTraits.length >= 2 ? { p: avg(infTraits), body: <InferPrintTile dims={infDims} /> } : null;
  const infMirror = !L0(live.mirror) && infTraits.length >= 2 ? { p: avg(infTraits), body: <MirrorTile m={{ dims: infDims }} read={mirror} onRead={t => send("draft: " + t)} /> } : null;
  const infArcT = !L0(live.arc) && infArc && I.span ? { p: I.span.p, body: <ArcTile arc={infArc} year={arcYear} onYear={setArcYear} /> } : null;
  const infTide = !L0(live.tide) && I.dates.length >= 2 ? { p: avg(I.dates), inline: true, body: <InferDatesTile dates={I.dates} /> } : null;
  const empty = (text: string, action?: [string, () => void]) => <TileEmpty text={text} action={action} busy={rebuilding && action?.[1] === onRebuild} />;
  const rebuildAct: [string, () => void] = ["Rebuild analysis", onRebuild];
  const L = live;
  function L0<T>(x: T | null | undefined): x is T { return x !== null && x !== undefined; }

  const chips = (t: Turn) => t.actions.length > 0 && <div className="mt-1 flex flex-wrap justify-end gap-1">
    {t.actions.map(a => <span key={a.screen + a.label} className="ov-mono border border-[var(--ov-cyan)]/40 px-1.5 py-0.5 text-[10px] text-[var(--ov-cyan)]">{a.label}</span>)}</div>;
  const notes = (n: number) => turns.filter(t => !t.sent && t.after === n).map(t => <div key={t.id} className="mb-2">{chips(t)}</div>);

  return <div className="flex min-h-0 flex-1 flex-col bg-[var(--ov-bg)] text-[var(--ov-text)]">
    {thread && <div className="ov-mono flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--ov-line-strong)] bg-[var(--ov-panel)] px-3 py-1.5 text-[10.5px]" aria-live="polite">
      <span className="shrink-0 uppercase tracking-wider text-[var(--ov-dim)]">Thread from {thread.from}</span>
      {thread.chain.length ? thread.chain.map(x => <button key={x.screen} type="button" onClick={() => setFocus(x.screen as OmniScreen)} title={"Open " + x.screen + " full screen"}
        className="shrink-0 border border-[var(--ov-cyan)]/40 px-1.5 py-0.5 text-[var(--ov-cyan)] hover:bg-[var(--ov-cyan)]/10"><span className="uppercase text-white">{x.screen}</span> {x.label}</button>)
        : <span className="text-[var(--ov-dim)]">No other screen holds a related record yet.</span>}
      {thread.ask && <button type="button" disabled={busy} onClick={() => { setMode("ask"); modeRef.current = "ask"; send(thread.ask, "ask"); }}
        className="ml-auto shrink-0 bg-[var(--ov-cyan)] px-2 py-0.5 uppercase tracking-wider text-black disabled:opacity-40">Ask about this</button>}
      <button type="button" onClick={() => { setThread(null); setBrainHits([]); setRehearseStep(undefined); }} aria-label="Clear thread" className={cn("shrink-0 px-1 text-[var(--ov-dim)] hover:text-white", !thread.ask && "ml-auto")}><X size={12} /></button>
    </div>}
    <div className="omni-grid min-h-0 flex-1 overflow-y-auto">
      {tile("lock", "01", "Lock", "Identity and evidence", <LockTile lock={L.lock} />)}
      {tile("brain", "02", "Brain", "How they think", <BrainTile live={L} hits={brainHits} onPick={id => link({ kind: "node", id }, "brain")} />)}
      {tile("lab", "03", "Lab", "Cited hypotheses", L.lab ? <LabTile lab={L.lab} sel={labKey} onSel={k => link({ kind: "hypothesis", key: k }, "lab")} onOutcome={mp.demo ? undefined : onOutcome} /> : empty("No cited hypotheses yet. Rebuild analysis reads the saved sources again.", rebuildAct), infLab)}
      {tile("print", "04", "Print", "Behaviour print", L.print ? <PrintTile print={L.print} sel={printDim} onSel={i => link({ kind: "trait", i }, "print")} /> : empty("Not enough cited language for a behaviour print yet.", rebuildAct), infPrint)}
      {tile("voice", "05", "Voice", "How a line lands", <VoiceTile hist={voiceHist} rules={L.voice?.rules.length ?? 0} onTry={t => send(mode === "talk" ? t : "test: " + t)} />)}
      {tile("arc", "06", "Arc", "Life arc", L.arc ? <ArcTile arc={L.arc} year={arcYear} onYear={y => link({ kind: "year", year: y }, "arc")} /> : empty("Fewer than three dated records. Add dates in the Life Trail or run Auto Research.", ["Open Life Trail", () => onOpen("trail")]), infArcT)}
      {tile("tide", "07", "Tide", "Tone over time", L.tide ? <TideTile tide={L.tide} theme={tideTheme} map={tideMap} year={arcYear} onTheme={i => { setTideTheme(i); setTideMap(false); }} onMap={() => setTideMap(m => !m)} /> : empty("Fewer than three quotes that carry a tone. Rebuild analysis or Auto Research can add quotes.", ["Auto Research", () => onOpen("research")]), infTide)}
      {tile("rehearse", "08", "Rehearse", "Talk track", L.rehearsal ? <RehearseTile r={L.rehearsal} step={rehearseStep} onTry={t => run([{ screen: "voice", label: "Voice: testing the talk-track line", cmd: { kind: "voice-test", text: t } }], t)} /> : empty("A talk track needs at least two cited hypotheses.", rebuildAct), infRehearse)}
      {tile("mirror", "09", "Mirror", "Your draft vs them", L.mirror ? <MirrorTile m={L.mirror} read={mirror} onRead={t => send("draft: " + t)} /> : empty("No trait data to compare a draft against yet.", rebuildAct), infMirror)}
    </div>

    {focus && <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-2 sm:p-4" role="dialog" aria-label={focus + " full screen"}>
      <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--ov-cyan)] ov-mono">
        <span>{focus} · full instrument</span>
        <button type="button" onClick={() => setFocus(null)} className="inline-flex min-h-9 items-center gap-1 border border-[var(--ov-line-strong)] px-3 text-white hover:border-[var(--ov-cyan)]"><X size={14} /> Back to One View</button></div>
      <iframe ref={el => register(el, focus)} title={"Omni View " + focus + " for " + mp.subject.name} src={"/gev/" + focus + ".html?live=1"} allow="clipboard-write" className="min-h-0 w-full flex-1 border border-[var(--ov-line-strong)]" />
    </div>}

    <div className="border-t border-[var(--ov-line-strong)] bg-[var(--ov-panel)]" style={{ fontFamily: "Inter, ui-sans-serif, system-ui" }}>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2 text-xs">
        <div role="radiogroup" aria-label="Conversation mode" className="ov-mono flex overflow-hidden border border-[var(--ov-line-strong)]">
          {(["ask", "talk"] as OmniMode[]).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={busy} onClick={() => setMode(m)}
            className={cn("min-h-8 px-3 text-[10px] uppercase tracking-wider", mode === m ? "bg-[var(--ov-cyan)] text-black" : "text-[var(--ov-dim)] hover:text-white")}>
            {m === "ask" ? "Ask about them" : "Talk to " + (mp.subject.name.split(" ")[0] || "them")}</button>)}
        </div>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {CHIPS[mode].map(c => <button key={c} type="button" disabled={busy} onClick={() => send(c)} className="shrink-0 border border-[var(--ov-line-strong)] px-2.5 py-1 text-[12px] text-[var(--ov-dim)] hover:border-[var(--ov-cyan)] hover:text-white disabled:opacity-50">{c}</button>)}
        </div>
        <button type="button" className="ov-mono min-h-8 shrink-0 px-2 text-[10px] uppercase tracking-wider text-[var(--ov-dim)] hover:text-white" onClick={() => setOpen(o => !o)}>{open ? "Hide chat" : "Show chat"}</button>
      </div>
      {open && (messages.length > 0 || turns.length > 0) && <div className="max-h-24 overflow-y-auto px-3 pt-1.5 text-sm" aria-live="polite">
        {messages.map(m => {
          const ui = userMsgs.indexOf(m), meta = m.metadata as { turn?: string } | undefined, turn = meta?.turn ? turns.find(t => t.id === meta.turn) : undefined;
          return <div key={m.id}>{ui >= 0 && notes(ui)}<div className={cn("mb-2", m.role === "user" ? "text-right" : "")}>
            <div className={cn("inline-block max-w-[90%] whitespace-pre-wrap border-l px-2.5 py-1.5 text-left", m.role === "user" ? "border-[var(--ov-cyan)] bg-[var(--ov-cyan)]/10 text-white" : "border-[var(--ov-line-strong)] bg-white/[.03] text-[var(--ov-text)]")}>{textOf(m) || "…"}</div>
            {turn && chips(turn)}</div></div>;
        })}
        {notes(userMsgs.length)}
      </div>}
      <form className="flex items-end gap-2 px-3 pb-2 pt-1.5" onSubmit={e => { e.preventDefault(); send(draft); }}>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={2500} aria-label="Message"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
          placeholder={mode === "ask" ? "Ask about " + mp.subject.name + ". Quote a line to test it, or start with “draft:” to read an email…" : "Say something to " + mp.subject.name + ". Each line is scored live; replies are an AI simulation from cited evidence."}
          className="max-h-28 min-h-10 flex-1 resize-none border border-[var(--ov-line-strong)] bg-[var(--ov-bg)] px-3 py-2.5 text-base text-white outline-none focus:border-[var(--ov-cyan)] sm:text-sm" />
        {busy ? <button type="button" onClick={() => void stop()} aria-label="Stop" className="grid size-11 place-items-center border border-[var(--ov-line-strong)] text-white"><Square size={16} /></button>
          : <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-11 place-items-center bg-[var(--ov-cyan)] text-black disabled:opacity-40"><Send size={16} /></button>}
      </form>
    </div>
  </div>;
}
