import { randomBytes, createHash } from "node:crypto";
import { brainProfessionalProfile } from "./brain-code";
import { z } from "zod";
import type { AppState, Mindprint, ReportVersion } from "./types";
import { canonicalSourceUrl, isIdentityBoundSource, normalizedText } from "./facts-only";
import { reportFormat } from "./reports";
import { isPermanentHomepageReport } from "./homepage-showcase";

const tokenPattern = /^[A-Za-z0-9_-]{2,220}\.[A-Za-z0-9_-]{43}$/;
const safeId = z.string().min(1).max(140);
export type ReportViewEvent = { id: string; at: string; viewerKey: string };
export type ReportShare = {
  id: string; token: string; reportId: string; mindprintId: string;
  purpose?: "brain-code";
  brainGrant?: { subject: string; sources: string[] };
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

export function findShare(state: AppState, token: string, purpose?: "brain-code"): { share: ReportShare; report: ReportVersion; person: Mindprint } | null {
  if (!ownerFromShareToken(token)) return null;
  const share = shares(state).find(s => s.token === token && s.purpose === purpose);
  if (!share || !active(share)) return null;
  const report = state.reports.find(r => r.id === share.reportId && r.mindprintId === share.mindprintId);
  const person = state.mindprints.find(p => p.id === share.mindprintId && !p.demo);
  if (!report || reportFormat(report) !== "intel" || !person) return null;
  return { share, report, person };
}

/** Freeze the exact public source set the owner has authorized. A new scan,
 * replaced capture or changed identity requires a fresh share code. */
const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const subjectDigest=(p:Mindprint)=>digest([p.id,p.subject.name,p.subject.linkedinUrl??""]);
const sourceDigest=(s:Mindprint["sources"][number])=>digest([s.id,s.type,s.name,s.url,s.date,s.text,s.observationType,!!s.addedAfterMeeting]);
export function makeBrainGrant(person:Mindprint):NonNullable<ReportShare["brainGrant"]>{
  return {subject:subjectDigest(person),sources:brainProfessionalProfile(person,true).sources.map(sourceDigest)};
}
export function grantedBrainPerson(person:Mindprint,share:ReportShare):Mindprint|null{
  const grant=share.brainGrant;
  if(share.purpose!=="brain-code"||!grant||grant.subject!==subjectDigest(person)||!Array.isArray(grant.sources))return null;
  const approved=new Set(grant.sources);
  const profile=brainProfessionalProfile(person,true);
  const sources=profile.sources.filter(s=>approved.has(sourceDigest(s)));
  const ids=new Set(sources.map(s=>s.id));
  if(!sources.length)return null;
  return {...profile,sources,evidence:profile.evidence.filter(e=>ids.has(e.sourceId))};
}
/** Public shares do NOT return owner settings, private notes, workspaces, chat,
 * unrelated people, or internal decision cases. Meeting notes are not exported. */
export function publicSharePerson(person: Mindprint): Mindprint {
  const publicSources = person.sources.filter(s => s.observationType === "observed" && s.type !== "meeting_notes" && s.type !== "meeting_transcript");
  const sourceIds = new Set(publicSources.map(s => s.id));
  const publicProfile = { ...person, sources: publicSources };
  const publicFacts = (person.researchGraph?.facts ?? []).filter(f => publicSources.some(s => s.url && canonicalSourceUrl(s.url) === canonicalSourceUrl(f.sourceUrl) && isIdentityBoundSource(s, publicProfile) && normalizedText(s.text).includes(normalizedText(f.quote))));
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
    predictionOutcomes: [],
    interactions: [],
    resumeDraft: undefined,
    requestedResearch: undefined,
    competitiveLandscape: undefined,
    researchGraph: person.researchGraph && publicFacts.length ? { ...person.researchGraph, facts: publicFacts, pages: new Set(publicFacts.map(f => canonicalSourceUrl(f.sourceUrl))).size } : undefined,
    dossier: undefined,
    goldenReportIds: [],
    attachedGoldenReports: [],
    sources: person.sources.filter(s => sourceIds.has(s.id)),
    evidence: person.evidence.filter(e => sourceIds.has(e.sourceId)),
    snapshots: [],
  };
}



/** Only a selected Intel Report and its matching profile may be restored from
 * the current owner's browser when the full vault exceeds its save limit. */
export const MISSING_INTEL_REPORT = "Only saved Intel Reports can be shared.";
export type ShareSnapshot = { owner: string; report: ReportVersion; person: Mindprint };

export function addMissingShareReport(state: AppState, owner: string, reportId: string, snapshot?: ShareSnapshot): AppState {
  if (state.reports.some(r => r.id === reportId && reportFormat(r) === "intel" &&
      state.mindprints.some(p => p.id === r.mindprintId && !p.demo))) return state;
  if (!snapshot || snapshot.owner !== owner || snapshot.report.id !== reportId ||
      reportFormat(snapshot.report) !== "intel" || snapshot.person.demo !== false ||
      snapshot.report.mindprintId !== snapshot.person.id) throw new Error(MISSING_INTEL_REPORT);
  const priorReport = state.reports.find(r => r.id === reportId);
  const priorPerson = state.mindprints.find(p => p.id === snapshot.person.id);
  if ((priorReport && (priorReport.mindprintId !== snapshot.person.id || reportFormat(priorReport) !== "intel")) ||
      priorPerson?.demo) throw new Error(MISSING_INTEL_REPORT);
  return {
    ...state,
    reports: priorReport ? state.reports : [...state.reports, snapshot.report],
    mindprints: priorPerson ? state.mindprints : [...state.mindprints, snapshot.person],
  };
}
