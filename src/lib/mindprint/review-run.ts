import type { EvidenceRecord, Mindprint } from "./types";
import { linkedInProfileSlug } from "./public-source-discovery";
import { eligibleEvidence, hasReportValue } from "./facts-only";

export function introsCandidate(m: Mindprint) {
  const p = m.subject,
    slug = linkedInProfileSlug(p.linkedinUrl ?? "");
  if (
    m.demo ||
    !slug ||
    !hasReportValue(p.name) ||
    !m.sources.some(
      (s) => linkedInProfileSlug(s.url ?? "") === slug && s.text.trim(),
    )
  )
    return null;
  const field = (s: string, n: number) =>
    hasReportValue(s) ? s.trim().slice(0, n) : undefined;
  return {
    full_name: field(p.name, 160),
    title: field(p.role, 200),
    company: field(p.company, 160),
    profile_url: "https://www.linkedin.com/in/" + slug,
  };
}

export function reviewRows(rows: EvidenceRecord[], question: string) {
  const terms = [
    ...new Set(question.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []),
  ];
  const rank = (e: EvidenceRecord) =>
    terms.filter((t) => e.rawExcerpt.toLowerCase().includes(t)).length;
  const sorted = rows
    .filter(
      (r) =>
        r.observationType !== "inferred" &&
        r.sourceId !== "src_owner_observations" &&
        r.rawExcerpt.trim().length >= 24,
    )
    .sort((a, b) => rank(b) - rank(a));
  const first = [...new Set(sorted.map((r) => r.sourceId))].map((id) =>
    sorted.find((r) => r.sourceId === id)!,
  );
  return [...new Set([...sorted.slice(0, 6), ...first, ...sorted])].slice(
    0,
    18,
  );
}

/** Use exactly the same saved-document evidence gate as reports and chat. */
export function verifiedReviewRows(mp: Mindprint, question: string): EvidenceRecord[] {
  if (mp.demo) return [];
  return reviewRows(eligibleEvidence(mp), question);
}
/** Validate the selected passages against the authorized saved profile, not client assertions.
 * A verified capture establishes provenance, not the truth of an AI interpretation.
 */
export function reviewPassagesMatch(mp: Mindprint, sourceIds: string[], passages: string[]): boolean {
  if (mp.demo || !passages.length || sourceIds.length !== passages.length) return false;
  const allowed = eligibleEvidence(mp).filter(e => e.sourceId !== "src_owner_observations" && e.rawExcerpt.trim().length >= 24);
  const keys = new Set(allowed.map(e => JSON.stringify([e.sourceId, e.rawExcerpt.slice(0, 650)])));
  const seen = new Set<string>();
  return passages.every((text, i) => {
    const key = JSON.stringify([sourceIds[i], text]);
    if (seen.has(key) || !keys.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const stages = ["Analyst", "Skeptic", "Strategist"] as const;
export type Stage = (typeof stages)[number];
export type Finding = {
  stage: Stage;
  statement: string;
  quote: string;
  index: number;
  question: string;
};
export function checkFindings(
  raw: string,
  stage: Stage,
  passages: string[],
): Finding[] {
  let data: unknown;
  try {
    data = JSON.parse(
      raw
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, "")
        .replace(/\x60{3}$/, ""),
    );
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.slice(0, 3).flatMap((item) => {
    if (
      !item ||
      !Number.isInteger(item.index) ||
      typeof item.quote !== "string" ||
      typeof item.statement !== "string" ||
      typeof item.question !== "string"
    )
      return [];
    const quote = item.quote.trim();
    if (
      quote.length < 24 ||
      !passages[item.index]?.includes(quote) ||
      !item.statement.trim() ||
      !item.question.trim()
    )
      return [];
    return [
      {
        stage,
        statement: item.statement.slice(0, 450),
        quote,
        index: item.index,
        question: item.question.slice(0, 220),
      },
    ];
  });
}
export type ReviewInput = {
  stage: Stage;
  objective: string;
  passages: string[];
  sourceIds: string[];
  prior: Finding[];
};
export async function runReview(
  objective: string,
  rows: EvidenceRecord[],
  signal: AbortSignal,
  request: (input: ReviewInput, signal: AbortSignal) => Promise<string>,
  show: (stage: Stage, items: Finding[]) => void,
) {
  const passages = rows.map((e) => e.rawExcerpt.slice(0, 650));
  if (!passages.length || !objective.trim())
    throw Error("Add a question and cited evidence first.");
  let prior: Finding[] = [];
  for (const stage of stages) {
    signal.throwIfAborted();
    show(stage, prior);
    const raw = await request(
      { stage, objective: objective.trim().slice(0, 480), passages, sourceIds: rows.map(e => e.sourceId), prior },
      signal,
    );
    signal.throwIfAborted();
    const items = checkFindings(raw, stage, passages);
    if (!items.length && !(stage === "Skeptic" && /^\s*\[\s*\]\s*$/.test(raw)))
      throw Error(
        stage +
          " returned no traceable finding. Stopped to avoid additional calls.",
      );
    prior = prior.concat(items);
    show(stage, prior);
  }
  return prior;
}
