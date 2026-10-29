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
}

export interface Subject {
  name: string;
  headline: string;
  role: string;
  company: string;
  location?: string;
  linkedinUrl?: string;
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
export interface Mindprint {
  id: string;
  dossier?: Dossier;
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
}

export interface Note { id: string; mindprintId: string; author: string; text: string; createdAt: string; private: boolean; }
export interface Comment { id: string; mindprintId: string; author: string; text: string; createdAt: string; }
export interface AuditEvent { id: string; at: string; actor: string; action: string; target?: string; }
export interface QueueItem { id: string; input: string; status: "awaiting_content" | "queued" | "complete"; createdAt: string; mindprintId?: string; }
export interface Lens { id: string; name: string; description: string; weights: Record<string, number>; }
export interface Playbook { id: string; name: string; goal: Goal; body: string; }
export interface ReportVersion { id: string; mindprintId: string; version: number; createdAt: string; updatedAt?: string; overall: number; evidenceCount: number; }
export interface Share { token: string; mindprintId: string; createdAt: string; }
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

// Owner-vault scoped organization profiles. These are not shared team logins.
export type CompanyConsent = "pending" | "authorized" | "revoked";
export interface CompanyMember {
  id: string;
  name: string;
  title: string;
  department: string;
  responsibility: string;
  reportsToId?: string;
  mindprintId?: string;
  consent: CompanyConsent;
  linkedinUrl?: string;
  createdAt: string;
  updatedAt: string;
}
export interface CompanyAction {
  id: string;
  title: string;
  ownerMemberId?: string;
  status: "todo" | "in_progress" | "done";
  note?: string;
  createdAt: string;
  updatedAt: string;
}
/** Compact normalized company report. Original large upload is not stored in the 8MB private vault. */
export interface GoldenFinding {
  id: string;
  title: string;
  summary: string;
  category?: string;
  severity?: string;
  exposureLow?: number;
  exposureHigh?: number;
  verified?: boolean;
  evidence?: string[];
  recommendations?: string[];
}
export interface GoldenLeak {
  name: string;
  rootCause?: string;
  annualLow?: number;
  annualHigh?: number;
}
export interface CompanyGoldenReport {
  id: string;
  fileName: string;
  importedAt: string;
  sourceType: "json" | "text" | "pdf";
  title: string;
  companyName?: string;
  generatedAt?: string;
  executiveSummary: string;
  exposureLow?: number;
  exposureHigh?: number;
  findings: GoldenFinding[];
  leaks: GoldenLeak[];
  extractionNote?: string;
}

export interface CompanyWorkspace {
  id: string;
  name: string;
  industry?: string;
  description?: string;
  leaderMemberId?: string;
  members: CompanyMember[];
  actions: CompanyAction[];
  goldenReports?: CompanyGoldenReport[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface AppState {
  companyWorkspaces: CompanyWorkspace[];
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
  folders: string[];
  settings: Settings;
}

