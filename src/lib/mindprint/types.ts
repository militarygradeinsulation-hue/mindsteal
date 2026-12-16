import type { LinkedInConversationDraft } from "./linkedin-conversation";
import type { CouncilMemory } from "./council-memory";
import type { ResumeStudioState } from "./resume-studio";
import type { ProfileResumeVersion } from "./resume-library";
import type { ProfessionalDecisionCase } from "./decision-evidence-lab";
// MINDPRINT data model. Mirrors the planned database tables so the local
// demo store can be swapped for a real backend without changing the UI.

export type SourceType =
  | "linkedin_connector"
  | "linkedin_manual"
  | "linkedin_post"
  | "profile_export"
  | "company_bio"
  | "website"
  | "podcast_transcript"
  | "article"
  | "video_transcript"
  | "x_post"
  | "meeting_notes"
  | "meeting_transcript"
  | "enrichment";

export type ObservationType = "observed" | "user_provided" | "inferred";

export type EvidenceCategory =
  | "communication" | "decision" | "trust" | "risk" | "leadership" | "priorities"
  | "execution" | "strategic thinking" | "relationship style" | "language"
  | "attention" | "learning" | "change orientation" | "buying signals";

export const EVIDENCE_CATEGORIES: EvidenceCategory[] = [
  "communication", "decision", "trust", "risk", "leadership", "priorities", "execution",
  "strategic thinking", "relationship style", "language", "attention", "learning",
  "change orientation", "buying signals",
];

export type Goal =
  | "Sell" | "Recruit" | "Partner" | "Network" | "Negotiate" | "Interview"
  | "Prepare for Meeting" | "Understand";
export const GOALS: Goal[] = ["Sell", "Recruit", "Partner", "Network", "Negotiate", "Interview", "Prepare for Meeting", "Understand"];

export type Depth = "Quick Scan" | "Deep Scan" | "Full Intelligence";

export interface SourceDocument {
  id: string;
  type: SourceType;
  name: string;
  url?: string;
  date: string; // ISO
  text: string;
  observationType: ObservationType;
  reliability: number; // 0-1
  addedAfterMeeting?: boolean;
}

export interface EvidenceRecord {
  id: string;
  sourceId: string;
  sourceType: SourceType;
  sourceName: string;
  sourceUrl?: string;
  date: string;
  rawExcerpt: string;
  normalizedSignal: string;
  signals: string[];
  category: EvidenceCategory;
  weight: number;
  recencyWeight: number;
  confidence: number;
  observationType: ObservationType;
  sourceReliability: number;
  newSinceMeeting?: boolean;
  /** Normalized claim text so the same fact from different sources can be grouped. */
  claimKey?: string;
  /** How many independent sources support this claim (set by triangulation). */
  corroborationCount?: number;
  /** How many independent sources contradict this claim (set by triangulation). */
  conflictCount?: number;
  /** Emerging | Moderate | Strong | Very Strong (set by triangulation). */
  inferenceTier?: "Emerging" | "Moderate" | "Strong" | "Very Strong";
}

/** Company-market research is separate from evidence about a person's thinking. */
export interface CompetitorMatch {
  name: string;
  rationale: string;
  evidenceUrl: string;
  evidenceTitle: string;
  /** Publicly indexed home page, not a guessed domain. */
  websiteUrl?: string;
  /** Exact company page returned by public lookup, not a personal profile. */
  linkedInUrl?: string;
}
export interface CompetitiveLandscape {
  company: string;
  /** Employer site found in public results. */
  companyWebsiteUrl?: string;
  /** LinkedIn company page found in public results. */
  companyLinkedInUrl?: string;
  status: "complete" | "partial" | "unavailable" | "company_unresolved";
  researchedAt: string;
  competitors: CompetitorMatch[];
  sourceCount: number;
  note: string;
}

export interface Subject {
  name: string;
  headline: string;
  role: string;
  company: string;
  location?: string;
  linkedinUrl?: string;
  /** Portrait shown on profiles, library cards and report covers. Optional; legacy scans have neither field. */
  photoUrl?: string;
  photoSource?: "linkedin_public" | "uploaded";
}

export interface ScanSnapshot {
  id: string;
  date: string;
  headline: string;
  role: string;
  company: string;
  topics: string[];
  overall: number;
  evidenceCount: number;
  spectrum: Record<string, number>;
  language: Record<string, number>;
}

export type StakeholderRole = "Unassigned" | "Economic" | "Technical" | "Operator / User" | "Champion" | "Skeptic / Blocker";

