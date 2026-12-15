// Intelligence Dashboard — Phase 1 + 2 + 3
//
// Wires together:
//   Phase 1: Confidence & triangulation (triangulate)
//   Phase 2: Cross-claim connections (buildConnections)
//   Phase 3: Emotion profiling (profileEmotions)
//
// Drop this into any route that has a Mindprint object (e.g. _app.mindprints.$id.tsx,
// reports.$id.tsx, or evidence routes).

import { useMemo } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import { triangulate, claimStats, type TriangulatedClaim } from "@/lib/mindprint/intelligence/triangulation";
import { buildConnections, type ConnectionGraph } from "@/lib/mindprint/intelligence/connections-engine";
import { profileEmotions, type EmotionProfile } from "@/lib/mindprint/intelligence/emotion-profile";
import { Panel, ConfidenceBadge, Stat } from "@/components/mp/kit";
import {
  ExternalLink, Link2, Shapes, Activity, ShieldAlert, Users, BarChart3, MessageCircle,
  Target, Brain, Flame, Clock, Zap,
} from "lucide-react";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";

const host = (u?: string) => {
  if (!u) return "source";
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; }
};

const tierColor = (tier: string) => {
  switch (tier) {
    case "Very Strong": return "text-primary-foreground bg-amber border-amber";
    case "Strong": return "text-amber border-amber/50";
    case "Moderate": return "text-gold-2 border-gold/40";
    case "Emerging": return "text-fg-muted border-line-strong";
    default: return "text-fg-muted border-line-strong";
  }
};

const emotionColor = (label: string) => {
  switch (label) {
    case "anger": return "text-red-400 border-red-400/20";
    case "fear": return "text-orange-400 border-orange-400/20";
    case "anxiety": return "text-amber-400 border-amber-400/20";
    case "skepticism": return "text-fg-muted border-line-strong";
    case "confidence": return "text-emerald-400 border-emerald-400/20";
    case "trust": return "text-emerald-400 border-emerald-400/20";
    case "joy": return "text-green-400 border-green-400/20";
    case "anticipation": return "text-cyan-400 border-cyan-400/20";
    default: return "text-fg-muted border-line-strong";
  }
};

function ConnectionEdge({ c }: { c: NonNullable<ConnectionGraph["connections"]>[number] }) {
  const typeLabel = {
    supports: "Supports",
    contradicts: "Contradicts",
    precedes: "Precedes",
    enables: "Enables",
    motivates: "Motivates",
  }[c.type];
  const TypeIcon = {
    supports: Link2,
    contradicts: ShieldAlert,
    precedes: Clock,
    enables: Zap,
    motivates: Flame,
  }[c.type];
  return (
    <article key={c.id} className="rounded-sm border border-line p-3 mb-2">
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <TypeIcon className="w-4 h-4 text-fg-muted" />
          <span className="text-xs font-mono uppercase tracking-wider text-fg-dim">{typeLabel}</span>
          <ConfidenceBadge score={c.confidence} compact />
        </div>
        <span className={`text-xs font-mono ${tierColor(c.strength >= 60 ? "Strong" : c.strength >= 40 ? "Moderate" : "Emerging")}`}>
          {c.strength}%
        </span>
      </div>
      <p className="text-sm font-medium mb-1">{c.fromClaim.slice(0, 60)}…</p>
      <p className="text-xs text-fg-muted">→ {c.toClaim.slice(0, 60)}…</p>
      <p className="mt-1 text-[11px] text-fg-dim italic">{c.rationale}</p>
      <div className="mt-2 flex gap-1 font-mono text-[9px] text-fg-dim">
        {c.evidenceIds.slice(0, 3).map((id) => (
          <span key={id} className="rounded-sm border border-line/30 px-1 py-0.5">{id.slice(-6)}</span>
        ))}
      </div>
    </article>
  );
}

