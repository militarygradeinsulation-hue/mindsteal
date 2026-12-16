import { templateId, type ResumeTemplateId } from "./resume-templates";
/**
 * Resume Style Studio. Extracted resume text is private, account-scoped vault data.
 * These are observed editing preferences, NOT assertions about a person's inner thoughts.
 */
export interface ResumeStylePair {
  id: string;
  beforeName: string;
  afterName: string;
  before: string;
  after: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
export interface ResumeStyleDraft {
  id: string;
  sourceName: string;
  templateId?: ResumeTemplateId;
  original: string;
  rewritten: string;
  changes: string[];
  checks: string[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  deletedAt?: string;
}
export interface ResumeStudioState {
  pairs: ResumeStylePair[];
  drafts: ResumeStyleDraft[];
}
export const EMPTY_RESUME_STUDIO: ResumeStudioState = { pairs: [], drafts: [] };
export const RESUME_STUDIO_LIMITS = {
  maxPairs: 12, maxDrafts: 15, maxCharacters: 24_000, maxFileBytes: 10 * 1024 * 1024,
  maxPages: 12,
} as const;

/** Starter observations from three user-provided before/after PDF examples.
 * No candidate names or individual resume contents belong in public source. */
export const EDITORIAL_BASELINE = [
  "Lead with a specific professional identity rather than a generic career objective.",
  "Start with a short, evidence-led professional summary tailored to the candidate's field.",
  "Group related skills by business function and relevance; avoid keyword dumping.",
  "Prioritize recent and relevant experience; condense repetitive older roles without erasing chronology.",
  "Use concise action-led bullets. Preserve defensible numbers and employer/title/date facts.",
  "Show personal projects as projects, not invented paid client work or employment.",
  "Use selected work or portfolio sections when credible work samples exist.",
  "Keep clean headings, consistent hierarchy, readable spacing and restrained accent color.",
  "Remove unsupported impact claims; never add tools, credentials, industries, clients, numbers or dates without evidence.",
  "If the example's after version goes beyond the before version, flag the addition for user verification.",
] as const;

const clip = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? v : new Date(0).toISOString();
function safePair(v: unknown): ResumeStylePair | null {
  if (!v || typeof v !== "object") return null;
  const x = v as Record<string, unknown>;
  if (typeof x.id !== "string" || !/^rs_[0-9a-z-]{8,55}$/i.test(x.id)) return null;
  if (!clip(x.before, 24000).trim() || !clip(x.after, 24000).trim()) return null;
  return { id: x.id, beforeName: clip(x.beforeName, 120), afterName: clip(x.afterName, 120),
    before: clip(x.before, 24000), after: clip(x.after, 24000), note: clip(x.note, 500),
    createdAt: date(x.createdAt), updatedAt: date(x.updatedAt),
    ...(typeof x.deletedAt === "string" ? { deletedAt: date(x.deletedAt) } : {}) };
}
function safeDraft(v: unknown): ResumeStyleDraft | null {
  if (!v || typeof v !== "object") return null;
  const x = v as Record<string, unknown>;
  if (typeof x.id !== "string" || !/^rd_[0-9a-z-]{8,55}$/i.test(x.id)) return null;
  if (typeof x.deletedAt !== "string" && (!clip(x.original, 24000).trim() || !clip(x.rewritten, 24000).trim())) return null;
  if (typeof x.deletedAt === "string") return { id:x.id, sourceName:"", original:"", rewritten:"", changes:[], checks:[], createdAt:date(x.createdAt), updatedAt:date(x.updatedAt), deletedAt:date(x.deletedAt) };
  return { id: x.id, templateId: templateId(x.templateId), sourceName: clip(x.sourceName, 120), original: clip(x.original, 24000),
    rewritten: clip(x.rewritten, 24000), changes: Array.isArray(x.changes) ? x.changes.slice(0, 12).map(y => clip(y, 250)) : [],
    checks: Array.isArray(x.checks) ? x.checks.slice(0, 20).map(y => clip(y, 350)) : [],
    createdAt: date(x.createdAt), updatedAt: date(x.updatedAt),
    ...(typeof x.approvedAt === "string" ? { approvedAt: date(x.approvedAt) } : {}),
    ...(typeof x.deletedAt === "string" ? { deletedAt: date(x.deletedAt) } : {}) };
}
export function sanitizeResumeStudio(raw: unknown): ResumeStudioState {
  if (!raw || typeof raw !== "object") return { pairs: [], drafts: [] };
  const x = raw as Record<string, unknown>;
  return {
    pairs: (Array.isArray(x.pairs) ? x.pairs : []).map(safePair).filter((v): v is ResumeStylePair => !!v).slice(-30),
    drafts: (Array.isArray(x.drafts) ? x.drafts : []).map(safeDraft).filter((v): v is ResumeStyleDraft => !!v).slice(-35),
  };
}
/** Merge cloud and local copies without resurrecting recently deleted entries. */
export function mergeResumeStudio(remote: unknown, local: unknown): ResumeStudioState {
  const a = sanitizeResumeStudio(remote), b = sanitizeResumeStudio(local);
  function merge<T extends { id: string; updatedAt: string; deletedAt?: string }>(older: T[], newer: T[], limit: number) {
    const map = new Map<string, T>();
    for (const item of [...older, ...newer]) {
      const old = map.get(item.id);
      if (!old || (!!item.deletedAt && !old.deletedAt) || (Boolean(item.deletedAt)===Boolean(old.deletedAt) && item.updatedAt >= old.updatedAt)) map.set(item.id, item);
    }
    return [...map.values()].sort((x, y) => x.updatedAt.localeCompare(y.updatedAt)).slice(-limit);
  }
  return { pairs: merge(a.pairs, b.pairs, 30), drafts: merge(a.drafts, b.drafts, 35) };
}
/** A deterministic red flag: AI added new measurable facts absent from the source. */
export function addedNumberWarnings(original: string, rewritten: string): string[] {
  const find = (s: string) => [...s.matchAll(/\b\d{1,4}(?:[,.]\d{3})*(?:\.\d+)?\s*%?\+?\b/g)].map(m => m[0].replace(/\s/g, ""));
  const source = new Set(find(original));
  return [...new Set(find(rewritten).filter(x => !source.has(x)))].slice(0, 12)
    .map(x => "New number or date " + x + " is not visible in the source. Verify before using.");
}
