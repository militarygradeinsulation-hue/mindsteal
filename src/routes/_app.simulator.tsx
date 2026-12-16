import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Send, RotateCcw, Flag, MessageSquare, Target, Play, Shield } from "lucide-react";
import { PageHeader, Panel, btnGhost, btnPrimary, inputCls, useMindprint } from "@/components/mp/kit";
import { scorecard, simulateReply, type SimControls, type SimTurn } from "@/lib/mindprint/generators";
import { useStore, audit } from "@/lib/mindprint/store";
import { GOALS, type Goal } from "@/lib/mindprint/types";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useWorkspaceHandoff } from "@/components/mp/workspace-network";
import { InteractionLedger, logInteraction } from "@/components/mp/interaction-ledger";
import { triedForPrompt } from "@/lib/mindprint/interaction-log";


export const Route = createFileRoute("/_app/simulator")({
  validateSearch: (s: Record<string, unknown>): { mp?: string; q?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined, q: typeof s.q === "string" ? s.q : undefined }),
  head: () => ({
    meta: [
      { title: "Conversation Simulator — MINDPRINT" },
      { name: "description", content: "Rehearse meetings against a simulated counterpart based on observable professional patterns." },
      { property: "og:title", content: "MINDPRINT Conversation Simulator" },
      { property: "og:description", content: "Meeting rehearsal with coaching and a scorecard. Simulation — not the real person." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SimPage,
});

const SCENARIOS = ["Evidence review", "Interview", "Negotiation", "First discovery call", "Executive readout", "Pricing conversation", "Technical deep-dive", "Partnership kickoff"];

function SimPage() { const {mp} = Route.useSearch(); return <Sim key={mp ?? "default"}/>; }
function Sim() {
  const { mp: mpId, q } = Route.useSearch();
  const { draft, setDraft } = useWorkspaceHandoff();
  const mps = useStore((s) => s.mindprints);
  const navigate = useNavigate();
  const id = mpId ?? mps[0]?.id ?? "";
  const { mp, model } = useMindprint(id);
  const [goal, setGoal] = useState<Goal>(mp?.goal ?? "Sell"); const [scenario, setScenario] = useState(q ? SCENARIOS[0] : SCENARIOS[3]);
  const [c, setC] = useState<SimControls>({ difficulty: 50, skepticism: 50, timePressure: 40, brevity: 50, technicalDepth: 40 });
  const [turns, setTurns] = useState<SimTurn[]>([]); const [input, setInput] = useState(""); const [coach, setCoach] = useState(true); const [ended, setEnded] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setInput(""); }, [id]);
  useEffect(() => { if (draft && mp && draft.personId === mp.id) {setInput(draft.text); setDraft(null);} }, [draft, mp?.id, setDraft]);

  useEffect(() => {
    setEnded(false);
    setTurns(mp ? [{ role: "sim", text: q ? q : `${mp.subject.name.split(" ")[0]} (simulated): I've got limited time. What's this about?` }] : []);
  }, [mp?.id, q, scenario]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turns]);

  const [live,setLive]=useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"conversation" | "brain" | "rehearse" | "lock">("conversation");
  const send = async () => {
    if (!input.trim() || !mp || !model || busy) return;
    const userTurn: SimTurn = { role: "user", text: input };
    logInteraction(mp, { tool: "simulator", kind: "tried", text: input });
    const history = [...turns, userTurn];
    setTurns([...history, { role: "sim", text: "…" }]); setInput(""); setBusy(true);
    if (!live) {
      const reply = simulateReply(userTurn.text, model, mp, c, history.filter(t=>t.role==="user").length);
      setTurns([...history,reply]);setBusy(false);return;
    }
    const profile = JSON.stringify({ decisionTraits: model.decisionTraits, friction: model.friction.map((f) => f.label), language: model.language, thinking: model.thinking.map((t) => t.key) }).slice(0, 6000);
    try {
      const res = await fetch("/api/simulate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        subject: mp.subject.name, scenario, goal, controls: c, profile, tried: triedForPrompt(mp),
        evidence: mp.evidence.slice(0, 40).map((e) => ({ quote: e.rawExcerpt.slice(0, 500), source: e.sourceName })),
        turns: history.map((t) => ({ role: t.role, text: t.text })),
      }) });
      if (!res.ok || !res.body) throw new Error((await res.text()) || "Simulation failed.");
      const reader = res.body.getReader(); const dec = new TextDecoder(); let raw = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        raw += dec.decode(value, { stream: true });
        const [said, coachTxt = ""] = raw.split("---COACH---");
        const coaching = coachTxt.split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean);
        setTurns([...history, { role: "sim", text: said.trim() || "…", coaching }]);
      }
    } catch (e) {
      // Fall back to the offline rules if the live model is unavailable.
      const reply = simulateReply(userTurn.text, model, mp, c, history.filter((t) => t.role === "user").length);
      setTurns([...history, { ...reply, coaching: [...(reply.coaching ?? []), `Live AI unavailable: ${(e as Error).message.slice(0, 120)}`] }]);
    } finally { setBusy(false); }
  };
  const card = model && ended ? scorecard(turns, model) : null;

  return (
    <div>
      <PageHeader eyebrow="Conversation Simulator" title="Rehearse before it counts" actions={
        <select className={inputCls + " w-56"} value={id} onChange={(e) => navigate({ to: "/simulator", search: { mp: e.target.value } })} aria-label="Counterpart">{mps.map((m) => <option key={m.id} value={m.id}>{m.subject.name}</option>)}</select>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Setup">
          <label className="flex items-center justify-between text-sm">Use live AI <Switch checked={live} disabled={busy} onCheckedChange={setLive}/></label>
          <p className="mb-4 mt-1 text-xs text-fg-muted">{live?"Sending a turn shares profile excerpts with the AI service and may use credits.":"Local practice uses saved patterns and rules. No AI calls."}</p>
          <label className="eyebrow">Goal</label>
          <select className={cn(inputCls, "mb-3 mt-1")} value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>{GOALS.map((g) => <option key={g}>{g}</option>)}</select>
          <label className="eyebrow">Scenario</label>
          <select className={cn(inputCls, "mb-4 mt-1")} value={scenario} onChange={(e) => setScenario(e.target.value)}>{SCENARIOS.map((g) => <option key={g}>{g}</option>)}</select>
          {([["difficulty", "Difficulty"], ["skepticism", "Skepticism"], ["timePressure", "Time pressure"], ["brevity", "Executive brevity"], ["technicalDepth", "Technical depth"]] as [keyof SimControls, string][]).map(([k, l]) => (
            <div key={k} className="mb-4"><div className="mb-2 flex justify-between text-xs"><span>{l}</span><span className="font-mono text-fg-dim">{c[k]}</span></div><Slider value={[c[k]]} max={100} step={5} onValueChange={([v]) => setC((x) => ({ ...x, [k]: v }))} aria-label={l} /></div>
          ))}
          <label className="flex items-center justify-between text-sm">Show coaching <Switch checked={coach} onCheckedChange={setCoach} /></label>
        </Panel>

        <div className="xl:col-span-2">
          <div className="flex items-center gap-2 mb-3">
            <button
              className={cn("flex-1 rounded border border-line px-3 py-2 text-xs font-mono", view === "conversation" ? "border-cyan-400 bg-cyan-400/10 text-cyan-400" : "border-transparent text-[#9cc4d4]")}
              onClick={() => setView("conversation")}
            >
              <MessageSquare className="w-3 h-3 mr-1" /> Conversation
            </button>
            <button
              className={cn("flex-1 rounded border border-line px-3 py-2 text-xs font-mono", view === "brain" ? "border-cyan-400 bg-cyan-400/10 text-cyan-400" : "border-transparent text-[#9cc4d4]")}
              onClick={() => setView("brain")}
            >
              <Target className="w-3 h-3 mr-1" /> Brain
            </button>
            <button
              className={cn("flex-1 rounded border border-line px-3 py-2 text-xs font-mono", view === "rehearse" ? "border-cyan-400 bg-cyan-400/10 text-cyan-400" : "border-transparent text-[#9cc4d4]")}
              onClick={() => setView("rehearse")}
            >
              <Play className="w-3 h-3 mr-1" /> Rehearse
            </button>
            <button
              className={cn("flex-1 rounded border border-line px-3 py-2 text-xs font-mono", view === "lock" ? "border-cyan-400 bg-cyan-400/10 text-cyan-400" : "border-transparent text-[#9cc4d4]")}
              onClick={() => setView("lock")}
            >
              <Shield className="w-3 h-3 mr-1" /> Lock
            </button>
          </div>
          {view === "conversation" ? (
            <div className="rounded-md border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <div className="text-sm">{mp?.subject.name} · {scenario}</div>
              <span className="rounded-sm border border-amber/50 bg-amber/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber">Simulation — not the real person</span>
            </div>
            <div className="h-[440px] space-y-3 overflow-y-auto p-5">
              {turns.map((t, i) => (
                <div key={i} className={cn("flex", t.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[80%] rounded-md px-4 py-2.5 text-sm", t.role === "user" ? "bg-amber/15 border border-amber/30" : "bg-panel-2 border border-line")}>
                    {t.text}
                    {coach && t.coaching && t.coaching.length > 0 && <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-[11px] text-gold-2">{t.coaching.map((x) => <li key={x}>Coach: {x}</li>)}</ul>}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input className={inputCls} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Your response…" disabled={ended} />
              <button className={btnPrimary} disabled={ended || busy} aria-label="Send"><Send className="h-4 w-4" /></button>
            </form>
          </div>
          ) : mp ? (
            <div className="rounded-md border border-line bg-panel h-full flex flex-col">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <div className="text-sm">{mp?.subject.name} · Omni View</div>
                <span className="rounded-sm border border-amber/50 bg-amber/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber">Live data · not the real person</span>
              </div>
              <iframe
                title={`Omni View ${view} for ${mp.subject.name}`}
                src={`/godseye/${id}?screen=${view}&live=1`}
                className="w-full h-full border-0"
                style={{ minHeight: "calc(100dvh - 14rem)" }}
                loading="eager"
              />
            </div>
          ) : null}
        {view === "conversation" && (
          <>
            <div className="mt-3 flex gap-2">
              <button className={btnGhost} onClick={() => { setEnded(true); audit("Completed simulation", mp?.subject.name); }} disabled={turns.length < 3}><Flag className="h-4 w-4" />End & score</button>
              <button className={btnGhost} onClick={() => { setEnded(false); setTurns(turns.slice(0, 1)); }}><RotateCcw className="h-4 w-4" />Restart</button>
            </div>
            {card && (
              <Panel title="Scorecard" className="mt-4" eyebrow="Rehearsal feedback — not a prediction">
                <div className="grid gap-3 sm:grid-cols-4">
                  {([["Clarity", card.clarity], ["Evidence fit", card.evidenceFit], ["Question quality", card.questionQuality], ["Friction created", card.friction]] as [string, number][]).map(([l, v]) => (
                    <div key={l} className="rounded-sm border border-line p-3"><div className="eyebrow">{l}</div><div className="mt-1 font-display text-2xl">{v}</div></div>
                  ))}
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div><div className="eyebrow mb-1">Missed cues</div><ul className="text-sm text-fg-muted">{card.missedCues.length ? card.missedCues.map((m, i) => <li key={i}>· {m}</li>) : <li>None flagged.</li>}</ul></div>
                  <div><div className="eyebrow mb-1">Recommended next move</div><p className="text-sm">{card.nextMove}</p></div>
                </div>
              </Panel>
            )}
          </>
        )}
        </div>
      </div>
      {mp && <InteractionLedger mp={mp} tool="simulator" className="mt-6" placeholder="A line you plan to use for real, or how the real meeting went" />}
    </div>
  );
}
