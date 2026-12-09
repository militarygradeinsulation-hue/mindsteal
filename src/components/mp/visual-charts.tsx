import { useId, useState, type ReactNode } from "react";
import { WhyButton } from "./kit";
import { MINDPRINT_CHART_COLORS } from "@/lib/mindprint/design";
import { percent, type VisualEdge, type VisualPerson } from "@/lib/mindprint/visual-intelligence";
import type { PairComparison } from "@/lib/mindprint/collaboration";

export const SERIES = [MINDPRINT_CHART_COLORS[0], MINDPRINT_CHART_COLORS[2], MINDPRINT_CHART_COLORS[5], "#dad5ce"];
const DASHES = [undefined, "7 4", "2 4", "9 3 2 3"];
export function VisualCard({ title, kicker, note, children, full = false }: { title: string; kicker: string; note?: string; children: ReactNode; full?: boolean }) {
  return <section className={`viz-card${full ? " viz-full" : ""}`}><div className="viz-kicker">{kicker}</div><h3>{title}</h3>{note && <p className="viz-note">{note}</p>}{children}</section>;
}
export function VisualTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: ReactNode[][] }) {
  return <details className="viz-data"><summary>Read chart data</summary><div className="viz-table-scroll"><table><caption className="sr-only">{caption}</caption><thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>)}</tr>)}</tbody></table></div></details>;
}
export function PersonKey({ people, focus, choose }: { people: VisualPerson[]; focus?: string; choose?: (id: string) => void }) {
  return <div className="viz-person-key" aria-label="Chart profile legend">{people.map((p, i) => <button key={p.id} type="button" aria-pressed={focus === p.id} onClick={() => choose?.(p.id)} disabled={!choose}><span className="viz-key-index" style={{ background: SERIES[i] }}>{i + 1}</span><span className="min-w-0 break-words">{p.name}</span></button>)}</div>;
}
export function EvidenceRadar({ people }: { people: VisualPerson[] }) {
  const titleId = useId();
  const areas = people[0]?.areas ?? [];
  const max = Math.max(4, ...people.flatMap(p => p.areas.map(a => a.count)));
  const point = (i: number, radius: number) => ({ x: 200 + Math.sin(i * Math.PI / 3) * radius, y: 175 - Math.cos(i * Math.PI / 3) * radius });
  const polygon = (r: number) => areas.map((_, i) => { const p = point(i, r); return `${p.x},${p.y}`; }).join(" ");
  const any = people.some(p => p.areas.some(a => a.count > 0));
  if (!any) return null;
  return <VisualCard kicker="01 / Coverage radar" title="What the sources actually cover" note="Distinct cited records by area. A larger shape means more sampled evidence, not stronger ability. The same record may support more than one area.">
    {!any ? <p className="viz-unknown">No supported signals in these six areas yet. Add source material; missing evidence is not a weakness.</p> : <svg className="viz-chart" viewBox="0 0 400 350" role="img" aria-labelledby={titleId}><title id={titleId}>Evidence coverage by area. Read the chart data table for exact counts.</title>
      {[0.25, 0.5, 0.75, 1].map(r => <polygon key={r} points={polygon(108 * r)} className="viz-grid-line" />)}
      {areas.map((a, i) => { const p = point(i, 108), label = point(i, 143); return <g key={a.key}><line x1={200} y1={175} x2={p.x} y2={p.y} className="viz-grid-line" /><text x={label.x} y={label.y + 4} textAnchor={Math.abs(label.x - 200) < 2 ? "middle" : label.x > 200 ? "start" : "end"}>{a.label.replace(" signals", "")}</text></g>; })}
      {people.map((person, pi) => <g key={person.id}><polygon points={person.areas.map((a, i) => { const p = point(i, a.count / max * 108); return `${p.x},${p.y}`; }).join(" ")} fill={SERIES[pi]} fillOpacity={0.06} stroke={SERIES[pi]} strokeWidth={2.5} strokeDasharray={DASHES[pi]} />{person.areas.map((a, i) => { const p = point(i, a.count / max * 108); return <circle key={a.key} cx={p.x} cy={p.y} r={3.5} fill={SERIES[pi]}><title>{person.name}: {a.label}, {a.count} cited records</title></circle>; })}</g>)}
      <text x={200} y={333} textAnchor="middle">Outer ring = {max} cited records</text>
    </svg>}
    <VisualTable caption="Cited records by profile and area" headers={["Area", ...people.map(p => p.name)]} rows={areas.map((a, i) => [a.label, ...people.map(p => p.areas[i].count || "No cited evidence")])} />
  </VisualCard>;
}
export function ThinkingBars({ person, privateEvidence }: { person: VisualPerson; privateEvidence: boolean }) {
  const rows = person.signals.model.thinking.filter(t => t.claim.evidence.some(e => e.rawExcerpt?.trim() && e.sourceName?.trim()) && percent(t.strength) !== null);
  if (!rows.length) return null;
  return <VisualCard kicker="02 / Thinking signals" title={`Patterns in ${person.name.split(" ")[0]}'s material`} note="Relative signal weight within this profile. These are observations and interpretations, not intelligence, performance, or role-fit scores.">
    {rows.length ? <div className="viz-bars">{rows.map(row => <div key={row.key}><div className="viz-bar-head"><span>{row.label}</span><span className="flex items-center gap-2"><span>{Math.round(row.strength)} / 100</span>{!privateEvidence && <WhyButton claim={row.claim} />}</span></div><div className="viz-bar-track" role="meter" aria-label={`${row.label} relative signal weight`} aria-valuenow={percent(row.strength) ?? 0} aria-valuemin={0} aria-valuemax={100}><div className="viz-bar-fill" style={{ width: `${percent(row.strength)}%` }} /></div><p className="viz-note">{row.claim.evidence.length} supporting records{row.claim.contradicting.length ? ` · ${row.claim.contradicting.length} counter-signals` : ""}</p></div>)}</div> : <p className="viz-unknown">No cited thinking-pattern signals. No personality shape or strengths have been invented.</p>}
    {privateEvidence && <p className="viz-note">Private excerpts stay hidden in company-scoped comparisons.</p>}
  </VisualCard>;
}
export function CommunicationBars({ person, privateEvidence }: { person: VisualPerson; privateEvidence: boolean }) {
  const supported = person.signals.communication.filter(d => percent(d.position) !== null);
  if (!supported.length) return null;
  return <VisualCard kicker="03 / Communication" title="How the sampled language leans" note="Positions summarize source material, not fixed preferences. Ask the person what works for this task.">
    <div className="viz-spectrum">{supported.map(d => {
      const value = percent(d.position);
      return <div key={d.key}><div className="viz-spectrum-labels"><span>{d.left}</span><span>{d.right}</span></div>{value === null ? <p className="viz-note">Not established by cited evidence.</p> : <><div className="viz-spectrum-track" role="meter" aria-label={`${d.left} to ${d.right}; sampled position`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><span className="viz-spectrum-marker" style={{ left: `${value}%` }} /></div><div className="flex items-center justify-between gap-2"><p className="viz-note">Position {Math.round(value)} / 100 · {d.claim.evidence.length} supporting records</p>{!privateEvidence && <WhyButton claim={d.claim} />}</div></>}</div>;
    })}</div>
  </VisualCard>;
}
/** Concrete captured information, rather than empty style dimensions. */
export function ProfessionalEvidence({ person, privateEvidence }: { person: VisualPerson; privateEvidence: boolean }) {
  if (privateEvidence || !person.records.length) return null;
  const rows = person.records.filter(e => !!e.rawExcerpt?.trim() && !!e.sourceName?.trim());
  if (!rows.length) return null;
  return <VisualCard kicker="Professional evidence" title="What the saved sources say" full>
    <div className="viz-list">{rows.slice(0, 8).map(e => <div key={e.id} className="border-b border-line pb-3">
      <strong>{e.normalizedSignal}</strong><p className="mt-1 break-words">“{e.rawExcerpt}”</p>
      {e.sourceUrl && /^https?:\/\//i.test(e.sourceUrl) ? <a className="text-amber underline text-xs" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{e.sourceName}</a> : <span className="text-xs text-fg-muted">{e.sourceName}</span>}
    </div>)}</div>
    {rows.length > 8 && <details className="viz-data"><summary>More cited passages ({rows.length - 8})</summary><div className="viz-list">{rows.slice(8).map(e => <p key={e.id}>“{e.rawExcerpt}”<br/><span className="text-xs text-fg-muted">{e.sourceName}</span></p>)}</div></details>}
  </VisualCard>;
}
export function EvidenceMix({ person }: { person: VisualPerson }) {
  const groups = [{ label: "Observed", value: person.observed, color: SERIES[0] }, { label: "User-provided", value: person.provided, color: SERIES[2] }, { label: "Inferred", value: person.inferred, color: "#a8afb3" }].filter(g => g.value > 0);
  if (!person.records.length) return null;
  if (!person.records.length) return null;
  return <VisualCard kicker="04 / Evidence quality" title="Observation is not interpretation" note="Deduplicated cited records behind these visual signals. This mix does not prove that an inference is correct.">
    {person.records.length ? <><div className="viz-mix" role="img" aria-label={groups.map(g => `${g.value} ${g.label}`).join(", ")}>{groups.map(g => <span key={g.label} style={{ width: `${g.value / person.records.length * 100}%`, background: g.color }} />)}</div><div className="viz-mix-key">{groups.map(g => <span key={g.label}><span aria-hidden="true" style={{ color: g.color }}>● </span>{g.label}: <strong>{g.value}</strong></span>)}</div></> : <p className="viz-unknown">No cited records available.</p>}
    <div className="mt-6 grid grid-cols-2 gap-4"><div><div className="text-2xl font-semibold">{person.sourceCount}</div><p className="viz-note">Distinct supporting source documents</p></div><div><div className="text-2xl font-semibold">{person.records.length ? `${Math.round(percent(person.signals.model.overall.score) ?? 0)} / 100` : "Unknown"}</div><p className="viz-note">Existing model confidence heuristic; not personal ability</p></div></div>
    <p className="viz-note">No charts in this workspace diagnose health, infer burnout, or predict employment performance.</p>
  </VisualCard>;
}
export function CommunicationQuadrant({ people, choose }: { people: VisualPerson[]; choose: (id: string) => void }) {
  const titleId = useId();
  const included = people.filter(p => p.quadrant);
  if (!included.length) return null;
  return <VisualCard kicker="05 / Comparison quadrant" title="Briefing formats, side by side" note="Only profiles with cited evidence on both axes are plotted. Matching positions are not compatibility or trust.">
    <svg className="viz-chart" viewBox="0 0 480 320" role="img" aria-labelledby={titleId}><title id={titleId}>Communication quadrant. Horizontal: story to data. Vertical: concise to detailed.</title>
      <rect x={50} y={35} width={380} height={220} fill="none" stroke="#555" />
      <line x1={240} y1={35} x2={240} y2={255} className="viz-grid-line" strokeDasharray="4 5" /><line x1={50} y1={145} x2={430} y2={145} className="viz-grid-line" strokeDasharray="4 5" />
      <text x={50} y={278} textAnchor="start">Story</text><text x={430} y={278} textAnchor="end">Data</text>
      <text x={240} y={18} textAnchor="middle">Detailed</text><text x={240} y={309} textAnchor="middle">Concise</text>
      {people.map((p, i) => !p.quadrant ? null : <g key={p.id} role="button" tabIndex={0} className="viz-node" aria-label={`Focus ${p.name}. Data position ${Math.round(p.quadrant.x)}, detail position ${Math.round(p.quadrant.y)}`} onClick={() => choose(p.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(p.id); } }}>
        <circle cx={50 + p.quadrant.x * 3.8} cy={255 - p.quadrant.y * 2.2} r={13 + i * 2} fill="#141414" stroke={SERIES[i]} strokeWidth={2.5} strokeDasharray={DASHES[i]} />
        <text x={50 + p.quadrant.x * 3.8} y={259 - p.quadrant.y * 2.2} textAnchor="middle" className="viz-point-text">{i + 1}</text><title>{p.name}</title>
      </g>)}
    </svg>
    {!included.length && <p className="viz-unknown">Both dimensions are still unknown. No points were placed at a default midpoint.</p>}
    <VisualTable caption="Supported communication positions" headers={["Person", "Story → data", "Concise → detailed"]} rows={included.map(p => [p.name, Math.round(p.quadrant!.x), Math.round(p.quadrant!.y)])} />
  </VisualCard>;
}
export function ProfileHistory({ person }: { person: VisualPerson }) {
  const [metric, setMetric] = useState<"evidence" | "confidence">("evidence");
  const titleId = useId();
  const points = person.history;
  if (points.length < 2) return null;
  const max = metric === "confidence" ? 100 : Math.max(1, ...points.map(p => p.evidence ?? 0));
  const start = points.length ? Date.parse(points[0].date) : 0, end = points.length ? Date.parse(points[points.length - 1].date) : 1;
  const coord = (p: typeof points[number]) => ({ x: end === start ? 245 : 45 + (Date.parse(p.date) - start) / (end - start) * 400, y: 220 - (p[metric] ?? 0) / max * 170 });
  // Missing metrics break the line rather than silently becoming zero.
  let path = "", previous = false;
  for (const p of points) { if (p[metric] === null) { previous = false; continue; } const at = coord(p); path += `${previous ? " L" : " M"}${at.x},${at.y}`; previous = true; }
  if (points.filter(p => p[metric] !== null).length < 2) return null;
  return <VisualCard kicker="06 / Scan history" title="How the evidence has changed" note="Saved snapshots only. This is a history of evidence and model confidence, not a measure of personal development or stress.">
    <div className="mt-4 flex gap-2 viz-no-print">{(["evidence", "confidence"] as const).map(key => <button key={key} type="button" className="viz-small-button" aria-pressed={metric === key} onClick={() => setMetric(key)}>{key === "evidence" ? "Evidence count" : "Model confidence"}</button>)}</div>
    {points.length < 2 ? <p className="viz-unknown">Only one dated observation is available. Save a later scan to see a real trend; no earlier history has been invented.</p> : <svg className="viz-chart" viewBox="0 0 480 275" role="img" aria-labelledby={titleId}><title id={titleId}>Historical {metric} for {person.name}; exact dates and values are in the table.</title>
      {[0, 0.5, 1].map(v => <g key={v}><line x1={45} y1={220 - 170 * v} x2={445} y2={220 - 170 * v} className="viz-grid-line" /><text x={36} y={224 - 170 * v} textAnchor="end">{Math.round(v * max)}</text></g>)}
      <path d={path} stroke={SERIES[0]} strokeWidth={2.5} fill="none" />
      {points.map((p, i) => { if (p[metric] === null) return null; const at = coord(p); return <circle key={i} cx={at.x} cy={at.y} r={4} fill={SERIES[0]}><title>{p.date.slice(0, 10)}: {p[metric]}</title></circle>; })}
      <text x={45} y={247}>{points[0].date.slice(0, 10)}</text><text x={445} y={247} textAnchor="end">{points[points.length - 1].date.slice(0, 10)}</text>
    </svg>}
    <VisualTable caption={`${person.name} saved scan history`} headers={["Date", "Records", "Confidence heuristic"]} rows={points.map(p => [p.date.slice(0, 10) + (p.current ? " · current" : ""), p.evidence ?? "Unknown", p.confidence ?? "Unknown"])} />
  </VisualCard>;
}
export function ComparisonHeatmap({ people, pairs, selected, choose }: { people: VisualPerson[]; pairs: PairComparison[]; selected?: string; choose: (id: string) => void }) {
  return <VisualCard kicker="07 / Comparison matrix" title="Shared signals and sampled contrasts" note="Select a cell for the supporting comparison. Counts are not a compatibility percentage; absent evidence stays unknown." full>
    <div className="viz-table-scroll" tabIndex={0} role="region" aria-label="Scrollable pairwise comparison matrix"><table className="viz-matrix"><caption className="sr-only">Shared supported signal types and sampled communication contrasts for the selected profiles</caption><thead><tr><th scope="col">Compare</th>{people.map(p => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead><tbody>{people.map(a => <tr key={a.id}><th scope="row">{a.name}</th>{people.map(b => {
      if (a.id === b.id) return <td key={b.id} className="text-center">Same profile</td>;
      const pair = pairs.find(p => p.id === [a.id, b.id].sort().join("::"));
      if (!pair || !a.records.length || !b.records.length) return <td key={b.id} className="text-center">Unknown</td>;
      return <td key={b.id}><button type="button" aria-pressed={selected === pair.id} aria-label={`${a.name} and ${b.name}: ${pair.shared.length} shared signals, ${pair.contrasts.length} sampled contrasts`} style={{ background: selected === pair.id ? undefined : `rgba(209,131,79,${0.05 + Math.min(pair.shared.length, 12) / 12 * 0.26})` }} onClick={() => choose(pair.id)}><strong>{pair.shared.length}</strong><small>shared signals</small><small>{pair.contrasts.length} contrasts</small></button></td>;
    })}</tr>)}</tbody></table></div>
  </VisualCard>;
}
export function RelationshipNetwork({ people, edges, focus, choose }: { people: VisualPerson[]; edges: VisualEdge[]; focus: string; choose: (id: string) => void }) {
  const titleId = useId();
  if (!edges.length) return null;
  const pos = new Map(people.map((p, i) => [p.id, { x: people.length === 1 ? 240 : 240 + Math.cos(i * Math.PI * 2 / people.length - Math.PI / 2) * 140, y: people.length === 1 ? 155 : 155 + Math.sin(i * Math.PI * 2 / people.length - Math.PI / 2) * 85 }]));
  return <VisualCard kicker="08 / Relationship network" title="Connections you actually recorded" note="Lines come only from explicitly entered relationship records. Solid = user-confirmed; dashed = unverified. Similar profiles do not create a connection.">
    <svg className="viz-chart" viewBox="0 0 480 320" role="img" aria-labelledby={titleId}><title id={titleId}>{edges.length} user-entered connections between selected profiles. Relationship list below.</title>
      {edges.map(edge => { const a = pos.get(edge.from), b = pos.get(edge.to); return a && b ? <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={edge.confirmed ? "#dc9a6c" : "#8b8f90"} strokeWidth={edge.confirmed ? 2.5 : 1.5} strokeDasharray={edge.confirmed ? undefined : "5 6"}><title>{edge.label}; {edge.confirmed ? "user-confirmed" : "unverified"}</title></line> : null; })}
      {people.map((p, i) => { const at = pos.get(p.id)!; return <g key={p.id} className="viz-node" role="button" tabIndex={0} aria-label={`Focus ${p.name}`} onClick={() => choose(p.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(p.id); } }}><circle cx={at.x} cy={at.y} r={focus === p.id ? 26 : 22} fill="#151515" stroke={SERIES[i]} strokeWidth={focus === p.id ? 3 : 2} /><text x={at.x} y={at.y + 4} textAnchor="middle" className="viz-point-text">{i + 1}</text><text x={at.x} y={at.y + 44} textAnchor="middle">{p.name.split(" ")[0].slice(0, 17)}</text><title>{p.name}</title></g>; })}
    </svg>
    {!edges.length && <p className="viz-unknown">No recorded connections within this selection. The nodes intentionally remain disconnected.</p>}
    <div className="viz-list">{edges.map(edge => <p key={edge.id}>{people.find(p => p.id === edge.from)?.name} → {people.find(p => p.id === edge.to)?.name}<br /><strong>{edge.label}</strong> · {edge.confirmed ? "User-confirmed" : "Unverified"}</p>)}</div>
  </VisualCard>;
}
