import { parseBrainCode } from "./brain-code";
import type { PrivateMindAccess } from "./signal-capture";
import type { BrainCodeReport } from "./brain-code-report";

/** Website codes have an opaque 128-bit lookup key. They are not private vault identifiers. */
export function websiteBrainCode(formula: string, key: string): string {
  if (!/^[a-f0-9]{32}$/.test(key) || !parseBrainCode("HIF1[" + formula + "]:0000000000000000")) {
    throw new Error("Invalid website Brain Code");
  }
  return "HIF2[" + formula + "]:" + key;
}
export function parseWebsiteBrainCode(input: string): { key: string; formula: string } | null {
  const match = /^HIF2\[([^\]]{1,32})\]:([a-f0-9]{32})$/i.exec(input.trim());
  if (!match) return null;
  const parsed = parseBrainCode("HIF1[" + match[1] + "]:0000000000000000");
  return parsed ? { key: match[2].toLowerCase(), formula: parsed.formula } : null;
}
export function websiteReport(report: BrainCodeReport, key: string): BrainCodeReport {
  return {
    ...report,
    shared: true,
    scope: "Approved professional information published for Brain Code lookup",
    signature: { ...report.signature, key, code: websiteBrainCode(report.signature.formula, key) },
  };
}
export type WebsiteBrainState = {
  schema: "mindprint.website-brain/v2";
  key: string;
  published: boolean;
  report: BrainCodeReport;
  /** Never returned by public lookup. */
  grant?: { owner: string; profileId: string; profileUpdatedAt: string };
  approvedAt?: string;
  /** Account-only code metadata; never serialized into the report. */
  privateAccess?: PrivateMindAccess;
  signalCapture?: { followUpConsent:boolean };
};
export function readWebsiteBrainState(value: unknown, key: string): WebsiteBrainState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Partial<WebsiteBrainState>;
  if (row.schema !== "mindprint.website-brain/v2" || row.key !== key || typeof row.published !== "boolean" ||
      !row.report || row.report.signature?.key !== key ||
      parseWebsiteBrainCode(row.report.signature.code)?.key !== key ||
      row.report.shared !== true || !Array.isArray(row.report.evidence) || !Array.isArray(row.report.sources)) return null;
  return row as WebsiteBrainState;
}
export function approvedWebsiteReport(state: WebsiteBrainState | null): BrainCodeReport | null {
  return state?.published ? state.report : null;
}
