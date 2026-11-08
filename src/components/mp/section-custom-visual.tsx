import { useId, useState, type KeyboardEvent } from "react";
import type { SectionAnalysis, ChartPoint } from "@/lib/mindprint/report-section-analysis";

const COLORS = ["#cc5500", "#e6ad86", "#80b9c5", "#c7b57f", "#a29acb", "#8eb69a", "#da8d9d", "#91a7cd", "#c9c5b9"];
const short = (s: string, n = 42) => s.length > n ? s.slice(0, n - 1).trim() + "…" : s;
const numberLabel = (n: number) => new Intl.NumberFormat("en-US", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
const activate = (event: KeyboardEvent<SVGGElement>, fn: () => void) => {
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); fn(); }
};

function BarGraph({ points, percent, onPick }: { points: ChartPoint[]; percent: boolean; onPick: (n: number) => void }) {
  const max = percent ? 100 : Math.max(1, ...points.map(p => p.value));
  const height = 70 + points.length * 76;
  return <svg viewBox={`0 0 880 ${height}`} className="w-full min-w-[580px]" role="img" aria-label={percent ? "Horizontal bar chart of stated percentages" : "Horizontal bar chart of stated dollar amounts"}>
    {[0, 1, 2, 3, 4].map(tick => {
      const x = 275 + tick / 4 * 540;
      return <g key={tick}><line x1={x} x2={x} y1={28} y2={height - 28} stroke="#ffffff20" />
        <text x={x} y={18} textAnchor="middle" fill="#cbd1da" fontSize="13">{percent ? numberLabel(max * tick / 4) + "%" : "$" + numberLabel(max * tick / 4)}</text></g>;
    })}
    {points.map((item, i) => <g key={i} role="button" tabIndex={0} aria-label={item.label + ": " + item.display} onClick={() => onPick(i)} onKeyDown={e => activate(e, () => onPick(i))} className="cursor-pointer outline-none focus:opacity-75">
      <title>{item.context}</title>
      <text x={260} y={60 + i * 76} textAnchor="end" fill="#f3f0eb" fontSize="15">{short(item.label, 33)}</text>
      <rect x={275} y={39 + i * 76} width={540} height={30} rx={4} fill="#ffffff08" />
      <rect x={275} y={39 + i * 76} width={item.value / max * 540} height={30} rx={4} fill={COLORS[i % COLORS.length]} />
      <text x={275} y={88 + i * 76} fill="#e6ad86" fontSize="14">{item.display}</text>
    </g>)}
  </svg>;
}
function SourceDonut({ points, onPick }: { points: ChartPoint[]; onPick: (n: number) => void }) {
  const total = points.reduce((n, p) => n + p.value, 0);
  const circumference = 2 * Math.PI * 105;
  let offset = 0;
  return <div className="grid items-center gap-5 md:grid-cols-[minmax(240px,1fr)_1fr]">
    <svg viewBox="0 0 320 320" className="mx-auto w-full max-w-sm" role="img" aria-label={"Donut chart showing " + total + " linked source pages by website"}>
      <circle cx={160} cy={160} r={105} fill="none" stroke="#ffffff12" strokeWidth={48} />
      {points.map((item, i) => {
        const length = item.value / total * circumference, start = offset; offset += length;
        return <g key={i} role="button" tabIndex={0} aria-label={item.label + ": " + item.value + " linked pages"} onClick={() => onPick(i)} onKeyDown={e => activate(e, () => onPick(i))} className="cursor-pointer outline-none focus:opacity-75">
          <title>{item.label + ": " + item.value + " linked pages"}</title>
          <circle cx={160} cy={160} r={105} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={48}
            strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-start} transform="rotate(-90 160 160)" />
        </g>;
      })}
      <text x={160} y={155} textAnchor="middle" fill="#fff" fontSize="38">{total}</text>
      <text x={160} y={182} textAnchor="middle" fill="#cbd1da" fontSize="16">linked pages</text>
    </svg>
    <ul className="space-y-3">{points.map((item, i) => <li key={i}><button type="button" onClick={() => onPick(i)} className="flex w-full items-center gap-3 text-left text-sm">
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
      <span className="min-w-0 flex-1 break-all">{item.label}</span><span className="shrink-0">{item.value} · {Math.round(item.value / total * 100)}%</span>
    </button></li>)}</ul>
  </div>;
}
function SectionGraph({ title, points, process, onPick }: { title: string; points: ChartPoint[]; process: boolean; onPick: (n: number) => void }) {
  const arrowId = useId();
  if (process) {
    const height = points.length * 100 + 20;
    return <svg viewBox={`0 0 800 ${height}`} className="w-full min-w-[500px]" role="img" aria-label="Flow graph in section reading order">
      <defs><marker id={arrowId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill="#e6ad86" /></marker></defs>
      {points.slice(0, -1).map((_, i) => <line key={i} x1={400} x2={400} y1={82 + i * 100} y2={109 + i * 100} stroke="#e6ad86" strokeWidth={2} markerEnd={"url(#" + arrowId + ")"} />)}
      {points.map((item, i) => <g key={i} role="button" tabIndex={0} onClick={() => onPick(i)} onKeyDown={e => activate(e, () => onPick(i))} aria-label={item.label} className="cursor-pointer outline-none focus:opacity-75">
        <title>{item.context}</title><rect x={70} y={12 + i * 100} width={660} height={70} rx={12} fill="#221c18" stroke={COLORS[i % COLORS.length]} strokeWidth={2} />
        <circle cx={104} cy={47 + i * 100} r={17} fill={COLORS[i % COLORS.length]} /><text x={104} y={53 + i * 100} textAnchor="middle" fill="#100c09" fontSize="16">{i + 1}</text>
        <text x={140} y={53 + i * 100} fill="#f3f0eb" fontSize="17">{short(item.label, 64)}</text>
      </g>)}
    </svg>;
  }
  const rows = Math.ceil(points.length / 2);
  const height = Math.max(350, rows * 145 + 60), centerY = height / 2;
  const nodes = points.map((p, i) => ({ p, i, x: i % 2 === 0 ? 155 : 725, y: 75 + Math.floor(i / 2) * 145 }));
  return <svg viewBox={`0 0 880 ${height}`} className="w-full min-w-[620px]" role="img" aria-label={"Connected graph of statements in " + title}>
    {nodes.map(n => <path key={n.i} d={`M440,${centerY} Q${n.x},${centerY} ${n.x},${n.y}`} stroke={COLORS[n.i % COLORS.length]} strokeWidth={2} fill="none" opacity={0.8} />)}
    <circle cx={440} cy={centerY} r={73} fill="#302016" stroke="#cc5500" strokeWidth={3} />
    <text x={440} y={centerY - 8} textAnchor="middle" fill="#f5e9de" fontSize="16">Selected section</text>
    <text x={440} y={centerY + 18} textAnchor="middle" fill="#e6ad86" fontSize="14">{points.length} statements</text>
    {nodes.map(n => {
      const words = short(n.p.label, 86).split(" "), lines: string[] = [];
      let line = "";
      for (const word of words) { if ((line + " " + word).length > 30 && line) { lines.push(line); line = word; } else line = (line + " " + word).trim(); }
      if (line) lines.push(line);
      return <g key={n.i} role="button" tabIndex={0} onClick={() => onPick(n.i)} onKeyDown={e => activate(e, () => onPick(n.i))} aria-label={n.p.label} className="cursor-pointer outline-none focus:opacity-75">
        <title>{n.p.context}</title><rect x={n.x - 138} y={n.y - 51} width={276} height={102} rx={14} fill="#171c24" stroke={COLORS[n.i % COLORS.length]} strokeWidth={2} />
        {lines.slice(0, 3).map((text, i) => <text key={i} x={n.x} y={n.y - (Math.min(lines.length, 3) - 1) * 10 + i * 20 + 5} textAnchor="middle" fill="#f3f0eb" fontSize="16">{text}</text>)}
      </g>;
    })}
  </svg>;
}
export function SectionCustomVisual({ analysis }: { analysis: SectionAnalysis }) {
  const chart = analysis.chart;
  const [selected, setSelected] = useState(0);
  const item = chart.points[Math.min(selected, chart.points.length - 1)];
  const numeric = chart.kind === "money" || chart.kind === "percent";
  return <figure className="space-y-4" data-chart-kind={chart.kind}>
    <figcaption><h3 className="text-lg font-semibold text-white">{chart.title}</h3>
      <p className="mt-2 text-sm leading-6 text-fg-muted">{chart.kind === "money" ? "Dollar amounts stated in this section; estimates are not verified losses."
        : chart.kind === "percent" ? "Percentages stated in this section, on a 0–100% axis. Estimates remain estimates."
        : chart.kind === "sources" ? "Share of distinct linked pages by website, counted from this section. Counts do not measure source quality or independence."
        : chart.kind === "stages" ? "Arrows show reading order only, not a verified causal process."
        : "Lines connect the selected section to its own statements. They do not infer relationships between people or measure strength."}</p>
    </figcaption>
    {!chart.points.length ? <p className="rounded border border-line p-4 text-sm">No source material is available for a chart in this section.</p> : <>
      <div className="overflow-x-auto rounded-xl border border-line bg-black/25 p-3 sm:p-5">
        {numeric ? <BarGraph points={chart.points} percent={chart.kind === "percent"} onPick={setSelected} />
          : chart.kind === "sources" ? <SourceDonut points={chart.points} onPick={setSelected} />
          : <SectionGraph title={analysis.title} points={chart.points} process={chart.kind === "stages"} onPick={setSelected} />}
      </div>
      {item && <div aria-live="polite" className="rounded-lg border-l-4 border-[#cc5500] bg-black/20 p-4">
        <p className="text-xs font-semibold text-[#e6ad86]">SELECT A BAR, SLICE OR NODE TO INSPECT ITS SECTION TEXT</p>
        <p className="mt-2 whitespace-pre-wrap text-base leading-7 text-white/90">{item.context}</p>
      </div>}
      {!!analysis.caveats.length && <details className="text-sm text-fg-muted"><summary className="cursor-pointer">Uncertainty in this section</summary><ul className="mt-2 space-y-2">{analysis.caveats.map((c, i) => <li key={i}>{c}</li>)}</ul></details>}
    </>}
  </figure>;
}
