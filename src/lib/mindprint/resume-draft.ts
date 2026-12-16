import type { ResumeDraft } from "./types";
import { sanitizeResumeAppearance } from "./resume-layouts";

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const arr = (v: unknown, n: number): unknown[] => (Array.isArray(v) ? v.slice(0, n) : []);

/** Saved drafts are owner data; validate them like any persisted input. */
export function sanitizeResumeDraft(v: unknown): ResumeDraft | undefined {
  if (!v || typeof v !== "object") return undefined;
  const x = v as Record<string, unknown>;
  const text = typeof x.text === "string" ? x.text.slice(0, 30000) : "";
  const at = (d: unknown) => (typeof d === "string" && Number.isFinite(Date.parse(d)) ? d : undefined);
  if (!text.trim() || !at(x.updatedAt)) return undefined;
  return {
    text,
    ...(x.appearance ? { appearance: sanitizeResumeAppearance(x.appearance) } : {}),
    origin: x.origin === "generated" ? "generated" : "records",
    generatedAt: at(x.generatedAt),
    updatedAt: at(x.updatedAt)!,
    editedAt: at(x.editedAt),
    checks: arr(x.checks, 14).map((c) => str(c, 240)).filter(Boolean),
    refs: arr(x.refs, 20).flatMap((r) => {
      const y = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
      const sourceName = str(y.sourceName, 160);
      const url = str(y.url, 500);
      return sourceName ? [{ sourceName, url: /^https?:\/\//i.test(url) ? url : undefined, detail: str(y.detail, 300) }] : [];
    }),
  };
}