function EmotionChip({ label, score }: { label: string; score: number }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${emotionColor(label)}`}>
      {label} <span className="opacity-80">{score}</span>
    </span>
  );
}

export function IntelligenceDashboard({ mp }: { mp: Mindprint }) {
  // Phase 1: Triangulation
  const claims = useMemo(() => triangulate(mp.evidence), [mp.evidence]);
  const stats = useMemo(() => claimStats(claims), [claims]);

  // Phase 2: Connections
  const graph = useMemo(() => buildConnections(claims), [claims]);

  // Phase 3: Emotion profiling
  const emotions = useMemo(() => profileEmotions(mp.id, mp.evidence, claims, 60), [mp.id, mp.evidence, claims]);

  return (
    <div className="space-y-6">
      {/* Header rollup */}
      <Panel eyebrow="Intelligence Dashboard · Phases 1–3" title="Confidence, Connections & Emotion">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <Stat label="Claims analyzed" value={stats.total} hint="Grouped by claim across all sources" />
          <Stat label="Avg confidence" value={`${stats.avgConfidence}%`} hint="Model confidence, not scientific measurement" />
          <Stat label="Corroboration" value={stats.totalCorroboration} hint="Independent supporting sources" />
          <Stat label="Conflicts" value={stats.totalConflicts > 0 ? <>{stats.totalConflicts} <span className="text-sm text-red-400">⚠ review</span></> : stats.totalConflicts} hint={stats.totalConflicts > 0 ? "Conflicting claims flagged for review" : "None detected"} />
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {Object.entries(stats.byTier).map(([tier, count]) => (
            <span key={tier} className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${tierColor(tier)}`}>
              {tier}: {count}
            </span>
          ))}
        </div>
      </Panel>

      {/* Phase 3: Emotion profile */}
      <Panel eyebrow="Phase 3 · Emotion & Tone" title="Emotional Profile">
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="ms-surface p-4">
            <div className="eyebrow mb-2">Dominant emotions</div>
            <div className="flex flex-wrap gap-2">
              {emotions.dominantEmotions.slice(0, 4).map((e) => (
                <EmotionChip key={e.label} label={e.label} score={e.score} />
              ))}
            </div>
          </div>
          <div className="ms-surface p-4">
            <div className="eyebrow mb-2">Volatility</div>
            <div className="text-3xl font-display">{emotions.volatility}%</div>
            <div className="mt-1 text-xs text-fg-dim">{emotions.volatility > 50 ? "High — tone swings" : emotions.volatility > 25 ? "Moderate" : "Stable"}</div>
          </div>
          <div className="ms-surface p-4">
            <div className="eyebrow mb-2">Excerpts tagged</div>
            <div className="text-3xl font-display">{emotions.excerpts.length}</div>
            <div className="mt-1 text-xs text-fg-dim">High-confidence only (≥60)</div>
          </div>
        </div>
        <div className="space-y-2">
          {emotions.keyInsights.map((insight, i) => (
            <div key={i} className="rounded-sm border border-line/30 bg-black/20 p-3 text-sm">
              <Brain className="w-4 h-4 mr-2 text-fg-muted" /> {insight}
            </div>
          ))}
        </div>
        <div className="mt-4">
          <div className="eyebrow mb-2">Tone arc (chronological)</div>
          <div className="h-24 overflow-x-auto pb-2 flex gap-2">
            {emotions.toneArc.slice(0, 12).map((point, i) => (
              <div key={i} className="flex flex-col items-center gap-1 w-16">
                <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10px] font-mono ${emotionColor(point.dominant)}`}>
                  {point.dominant.charAt(0).toUpperCase()}
                </div>
                <div className="text-[10px] text-fg-dim">{point.confidence}%</div>
                <div className="text-[9px] text-fg-dim truncate" title={point.date}>{point.date.slice(0, 7)}</div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* Phase 2: Connections */}
      <Panel eyebrow="Phase 2 · Cross-Claim Connections" title="How Claims Relate">
        <p className="text-sm text-fg-muted mb-4">
          Connections are inferred from shared vocabulary, temporal order, and causal language across claims.
          Strength = how tightly linked; Confidence = how sure we are the link exists.
        </p>
        <div className="grid gap-3">
          {graph.connections.slice(0, 8).map((c) => (
            <ConnectionEdge key={c.id} c={c} />
          ))}
          {graph.connections.length === 0 && (
            <p className="text-sm text-fg-muted">No strong cross-claim connections detected yet. Add more sources to surface relationships.</p>
          )}
          {graph.connections.length > 8 && (
            <p className="text-xs text-fg-dim mt-2">…and {graph.connections.length - 8} more connections.</p>
          )}
        </div>
        <div className="mt-4 grid gap-2">
          <div className="eyebrow">Clusters</div>
          <div className="flex flex-wrap gap-2">
            {graph.clusters.map((cl) => (
              <span key={cl.id} className="rounded-sm border border-line px-2 py-0.5 font-mono text-[10px] text-fg-dim">
                {cl.label} ({cl.claimKeys.length})
              </span>
            ))}
          </div>
        </div>
      </Panel>

      {/* Phase 1: Claim-by-claim table */}
      <Panel eyebrow="Phase 1 · Evidence Confidence" title="Claims by Confidence">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className="py-3 pr-4 text-[10px] uppercase tracking-wider text-fg-dim font-mono">Claim</th>
                <th className="py-3 text-[10px] uppercase tracking-wider text-fg-dim font-mono w-20">Confidence</th>
                <th className="py-3 text-[10px] uppercase tracking-wider text-fg-dim font-mono w-20">Corroboration</th>
                <th className="py-3 text-[10px] uppercase tracking-wider text-fg-dim font-mono w-20">Conflicts</th>
                <th className="py-3 text-[10px] uppercase tracking-wider text-fg-dim font-mono w-24">Sources</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/30">
              {claims.slice(0, 10).map((claim) => (
                <tr key={claim.claimKey} className="hover:bg-black/10 transition-colors">
                  <td className="py-3 pr-4">
                    <div className="text-sm font-medium mb-1">{claim.representativeExcerpt}</div>
                    <div className="text-[10px] text-fg-dim font-mono">{claim.claimKey}</div>
                  </td>
                  <td className="py-3">
                    <ConfidenceBadge score={claim.breakdown.score} />
                  </td>
                  <td className="py-3 font-mono text-xs">{claim.supporting.length}</td>
                  <td className={`py-3 font-mono text-xs ${claim.contradicting.length > 0 ? "text-red-400" : "text-fg-dim"}`}>
                    {claim.contradicting.length}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1">
                      {claim.sourceUrls.slice(0, 3).map((url) => (
                        <span key={url} className="rounded-sm border border-line/30 px-1.5 py-0.5 font-mono text-[9px] text-fg-dim hover:text-fg">{host(url)}</span>
                      ))}
                      {claim.sourceUrls.length > 3 && <span className="text-[9px] text-fg-dim">+{claim.sourceUrls.length - 3}</span>}
                    </div>
                  </td>
                </tr>
              ))}
              {claims.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-fg-dim">No claims extracted yet. Run a scan first.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {claims.length > 10 && (
          <p className="mt-2 text-xs text-fg-dim">Showing top 10 of {claims.length} claims.</p>
        )}
      </Panel>
    </div>
  );
}

export type { TriangulatedClaim, ConnectionGraph, EmotionProfile };
