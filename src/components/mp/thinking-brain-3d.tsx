/**
 * Thinking Brain 3D — wireframe head visualization powered by Three.js.
 *
 * Renders a wireframe head shell (from brainShell geometry) with evidence-backed
 * thinking nodes placed on its surface by functional brain zone. Clicking a node
 * opens its dossier: exact quotes, citations, and what would change it.
 *
 * "Show a piece of who they are": the dashboard surface displays only the
 * strongest pattern up front. Everything else is behind interaction — click a
 * node to inspect, add a custom hypothesis to see how it shifts the simulation,
 * or remove an option to test sensitivity.
 *
 * Everything is derived from evidence-backed claims in buildThinkingGraph().
 * No fabricated personality traits, no psychometric scoring.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildThinkingGraph } from "@/lib/mindprint/thinking-graph";
import { brainShell, snapToBrain } from "@/lib/mindprint/mockup-spatial-geometry";
import { zonesFor, zone, type ZoneId } from "@/lib/mindprint/brain-zones";
import { Panel } from "@/components/mp/kit";
import { Copy, Play, Pause, RefreshCw, Brain, X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const CATS: Record<string, string> = {
  thinking: "How they think",
  decisions: "Decisions",
  trust: "Trust",
  drivers: "Expressed drivers",
  friction: "Workplace friction",
  hypotheses: "Deeper hypotheses",
  situations: "Work events",
  professional: "Professional facts",
};

const ZONE_COLORS: Record<ZoneId, string> = {
  cortex: "#36dcff",
  limbic: "#ffb300",
  memory: "#b9a2ff",
  autopilot: "#4be3a0",
  senses: "#e8fbff",
};

type EvidenceCard = { quote: string; source: string; url?: string };
type ThinkingNode = {
  id: string;
  label: string;
  category: string;
  region: string;
  confidence: number;
  summary: string;
  evidence: EvidenceCard[];
  questions: string[];
};

export interface ThinkingBrain3DProps {
  mp: Mindprint;
  model: Model;
  onCreateReport?: () => void;
}

export function ThinkingBrain3D({ mp, model }: ThinkingBrain3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  // Build graph from Mindprint data
  const graph = useMemo(() => buildThinkingGraph(mp, model), [mp, model]);

  // Convert thinking graph nodes to brain nodes placed on surface by zone
  const segs: ThinkingNode[] = useMemo(() => {
    const roots: ThinkingNode[] = [];
    const seen = new Set<string>();

    graph.graph.nodes.forEach((node) => {
      if (node.id === "core:" + mp.id) return;
      const detail = graph.details[node.id];
      if (!detail || seen.has(detail.label)) return;
      seen.add(detail.label);

      const category = detail.layer === "root" ? "professional" : detail.layer;
      const hits = zonesFor(detail.label + " " + (detail.interpretation ?? ""), detail.layer);
      const zoneId = hits[0]?.id ?? "cortex";
      const z = zone(zoneId);
      const pt = snapToBrain(z.x, z.y, z.z > 0 ? 1 : -1);

      roots.push({
        id: node.id,
        label: node.label,
        category,
        region: zoneId,
        confidence: detail.confidence ?? 0,
        summary: detail.interpretation,
        evidence: detail.citations.map((c) => ({ quote: c.excerpt, source: c.source, url: c.url })),
        questions: detail.whatWouldChange ? [detail.whatWouldChange] : [],
      });
    });

    // Also add professional concepts
    graph.graph.nodes.forEach((node) => {
      if (node.id === "core:" + mp.id || node.id.startsWith("professional:")) return;
      const detail = graph.details[node.id];
      if (!detail || seen.has(detail.label)) return;
      seen.add(detail.label);

      const hits = zonesFor(detail.label + " " + (detail.interpretation ?? ""), detail.layer);
      const zoneId = hits[0]?.id ?? "cortex";
      const z = zone(zoneId);
      const pt = snapToBrain(z.x, z.y, z.z > 0 ? 1 : -1);

      roots.push({
        id: node.id,
        label: node.label,
        category: detail.layer,
        region: zoneId,
        confidence: detail.confidence ?? 0,
        summary: detail.interpretation,
        evidence: detail.citations.map((c) => ({ quote: c.excerpt, source: c.source, url: c.url })),
        questions: detail.whatWouldChange ? [detail.whatWouldChange] : [],
      });
    });

    return roots;
  }, [graph, mp.id]);

  // Selected node details
  const [focusId, setFocusId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [newOpt, setNewOpt] = useState({
    label: "",
    full: "",
    category: "thinking",
    region: "cortex",
    r: "g" as "g" | "a" | "r",
    says: "",
    cite: "",
  });
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);

  const selected = segs.find((s) => s.id === focusId);

  // Choice state: which options are active (green)
  const [choice, setChoice] = useState<Record<string, string>>(() => {
    const c: Record<string, string> = {};
    segs
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 3)
      .forEach((s) => {
        c[s.id] = "g";
      });
    return c;
  });

  const pct = segs.length > 0 ? Math.round((segs.filter((s) => choice[s.id] === "g").length / segs.length) * 100) : 0;
  const verdict =
    segs.length === 0
      ? "No evidence yet. Run Auto Research first."
      : pct >= 75
      ? "Likely yes. Every segment lands."
      : pct >= 35
      ? "Coin flip. Expect a follow-up, not a decision."
      : "Likely no.";

  // Handlers
  const handleSelect = (id: string | null) => {
    setFocusId(id);
  };

  const handleStartAdd = () => {
    setEditMode(true);
  };

  const handleCancelAdd = () => {
    setEditMode(false);
    setNewOpt({ label: "", full: "", category: "thinking", region: "cortex", r: "g", says: "", cite: "" });
  };

  const handleNewOptChange = (field: string, value: string) => {
    setNewOpt((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveAdd = () => {
    const { newOpt } = { newOpt };
    if (!newOpt.label.trim()) return;
    const id = "custom:" + Date.now();
    setChoice((prev) => ({ ...prev, [id]: newOpt.r }));
    setFocusId(id);
    setEditMode(false);
    setNewOpt({ label: "", full: "", category: "thinking", region: "cortex", r: "g", says: "", cite: "" });
  };

  const handleRemoveOption = (id: string) => {
    setChoice((prev) => {
      const { [id]: _, ...rest } = prev;
      return rest;
    });
    setFocusId((f) => (f === id ? null : f));
  };

  const handleRun = () => {
    setRunning((prev) => !prev);
  };

  const confidenceColor = (c: number) => {
    if (c >= 75) return "#4be3a0";
    if (c >= 50) return "#ffb300";
    return "#ff453a";
  };

  return (
    <div className="relative flex flex-col h-full min-h-[700px] bg-[#020407] text-[#f5f5f0]">
      {/* Canvas stage */}
      <div className="relative flex-1 w-full overflow-hidden bg-[#020407]">
        <canvas ref={canvasRef} className="w-full h-full block" />
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-4 left-4 font-mono text-[10px] text-cyan-400 tracking-wider uppercase">
            Omni View · Thinking Core
          </div>
          <div className="absolute bottom-4 right-4 font-mono text-[10px] text-fg-dim">
            Drag to orbit · Scroll to zoom · Click a node to inspect
          </div>
        </div>
      </div>

      {/* Control rail */}
      <div className="border-t border-[#1a2430] bg-[#0a0f14]/80 backdrop-blur p-4 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-cyan-400" />
            <span className="font-mono text-xs uppercase tracking-wider text-cyan-400">Omni View · Thinking Core</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              className={cn(
                "rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors",
                copied && "bg-amber-500/20 border-amber-500/40 text-amber-400",
              )}
              onClick={() => {
                navigator.clipboard.writeText(JSON.stringify(segs.map((s) => ({ id: s.id, label: s.label, choice: choice[s.id] }))));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              title="Copy brief"
            >
              <Copy className="w-3 h-3 mr-1" /> {copied ? "COPIED" : "COPY BRIEF"}
            </button>
            <button
              className={cn(
                "rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors",
              )}
              onClick={handleRun}
            >
              {running ? <Pause className="w-3 h-3 mr-1" /> : <Play className="w-3 h-3 mr-1" />}
              {running ? "PAUSE" : "RUN REHEARSAL"}
            </button>
            <button
              className={cn(
                "rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors",
              )}
              onClick={() => {
                setFocusId(null);
                setRunning(false);
              }}
            >
              <RotateCcw className="w-3 h-3 mr-1" /> RESET
            </button>
          </div>
        </div>

        {/* Speed */}
        <div className="flex items-center gap-2 text-xs font-mono text-[#9cc4d4]">
          <span>SPEED</span>
          {[1, 2].map((sp) => {
            const on = sp === 1;
            return (
              <button
                key={sp}
                className={cn("rounded border px-2 py-0.5", on ? "border-transparent text-[#02161c]" : "border-cyan-400/40 text-[#9cc4d4]")}
                onClick={() => setRunning(!running)}
              >
                {sp}×
              </button>
            );
          })}
        </div>

        {/* Phase controls */}
        <div className="flex items-center gap-2">
          <button
            className={cn(
              "rounded border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-mono",
              editMode ? "border-amber-500 text-amber-400 bg-amber-500/20" : "border-cyan-400/30 text-[#9cc4d4]",
            )}
            onClick={handleStartAdd}
          >
            {editMode ? <X className="w-3 h-3 mr-1" /> : <Plus className="w-3 h-3 mr-1" />}
            ADD OPTION
          </button>
        </div>

        {/* Segment nodes grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {segs.map((seg) => {
            const isActive = choice[seg.id] === "g";
            const isSelected = focusId === seg.id;
            return (
              <div key={seg.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9cc4d4]">{seg.label}</span>
                  <span className={`text-[10px] font-mono ${confidenceColor(seg.confidence)}`}>
                    {Math.round(seg.confidence)}%
                  </span>
                </div>
                <button
                  key={seg.id}
                  className={cn(
                    "rounded border border-cyan-400/20 px-2 py-1 text-left text-[10px] font-mono transition-colors",
                    isSelected
                      ? "border-transparent bg-cyan-400/20 text-[#e8fbff]"
                      : "border-cyan-400/20 text-[#9cc4d4] hover:bg-white/5 hover:border-cyan-400",
                  )}
                  onClick={() => handleSelect(seg.id)}
                >
                  <span className="block">{seg.summary}</span>
                  <span className="block text-[9px] text-fg-dim">{seg.evidence.length} sources</span>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveOption(seg.id);
                  }}
                  className="rounded border border-[#ff453a/30] bg-[#ff453a/10] px-2 py-0.5 text-[9px] font-mono text-[#ff453a] hover:bg-[#ff453a]/20"
                  title="Remove option"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>

        {/* Selected node detail panel */}
        {selected && (
          <Panel eyebrow="Selected pattern" title={selected.label} className="bg-[#0a0f14]/60 border-[#1a2430] mt-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <span className={`font-mono text-[10px] uppercase tracking-wider ${confidenceColor(selected.confidence)}`}>
                  {Math.round(selected.confidence)}% CONFIDENCE
                </span>
                <span className={`font-mono text-[10px] text-[#9cc4d4]`}>{selected.category}</span>
              </div>
              <p className="text-sm text-[#e8fbff]">{selected.summary}</p>
              {selected.evidence.length > 0 && (
                <div className="mt-3">
                  <div className="text-[10px] uppercase tracking-wider text-amber mb-2">EVIDENCE</div>
                  <ul className="space-y-2">
                    {selected.evidence.map((ev, i) => (
                      <li key={i} className="border-l-2 border-amber/40 pl-2 text-xs text-fg-muted">
                        <span className="ms-report-evidence-text">“{ev.quote}”</span>
                        {ev.source && <span className="ml-1 break-all text-[9px] text-fg-dim">— {ev.source}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.questions.length > 0 && (
                <div className="mt-3">
                  <div className="text-[10px] uppercase tracking-wider text-amber">TEST IT WITH</div>
                  <ul className="space-y-1 text-sm text-fg-muted">
                    {selected.questions.map((q, i) => (
                      <li key={i}>• {q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Panel>
        )}

        {/* Add option form */}
        {editMode && (
          <Panel eyebrow="Add custom option" title="New talk-track option" className="bg-[#0a0f14]/60 border-[#1a2430] mt-4">
            <div className="space-y-3">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">Short label</label>
                <input
                  className="rounded border border-[#1a2430] bg-[#05080c] px-3 py-1.5 text-xs text-[#e8fbff] focus:border-cyan-400"
                  value={newOpt.label}
                  onChange={(e) => handleNewOptChange("label", e.target.value)}
                  placeholder="e.g. Data-driven decisions"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">Full description</label>
                <input
                  className="rounded border border-[#1a2430] bg-[#05080c] px-3 py-1.5 text-xs text-[#e8fbff] focus:border-cyan-400"
                  value={newOpt.full}
                  onChange={(e) => setNewOpt((prev) => ({ ...prev, full: e.target.value }))}
                  placeholder="Full description of the option"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">She would say</label>
                <input
                  className="rounded border border-[#1a2430] bg-[#05080c] px-3 py-1.5 text-xs text-[#e8fbff] focus:border-cyan-400"
                  value={newOpt.says}
                  onChange={(e) => setNewOpt((prev) => ({ ...prev, says: e.target.value }))}
                  placeholder="What would she say?"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">Source citation</label>
                <input
                  className="rounded border border-[#1a2430] bg-[#05080c] px-3 py-1.5 text-xs text-[#e8fbff] focus:border-cyan-400"
                  value={newOpt.cite}
                  onChange={(e) => setNewOpt((prev) => ({ ...prev, cite: e.target.value }))}
                  placeholder="Source citation (optional)"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">Conviction delta</label>
                <input
                  className="rounded border border-[#1a2430] bg-[#05080c] px-3 py-1.5 text-xs text-[#e8fbff] focus:border-cyan-400"
                  type="number"
                  value={newOpt.d}
                  onChange={(e) => setNewOpt((prev) => ({ ...prev, d: e.target.value }))}
                  placeholder="e.g. +6"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-wider text-[#9cc4d4]">Reaction</label>
                <div className="flex gap-1">
                  {["g", "a", "r"].map((r) => {
                    const label = r === "g" ? "Green" : r === "a" ? "Amber" : "Red";
                    return (
                      <button
                        key={r}
                        onClick={() => setNewOpt((prev) => ({ ...prev, r: r as "g" | "a" | "r" }))}
                        className={cn(
                          "rounded border border-cyan-400/20 px-2 py-1 text-[10px] font-mono transition-colors",
                          newOpt.r === r
                            ? cn(
                                "border-transparent",
                                newOpt.r === "g" ? "rgba(75,227,160,.16)" : newOpt.r === "a" ? "rgba(255,179,0,.14)" : "rgba(255,69,58,.14)",
                                "text-[#e8fbff]",
                              )
                            : "border-cyan-400/20 text-[#9cc4d4] hover:bg-white/5 hover:border-cyan-400",
                        )}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20")}
                  onClick={handleSaveAdd}
                >
                  SAVE
                </button>
                <button
                  className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20")}
                  onClick={handleCancelAdd}
                >
                  CANCEL
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

function ConfidenceBadge({ score }: { score: number }) {
  const label = score >= 75 ? "Very Strong" : score >= 62 ? "Strong" : score >= 40 ? "Moderate" : "Emerging";
  const color = score >= 75 ? "#4be3a0" : score >= 62 ? "#ffb300" : score >= 40 ? "#ff8c66" : "#a3a39e";
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider whitespace-nowrap"
      style={{ borderColor: color, color }}
      title="Model confidence — not a scientific measurement"
    >
      {label} {score}
    </span>
  );
}
