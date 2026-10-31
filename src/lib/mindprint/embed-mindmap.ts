import type { AutofillResult } from "./autofill.functions";
import { buildModel, type Claim, type Model } from "./model";
import { fromEnrichment } from "./public-report";
import { normalizeLinkedIn } from "./public-report";
import { hydrateSavedState } from "./state-persistence";
import type { AppState, Mindprint } from "./types";

export type QuickMindmapNode = {
  id: string;
  label: string;
  detail: string;
  evidenceCount: number;
  source: string | null;
  sourceUrl: string | null;
};
export type QuickMindmap = {
  id: string;
  name: string;
  role: string;
  company: string;
  sources: number;
  signals: number;
  confidence: string;
  coverage: "evidence" | "limited";
  nodes: QuickMindmapNode[];
  saved: boolean;
  existed: boolean;
};

function node(id: string, label: string, candidate: Claim | undefined): QuickMindmapNode {
  const first = candidate?.evidence?.[0];
  if (!first) return {
    id, label, detail: "Not enough attributed material to establish a pattern.",
    evidenceCount: 0, source: null, sourceUrl: null,
  };
  return {
    id, label, detail: candidate.statement.slice(0, 260),
    evidenceCount: candidate.evidence.length,
    source: first.sourceName.slice(0, 120),
    sourceUrl: first.sourceUrl?.startsWith("https://") ? first.sourceUrl.slice(0, 500) : null,
  };
}

function supported(claims: Claim[]) {
  return claims.filter(c => c.evidence.length > 0)
    .sort((a, b) => b.evidence.length - a.evidence.length)[0];
}

/** A small descriptive mindmap. No clinical personality scores or fabricated claims. */
export function buildQuickMindmap(mp: Mindprint, saved: boolean, existed = false): QuickMindmap {
  const m: Model = buildModel(mp);
  return {
    id: mp.id,
    name: mp.subject.name,
    role: mp.subject.role,
    company: mp.subject.company,
    sources: mp.sources.length,
    signals: m.evidenceCount,
    confidence: m.evidenceCount ? m.overall.label : "Insufficient evidence",
    coverage: m.evidenceCount ? "evidence" : "limited",
    saved,
    existed,
    nodes: [
      node("communication", "Communication", supported(m.spectrum.map(d => d.claim))),
      node("thinking", "Thinking", supported(m.thinking.map(d => d.claim))),
      node("decisions", "Decisions", supported(m.decisionTraits.map(d => d.claim))),
      node("trust", "Trust", supported(m.trust.map(d => d.claim))),
      node("priorities", "Priorities", supported(m.priorities)),
      node("leadership", "Leadership", supported(m.leadership.map(d => d.claim))),
    ],
  };
}

/** Distinct public visitor imports never overwrite edits, notes, or prior reports. */
export function makeEmbedMindprint(
  profileUrl: string, data: AutofillResult, at: string, id: string,
): Mindprint {
  const mp = fromEnrichment(profileUrl, data, at);
  return {
    ...mp,
    id,
    depth: "Quick Scan",
    folder: "Website submissions",
    tags: ["website-embed", "needs-review"],
    demo: false,
    sources: mp.sources.map((s, i) => ({ ...s, id: id + "_src_" + i })),
    evidence: [],
  };
}

export function completeEmbedMindprint(mp: Mindprint): Mindprint {
  // Regenerate evidence after new source IDs are assigned so source links are valid.
  // Reusing the existing extraction pipeline preserves model provenance.
  return { ...mp, evidence: extractSavedEvidence(mp) };
}

function extractSavedEvidence(mp: Mindprint) {
  // Imported lazily through this module's normal dependency tree.
  return extractEvidence(mp.sources);
}
import { extractEvidence } from "./extract";

export function mergeEmbedSubmission(state: unknown, newPerson: Mindprint, at: string): {
  state: AppState; id: string; created: boolean;
} {
  const data = hydrateSavedState(state);
  const target = normalizeLinkedIn(newPerson.subject.linkedinUrl ?? "");
  const existing = target ? data.mindprints.find(p =>
    normalizeLinkedIn(p.subject.linkedinUrl ?? "") === target) : undefined;
  if (existing) return { state: data, id: existing.id, created: false };
  return {
    state: {
      ...data,
      mindprints: [newPerson, ...data.mindprints],
      folders: data.folders.includes("Website submissions") ? data.folders : [...data.folders, "Website submissions"],
      audit: [
        { id: "a_embed_" + newPerson.id, at, actor: "Website embed", action: "Imported consented professional scan", target: newPerson.subject.name },
        ...data.audit,
      ].slice(0, 300),
    },
    id: newPerson.id,
    created: true,
  };
}