import type { Dossier } from "./dossier";
import type { ResearchGraphResult } from "./scrapegraph-evidence";
export interface RequestedResearchFinding { title: string; url: string; excerpt: string; }
export interface RequestedResearch { question: string; searchedAt: string; findings: RequestedResearchFinding[]; status: "found" | "not_found"; }

/** Owner-edited résumé saved with the profile. Never part of a public share. */
export interface ResumeDraft {
  text: string;
  origin: "generated" | "records" | "imported";
  generatedAt?: string;
  updatedAt: string;
  editedAt?: string;
  checks: string[];
  refs: { sourceName: string; url?: string; detail: string }[];
}

export interface Mindprint {
  /** Résumé created from this Mindprint, then edited by the owner. */
  resumeDraft?: ResumeDraft;
  /** User-requested public research is kept separate from behavioral evidence. */
  requestedResearch?: RequestedResearch[];
  id: string;
  dossier?: Dossier;
  /** Additive, source-verified extraction preserved with this Mindprint. */
  researchGraph?: ResearchGraphResult;
  /** Research-backed company and competitor shortlist, never behavioral evidence. */
  competitiveLandscape?: CompetitiveLandscape;
  /** User-authorized professional decisions; never created from public personality inference. */
  decisionCases?: ProfessionalDecisionCase[];
  subject: Subject;
  goal: Goal;
  depth: Depth;
  sources: SourceDocument[];
  evidence: EvidenceRecord[];
  createdAt: string;
  updatedAt: string;
  demo: boolean;
  favorite: boolean;
  pinned: boolean;
  folder?: string;
  tags: string[];
  assignee?: string;
  stakeholderRole: StakeholderRole;
  stakeholderRoleSource?: "user" | "crm";
  snapshots: ScanSnapshot[];
  crmStatus: "not_synced" | "synced" | "pending";
  aboutMe?: string;
  /** Golden Reports deterministically linked to this person by exact identity/company evidence. */
  goldenReportIds?: string[];
  /** Reports manually attached to this profile, regardless of company. Private owner-vault data. */
  attachedGoldenReports?: CompanyGoldenReport[];
  /** Owner-logged outcomes of hypothesis predictions. Drives per-person updates and cross-profile calibration. */
  predictionOutcomes?: PredictionOutcome[];
  forecastTrials?: ForecastTrial[];
  /** Owner-logged learning loop: what was tried with this person, where, and how it went. Never evidence about them. */
  interactions?: Interaction[];
}

export type InteractionTool = "messages" | "prep" | "simulator" | "council" | "reply" | "voice" | "mirror" | "lab" | "rehearse" | "tide" | "campaign";
export type InteractionResult = "landed" | "missed" | "unclear";
export interface Interaction {
  id: string; at: string; tool: InteractionTool;
  /** tried: tested, not sent. sent: used with the person. outcome: what happened. */
  kind: "tried" | "sent" | "outcome";
  text: string; result?: InteractionResult;
  /** Hypotheses this line relied on, so a logged result can re-score them. */
  hypothesisKeys?: string[];
  /** Predicted interest change when it was tested (-20..20). */
  score?: number;
}
export interface ForecastTrial { key:string; test:string; stated:number; opened:string; closed?:string; result?:"confirmed"|"refuted"|"unclear" }
export interface PredictionOutcome {
  key: string; category: string; claim: string;
  /** Probability shown when the outcome was logged (0-100). */
  stated: number;
  result: "confirmed" | "refuted" | "unclear";
  at: string; note?: string;
}

export interface Note { id: string; mindprintId: string; author: string; text: string; createdAt: string; private: boolean; }
export interface Comment { id: string; mindprintId: string; author: string; text: string; createdAt: string; }
export interface AuditEvent { id: string; at: string; actor: string; action: string; target?: string; }
export interface QueueItem { id: string; input: string; status: "awaiting_content" | "queued" | "complete"; createdAt: string; mindprintId?: string; }
export interface Lens { id: string; name: string; description: string; weights: Record<string, number>; }
export interface Playbook { id: string; name: string; goal: Goal; body: string; }
export interface ReportVersion { id: string; mindprintId: string; version: number; createdAt: string; updatedAt?: string; overall: number; evidenceCount: number; format?: "quick" | "full" | "intel"; }
export interface Share { purpose?: "brain-code"; brainGrant?: { subject: string; sources: string[] }; token: string; mindprintId: string; createdAt: string; id?: string; reportId?: string; updatedAt?: string; expiresAt?: string; revokedAt?: string; }
export interface Integration { id: string; name: string; category: string; description: string; status: "not_connected" | "demo_connected"; lastSync?: string; }
export interface PrepReminder { id: string; mindprintId: string; title: string; at: string; }

