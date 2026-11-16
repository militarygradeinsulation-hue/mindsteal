import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { AppState, Mindprint, ReportVersion } from "./types";
import { reportFormat } from "./reports";
import { isPermanentHomepageReport } from "./homepage-showcase";

const tokenPattern = /^[A-Za-z0-9_-]{2,220}\.[A-Za-z0-9_-]{43}$/;
const safeId = z.string().min(1).max(140);
export type ReportViewEvent = { id: string; at: string; viewerKey: string };
export type ReportShare = {
  id: string; token: string; reportId: string; mindprintId: string;
  createdAt: string; updatedAt: string; expiresAt: string; revokedAt?: string;
  viewCount?: number; lastViewedAt?: string; viewedReadAt?: string; viewEvents?: ReportViewEvent[];
};
export function makeReportShareToken(owner: string): string {
  return Buffer.from(owner).toString("base64url") + "." + randomBytes(32).toString("base64url");
}
export function ownerFromShareToken(token: string): string | null {
  if (!tokenPattern.test(token)) return null;
  try {
    const owner = Buffer.from(token.split(".")[0], "base64url").toString("utf8");
    return owner && owner.length <= 120 && Array.from(owner).every(c => c.charCodeAt(0) >= 32) ? owner : null;
  } catch { return null; }
}
const active = (s: ReportShare) => !s.revokedAt && (isPermanentHomepageReport(s.token) || Date.parse(s.expiresAt) > Date.now());
export const asState = (raw: unknown): AppState | null =>
  raw && typeof raw === "object" && !Array.isArray(raw) && "reports" in raw && "mindprints" in raw
    ? raw as AppState : null;
export const shares = (state: AppState): ReportShare[] => Array.isArray(state.shares)
  ? state.shares.filter((s): s is ReportShare => typeof s?.token === "string" && "reportId" in s &&
    typeof s.reportId === "string" && "expiresAt" in s && typeof s.expiresAt === "string") as ReportShare[]
  : [];

export function findShare(state: AppState, token: string): { share: ReportShare; report: ReportVersion; person: Mindprint } | null {
  if (!ownerFromShareToken(token)) return null;
  const share = shares(state).find(s => s.token === token);
  if (!share || !active(share)) return null;
  const report = state.reports.find(r => r.id === share.reportId && r.mindprintId === share.mindprintId);
  const person = state.mindprints.find(p => p.id === share.mindprintId && !p.demo);
  if (!report || reportFormat(report) !== "intel" || !person) return null;
  return { share, report, person };
}

/** Public shares do NOT return owner settings, private notes, workspaces, chat,
 * unrelated people, or internal decision cases. Meeting notes are not exported. */
export function publicSharePerson(person: Mindprint): Mindprint {
  const sourceIds = new Set(person.sources
    .filter(s => s.type !== "meeting_notes" && s.type !== "meeting_transcript")
    .map(s => s.id));
  return {
    ...person,
    aboutMe: undefined,
    assignee: undefined,
    folder: undefined,
    tags: [],
    favorite: false,
    pinned: false,
    crmStatus: "not_synced",
    stakeholderRole: "Unassigned",
    stakeholderRoleSource: undefined,
    decisionCases: [],
    dossier: undefined,
    goldenReportIds: [],
    attachedGoldenReports: [],
    sources: person.sources.filter(s => sourceIds.has(s.id)),
    evidence: person.evidence.filter(e => sourceIds.has(e.sourceId)),
    snapshots: [],
  };
}

