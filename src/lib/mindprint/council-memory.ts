import type { Mindprint } from "./types";

export type CouncilMemoryKind = "decision" | "goal" | "idea" | "question";
export interface CouncilMemory {
  id: string;
  kind: CouncilMemoryKind;
  text: string;
  createdAt: string;
  updatedAt: string;
  /** Speaker is user, or model hypothesis. Never represent AI claims as verified evidence. */
  origin: "user" | "ai_hypothesis";
  deletedAt?: string;
}

const STOP = new Set("about after again also been before being could does from have into just more most only over same should some than that their them then there these this those through under very want were what when where which while with would your into".split(" "));
const words = (s: string): string[] => [...new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter(x => !STOP.has(x)))];
const bounded = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** No model inference/calls. Every claim is visibly attributed, not training. */
export function captureCouncilMemory(question: string, answer: string, now: string): CouncilMemory | null {
  const q = bounded(question, 240);
  if (!q) return null;
  const text = q.toLowerCase();
  const decision = /\b(decided|decision|going to|we will|we'll|chosen|choose|commit|approved|selected)\b/.test(text);
  const goal = /\b(goal|target|objective|need to|want to|trying to|plan to)\b/.test(text);
  const kind: CouncilMemoryKind = decision ? "decision" : goal ? "goal" : "question";
  // Capture user's actual words. Never silently distill model output into enduring facts.
  return {
    id: "cm_" + now.replace(/[^0-9]/g, "") + "_" + Math.random().toString(36).slice(2, 8),
    kind, text: q, origin: "user", createdAt: now, updatedAt: now,
  };
}

export function sanitizeCouncilMemories(input: unknown): CouncilMemory[] {
  if (!Array.isArray(input)) return [];
  const out: CouncilMemory[] = [];
  for (const r of input.slice(-150)) {
    if (!r || typeof r !== "object" || typeof r.id !== "string" || typeof r.text !== "string") continue;
    if (r.origin !== "user" && r.origin !== "ai_hypothesis") continue;
    if (!["decision", "goal", "idea", "question"].includes(r.kind)) continue;
    const val = bounded(r.text, 280);
    if (!val) continue;
    out.push({
      id: r.id.slice(0, 100), kind: r.kind, text: val, origin: r.origin,
      createdAt: typeof r.createdAt === "string" ? r.createdAt.slice(0, 35) : "",
      updatedAt: typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 35) : "",
      deletedAt: typeof r.deletedAt === "string" ? r.deletedAt.slice(0, 35) : undefined,
    });
  }
  return out.slice(-120);
}

export function addCouncilMemory(existing: CouncilMemory[], next: CouncilMemory): CouncilMemory[] {
  const key = (m: CouncilMemory) => m.text.toLowerCase();
  const filtered = sanitizeCouncilMemories(existing).filter(m => key(m) !== key(next));
  return [...filtered, next].slice(-120);
}

export function selectCouncilMemories(entries: readonly CouncilMemory[], question: string, count = 5): CouncilMemory[] {
  const terms = words(question);
  const index = new Set(terms);
  return [...sanitizeCouncilMemories(entries)].filter(m => !m.deletedAt).map((entry, i) => {
    const score = words(entry.text).filter(w => index.has(w)).length * 8 +
      (entry.kind === "decision" ? 3 : entry.kind === "goal" ? 2 : 0) +
      i / Math.max(1, entries.length);
    return { entry, score };
  }).sort((a,b) => b.score - a.score).slice(0, count).map(x => x.entry);
}

export interface CouncilEvidenceDigest {
  profileId: string; name: string; role: string; source: string; excerpt: string; sourceId: string; score: number;
}

/** Scan existing vault sources on demand instead of adding duplicate embeddings or AI summaries. */
export function retrieveCouncilEvidence(profiles: readonly Mindprint[], question: string, limit = 5): CouncilEvidenceDigest[] {
  const query = new Set(words(question));
  if (!query.size) return [];
  const rows: CouncilEvidenceDigest[] = [];
  for (const profile of profiles) {
    if (!profile || profile.demo || !profile.subject?.name || !Array.isArray(profile.evidence)) continue;
    const identity = [profile.subject.role, profile.subject.company, profile.subject.headline].join(" ");
    for (const ev of profile.evidence) {
      if (!ev || ev.observationType === "inferred" || !ev.rawExcerpt || !ev.sourceName) continue;
      const excerpt = bounded(ev.rawExcerpt, 300);
      const relevance = words(identity + " " + excerpt).filter(w => query.has(w)).length;
      if (relevance < 1) continue;
      rows.push({ profileId: profile.id, name: profile.subject.name.slice(0, 100),
        role: (profile.subject.role ?? "").slice(0, 100), source: ev.sourceName.slice(0, 100),
        sourceId: ev.id.slice(0, 80), excerpt, score: relevance });
    }
  }
  return rows.sort((a,b) => b.score - a.score).slice(0, limit);
}