export interface Settings {
  onboarded: boolean;
  useCase?: string;
  aboutMe: string;
  userName: string;
  workspace: string;
  role: "Owner" | "Admin" | "Analyst" | "Viewer";
  printMode: "dark" | "light";
}

export interface AppState {
  trailNotes?: import("./trail-notes").TrailNote[];
  linkedinDrafts?: LinkedInConversationDraft[];
  resumeStudio?: ResumeStudioState;
  /** Private, person-scoped versions. Each is an independent vault record. */
  profileResumes?: ProfileResumeVersion[];
  mindprints: Mindprint[];
  notes: Note[];
  comments: Comment[];
  audit: AuditEvent[];
  queue: QueueItem[];
  lenses: Lens[];
  playbooks: Playbook[];
  reports: ReportVersion[];
  shares: Share[];
  integrations: Integration[];
  reminders: PrepReminder[];
  memories: PersonMemory[];
  councilMemories: CouncilMemory[];
  relationships: Relationship[];
  companyWorkspaces: CompanyWorkspace[];
  folders: string[];
  settings: Settings;
}

/** A note distilled from a user↔assistant exchange about one person. Context, never fact about the person. */
export interface PersonMemory {
  id: string;
  mindprintId: string;
  at: string;
  ask: string;
  learned: string;
}


/** A user-entered link between saved people/companies. Never generated automatically. Endpoints are graph node ids ("p:<mindprintId>" or "c:<company>"). */
export type RelationType = "knows" | "introduced" | "collaborated" | "referred" | "partnered" | "other";
export interface Relationship {
  id: string;
  fromId: string;
  toId: string;
  type: RelationType;
  status: "confirmed" | "unverified";
  source?: string;
  date?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CompanyConsent = "pending" | "authorized" | "revoked";
export interface CompanyMember {
  id: string;
  name: string;
  role: string;
  membershipRole?: "owner" | "leader" | "team";
  department: string;
  mindprintId?: string;
  /** Owner-entered LinkedIn URL queued for scanning; no identity is inferred from it. */
  linkedinUrl?: string;
  reportsToMemberId?: string;
  responsibilities?: string;
  consentStatus: CompanyConsent;
  createdAt: string;
  updatedAt: string;
}
export interface CompanyAction {
  id: string;
  title: string;
  ownerMemberId?: string;
  status: "open" | "in_progress" | "done";
  note?: string;
  metric?: string;
  createdAt: string;
  updatedAt: string;
}
export interface CompanyWorkspace {
  id: string;
  name: string;
  industry?: string;
  website?: string;
  description?: string;
  leaderMemberId?: string;
  leaderMindprintId?: string;
  members: CompanyMember[];
  actions: CompanyAction[];
  relationships?: CompanyWorkflowLink[];
  goldenReports?: CompanyGoldenReport[];
  decisionLedger?: { id: string; title: string; rationale: string; evidenceNote: string; createdAt: string; outcomes: { id: string; measure: string; baseline: number; actual: number; unit: string; measuredAt: string }[] }[];
  createdAt: string;
  updatedAt: string;
  /** Tombstone prevents deletion being resurrected by an older device. */
  deletedAt?: string;
}

/** Scoped to one explicitly enrolled company. Not inferred from behavioral profiles. */
export interface CompanyWorkflowLink {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  type: "collaborates" | "handoff" | "reports_to";
  status: "confirmed" | "unverified";
  notes?: string;
  evidence?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/** Bounded fields extracted from an uploaded Golden Report. Raw files are never stored. */
export interface GoldenFinding { title: string; summary: string; confidence?: number; verified: boolean; evidence: string[]; recommendations: string[] }
export interface GoldenLeak { name: string; rootCause?: string; annualLow?: number; annualHigh?: number }
export interface CompanyGoldenReport {
  id: string;
  fileName: string;
  format: "json" | "txt" | "md" | "pdf";
  version: number;
  uploadedAt: string;
  companyName?: string;
  title: string;
  executiveSummary: string;
  findings: GoldenFinding[];
  leaks: GoldenLeak[];
  exposureLow?: number;
  exposureHigh?: number;
  /** Canonical Golden Report Library provenance. */
  sourceScanId?: string;
  sourceArchiveId?: string;
  sourceCompanyId?: string;
  sourceDomain?: string;
  sourceUrl?: string;
  sourceContactNames?: string[];
  sourceContactEmails?: string[];
  matchedMindprintIds?: string[];
  deletedAt?: string;
}
