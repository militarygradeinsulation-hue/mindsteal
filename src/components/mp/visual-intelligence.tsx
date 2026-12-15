import { useMemo, useState } from "react";
import { Download, Printer, Radar, Users, GitFork, RotateCcw, ArrowRight } from "lucide-react";
import { KnockoutBracket } from "@/components/ui/knockout-bracket";
import type { CompanyWorkspace, Mindprint, Relationship } from "@/lib/mindprint/types";
import { SCENARIOS, type Scenario } from "@/lib/mindprint/collaboration";
import {
  buildDecisionRounds, buildVisualPeople, chooseDecision, DECISION_OPTIONS,
  visualComparisons, visualEdges, visualSummary, type DecisionPicks, type VisualPerson,
} from "@/lib/mindprint/visual-intelligence";
import {
  CommunicationBars, CommunicationQuadrant, ComparisonHeatmap, EvidenceMix,
  EvidenceRadar, PersonKey, ProfileHistory, ProfessionalEvidence, RelationshipNetwork, ThinkingBars, VisualCard,
} from "./visual-charts";
import "./visual-intelligence.css";

interface Props {
  people: Mindprint[];
  relationships: Relationship[];
  workspace?: CompanyWorkspace;
  companyScoped?: boolean;
  scenario: Scenario;
  onScenario: (value: Scenario) => void;
  onInspectPair: (id: string) => void;
}
export function VisualIntelligence({ people, relationships, workspace, companyScoped = false, scenario, onScenario, onInspectPair }: Props) {
  const profiles = useMemo(() => buildVisualPeople(people), [people]);
  const pairs = useMemo(() => visualComparisons(profiles), [profiles]);
  const edges = useMemo(() => visualEdges(profiles, relationships, workspace, companyScoped), [profiles, relationships, workspace, companyScoped]);
  const [focus, setFocus] = useState(people[0]?.id ?? "");
  const [tab, setTab] = useState<"profile" | "team" | "decision">("profile");
  const [chosenPair, setChosenPair] = useState("");
  const current = profiles.find(p => p.id === focus) ?? profiles[0];
  const pair = pairs.find(p => p.id === chosenPair) ?? pairs[0];
  const [exportError, setExportError] = useState("");
  function download() {
    try {
      const blob = new Blob([JSON.stringify(visualSummary(profiles), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = "mindprint-visual-summary.json"; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setExportError("");
    } catch { setExportError("Export was blocked by this browser. Try printing the visible dashboard instead."); }
  }
  if (!current) return <div className="mp-visuals"><p className="viz-unknown">Select one saved Mindprint to explore visual signals, or two to four for team comparisons. Charts will use only the selected profiles and authorized company scope.</p></div>;
  return <div className="mp-visuals" aria-label="Mindprint visual intelligence workspace">
    <section className="viz-hero">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
        <div className="min-w-0"><div className="viz-kicker">MINDPRINT / Visual intelligence</div><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">See the patterns. Keep the evidence.</h2><p className="viz-note">One visual workspace for recorded signals, working conversations and decisions to test. No new scan, AI call, or paid service is triggered.</p></div>
        <div className="flex shrink-0 flex-wrap gap-2 viz-no-print"><button type="button" className="viz-small-button flex items-center gap-2" onClick={download}><Download className="size-4" />Export summary</button><button type="button" className="viz-small-button flex items-center gap-2" onClick={() => window.print()}><Printer className="size-4" />Print view</button></div>
      </div>
      <div className="viz-stats">
        <div className="viz-stat"><strong>{profiles.length}</strong><span>Selected profiles</span></div>
        <div className="viz-stat"><strong>{profiles.reduce((n, p) => n + p.records.length, 0)}</strong><span>Cited records, deduplicated per profile</span></div>
        <div className="viz-stat"><strong>{current.areas.filter(a => a.count > 0).length} / 6</strong><span>Covered areas for {current.name.split(" ")[0]}</span></div>
        <div className="viz-stat"><strong>{edges.length}</strong><span>Explicitly recorded connections</span></div>
      </div>
      {companyScoped && <p className="viz-note">Company scope: authorized reports only. Private excerpts, source URLs and relationship notes are not displayed in this workspace.</p>}
      {exportError && <p role="alert" className="mt-4 text-sm">{exportError}</p>}
    </section>
    <PersonKey people={profiles} focus={current.id} choose={setFocus} />
    <p className="viz-note">Select a name to focus its signals. Export omits source excerpts and URLs; share names and summaries only with permission.</p>
    <nav className="viz-tabs" aria-label="Visual intelligence views">
      <button type="button" aria-pressed={tab === "profile"} onClick={() => setTab("profile")}><Radar className="mr-2 inline size-4" />Profile patterns</button>
      <button type="button" aria-pressed={tab === "team"} onClick={() => setTab("team")}><Users className="mr-2 inline size-4" />Team connections</button>
      <button type="button" aria-pressed={tab === "decision"} onClick={() => setTab("decision")}><GitFork className="mr-2 inline size-4" />Decision path</button>
    </nav>
    {tab === "profile" && <div className="viz-grid">
      <EvidenceRadar people={profiles} />
      <ThinkingBars person={current} privateEvidence={companyScoped} />
      <CommunicationBars person={current} privateEvidence={companyScoped} />
      <EvidenceMix person={current} />
      <CommunicationQuadrant people={profiles} choose={setFocus} />
      <ProfessionalEvidence person={current} privateEvidence={companyScoped} />
      <ProfileHistory key={current.id} person={current} />
    </div>}
    {tab === "team" && <div className="viz-grid">
      {profiles.length < 2 ? <div className="viz-full viz-unknown">Select another authorized saved profile above to build a comparison matrix. A profile on its own cannot establish relationships.</div> : <ComparisonHeatmap people={profiles} pairs={pairs} selected={pair?.id} choose={setChosenPair} />}
      <RelationshipNetwork people={profiles} edges={edges} focus={current.id} choose={setFocus} />
      <VisualCard kicker="09 / Interpret the comparison" title={pair ? `${pair.a.mp.subject.name} × ${pair.b.mp.subject.name}` : "No pair selected"} note="Use these observations to plan a conversation, not to make a hiring decision or predict team performance.">
        {pair ? <>
          <div className="mt-5 grid grid-cols-3 gap-3"><div><strong className="text-2xl">{pair.shared.length}</strong><p className="viz-note">Shared signal types</p></div><div><strong className="text-2xl">{pair.complementary.length}</strong><p className="viz-note">Potential complementary emphases</p></div><div><strong className="text-2xl">{pair.contrasts.length}</strong><p className="viz-note">Sampled contrasts</p></div></div>
          <div className="viz-list">{pair.shared.slice(0, 4).map((s, i) => <p key={i}><strong>{s.a.label}</strong><br />Supported in both profiles; confirm whether it applies to the current work.</p>)}{!pair.shared.length && <p>No shared supported signal types found. This is not proof of incompatibility.</p>}</div>
          <button type="button" className="viz-small-button mt-5 inline-flex items-center gap-2 viz-no-print" onClick={() => onInspectPair(pair.id)}>Open evidence-backed comparison<ArrowRight className="size-4" /></button>
        </> : <p className="viz-unknown">Add a second saved person to inspect a pair.</p>}
      </VisualCard>
      <CommunicationQuadrant people={profiles} choose={setFocus} />
      <EvidenceRadar people={profiles} />
    </div>}
    {tab === "decision" && <DecisionPath key={people.map(p => `${p.id}:${p.updatedAt}`).join("|")} people={profiles} scenario={scenario} onScenario={onScenario} />}
    <p className="viz-note mt-6">MINDPRINT by Aetheris.Technology · Observations and hypotheses, not validated psychometric measures. Absence of evidence stays unknown.</p>
  </div>;
}
function DecisionPath({ people, scenario, onScenario }: { people: VisualPerson[]; scenario: Scenario; onScenario: (s: Scenario) => void }) {
  const [picks, setPicks] = useState<DecisionPicks>({});
  const rounds = useMemo(() => buildDecisionRounds(people, picks), [people, picks]);
  const last = rounds[2]?.matches[0];
  const selectedId = last?.winner ? last[last.winner].team?.id : undefined;
  const selected = DECISION_OPTIONS.find(o => o.id === selectedId);
  const context = SCENARIOS[scenario];
  return <VisualCard kicker="10 / Decision comparison path" title="What should we test first?" note="Adapted from your bracket component. Compare communication approaches, not people's worth. Numbers are supporting record counts; you make every choice, including when evidence is missing." full>
    <div className="mt-5 flex flex-wrap items-end justify-between gap-3 viz-no-print">
      <label className="min-w-0 text-xs">Working context<select aria-label="Decision-path scenario" value={scenario} onChange={e => { if (e.target.value in SCENARIOS) { onScenario(e.target.value as Scenario); setPicks({}); } }} className="mt-2 block max-w-full rounded-md border border-line bg-panel px-3 py-2.5 text-fg">{Object.entries(SCENARIOS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}</select></label>
      <button type="button" className="viz-small-button inline-flex items-center gap-2 disabled:opacity-50" disabled={!Object.keys(picks).length} onClick={() => setPicks({})}><RotateCcw className="size-3.5" />Reset choices</button>
    </div>
    <p className="viz-callout mt-5">{context.question}</p>
    <div className="mt-6"><KnockoutBracket rounds={rounds} initialRound={0} ariaLabel="Communication approaches decision path" onSelect={(match, side) => { const id = match[side].team?.id; if (id) setPicks(prior => chooseDecision(prior, match.id, id)); }} /></div>
    <p className="viz-note">Choose one approach in each first-round card, then refine the shortlist. “—” means no cited support, not a zero-quality approach. Counts reflect documentation volume, not effectiveness. Changing an earlier choice clears dependent choices.</p>
    <div aria-live="polite" className="mt-6">{selected ? <div className="viz-callout"><div className="viz-kicker">Your chosen experiment / {context.label}</div><h4 className="mt-2 text-xl font-semibold">{selected.name}</h4><p className="mt-2">{selected.test}</p><p className="mt-3"><strong>Review:</strong> {context.measure}.</p><p className="mt-2 text-xs">This is your proposed experiment, not a system verdict. Confirm the actual owner, consent and acceptance criteria before acting.</p></div> : <p className="viz-unknown">No final approach selected. The system will not pick a winner or make a decision on your behalf.</p>}</div>
    <details className="viz-data"><summary>Read every approach and the choices made</summary><div className="viz-list">{DECISION_OPTIONS.map(o => <p key={o.id}><strong>{o.name}</strong><br />{o.test}</p>)}</div><div className="viz-table-scroll"><table><thead><tr><th scope="col">Stage</th><th scope="col">Options</th><th scope="col">Your choice</th></tr></thead><tbody>{rounds.flatMap(r => r.matches.map(m => <tr key={m.id}><th scope="row">{r.name}</th><td>{m.home.team?.name ?? "Awaiting choice"} / {m.away.team?.name ?? "Awaiting choice"}</td><td>{m.winner ? m[m.winner].team?.name : "Not selected"}</td></tr>))}</tbody></table></div></details>
  </VisualCard>;
}
