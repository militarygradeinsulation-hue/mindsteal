import { mergeTrailNotes } from "./trail-notes";
import { migrateProfileResumes, mergeProfileResumes } from "./resume-library";
import { sanitizeCouncilMemories } from "./council-memory";
import { sanitizeGoldenReports } from "./golden-report";
import { mergeResumeStudio, sanitizeResumeStudio } from "./resume-studio";
import type { AppState } from "./types";
import { SEED_STATE } from "./seed";
import { mergeReports } from "./reports";
import { sanitizeRelationships } from "./graph";
import { mergeCompanyWorkspaces, sanitizeCompanyWorkspaces } from "./company";

const LIST_KEYS = ["mindprints", "notes", "comments", "audit", "queue", "lenses", "playbooks", "reports", "shares", "integrations", "reminders", "memories", "councilMemories", "relationships"] as const;

function mergeById<T>(remote: T[] = [], local: T[] = []): T[] {
  const out = new Map<string, T>();
  const key = (x: T) => String((x as { id?: string }).id ?? JSON.stringify(x));
  for (const x of Array.isArray(remote) ? remote : []) if (x && typeof x === "object") out.set(key(x), x);
  for (const x of Array.isArray(local) ? local : []) {
    if (!x || typeof x !== "object") continue;
    const k = key(x), r = out.get(k) as { updatedAt?: string } | undefined;
    const l = x as { updatedAt?: string };
    if (!r || (l.updatedAt && r.updatedAt && l.updatedAt > r.updatedAt)) out.set(k, x);
  }
  return [...out.values()];
}

/** Concurrent uploads to the same person must survive normal cloud reconciliation. */
function mergeProfileReportUploads(remote: AppState["mindprints"], local: AppState["mindprints"]) {
  const remoteById = new Map(remote.map(person => [person.id, person]));
  const localById = new Map(local.map(person => [person.id, person]));
  return mergeById(remote, local).map(person => {
    const remotePerson = remoteById.get(person.id);
    const localPerson = localById.get(person.id);
    if (!remotePerson || !localPerson) return person;
    const originalReports = remotePerson.attachedGoldenReports ?? [];
    const newerReports = localPerson.attachedGoldenReports ?? [];
    if (!originalReports.length && !newerReports.length) return person;
    const merged = new Map<string, typeof originalReports[number]>();
    for (const report of [...originalReports, ...newerReports]) {
      const prior = merged.get(report.id);
      if (!prior || (!!report.deletedAt && !prior.deletedAt) ||
        (Boolean(report.deletedAt) === Boolean(prior.deletedAt) &&
        report.uploadedAt > prior.uploadedAt)) merged.set(report.id, report);
    }
    return {
      ...person,
      attachedGoldenReports: sanitizeGoldenReports([...merged.values()]),
      goldenReportIds: [...new Set([
        ...(remotePerson.goldenReportIds ?? []),
        ...(localPerson.goldenReportIds ?? []),
      ])],
    };
  });
}

/** Pure migration used by browser hydration; absent company fields never erase other saved work. */
export function hydrateSavedState(value: unknown): AppState {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value as Partial<AppState> : {};
  const saved: Partial<AppState> = { ...raw };
  // Stored JSON is untrusted even when TypeScript callers use AppState.
  for (const k of LIST_KEYS) {
    const rows = Array.isArray(raw[k]) ? raw[k].filter(x => x && typeof x === "object" && !Array.isArray(x)) : SEED_STATE[k];
    (saved as Record<string, unknown>)[k] = rows;
  }
  saved.linkedinDrafts = Array.isArray(raw.linkedinDrafts) ? raw.linkedinDrafts.filter(x => x && typeof x === "object" && typeof x.id === "string" && typeof x.mindprintId === "string" && typeof x.text === "string").slice(-500) : [];
  saved.folders = Array.isArray(raw.folders) ? raw.folders.filter(x => typeof x === "string") : [];
  saved.settings = raw.settings && typeof raw.settings === "object" && !Array.isArray(raw.settings) ? raw.settings : SEED_STATE.settings;
  saved.audit = (saved.audit ?? []).filter(x => typeof x.at === "string");
  const personIds = new Set((saved.mindprints ?? []).filter(m=>!m.demo).map(m=>m.id));
  const demoIds = new Set((saved.mindprints ?? []).filter(m => m.demo).map(m => m.id));
  const keep = <T extends { mindprintId?: string }>(xs: T[] | undefined) => (xs ?? []).filter(x => !x.mindprintId || !demoIds.has(x.mindprintId));
  return {
    ...SEED_STATE, ...saved,
    settings: { ...SEED_STATE.settings, ...saved.settings },
    // Person-uploaded Golden Reports remain private and survive cloud hydration.
    // Validate bounded content just as company-workspace imports are validated.
    mindprints: (saved.mindprints ?? []).filter(m => !m.demo).map(person => ({
      ...person,
      // The legacy draft moves to the person-scoped library below.
      resumeDraft: undefined,
      ...(person.attachedGoldenReports
        ? { attachedGoldenReports: sanitizeGoldenReports(person.attachedGoldenReports)
            .filter(report => report.matchedMindprintIds?.includes(person.id)) }
        : {}),
    })),
    profileResumes: migrateProfileResumes(saved.profileResumes, saved.mindprints ?? []),
    trailNotes: mergeTrailNotes(saved.trailNotes).filter(n=>personIds.has(n.mindprintId)),
    notes: keep(saved.notes), comments: keep(saved.comments), reports: keep(saved.reports), reminders: keep(saved.reminders),
    councilMemories: sanitizeCouncilMemories(saved.councilMemories),
    relationships: sanitizeRelationships(saved.relationships),
    resumeStudio: sanitizeResumeStudio(saved.resumeStudio),
    companyWorkspaces: sanitizeCompanyWorkspaces(saved.companyWorkspaces),
  };
}

export function mergeSavedState(value: unknown, local: AppState): AppState {
  const remote = hydrateSavedState(value);
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value as Partial<AppState> : {};
  const next = { ...SEED_STATE, ...local, ...remote } as AppState;
  const lists = next as unknown as Record<string, unknown>;
  for (const k of LIST_KEYS) lists[k] = mergeById((remote[k] as unknown[]) ?? [], (local[k] as unknown[]) ?? []);
  next.mindprints = mergeProfileReportUploads(remote.mindprints, local.mindprints).map(p=>({...p,resumeDraft:undefined}));
  const ids = new Set(next.mindprints.map(m=>m.id));
  next.trailNotes = mergeTrailNotes(remote.trailNotes,local.trailNotes).filter(n=>ids.has(n.mindprintId));
  next.linkedinDrafts = mergeById(remote.linkedinDrafts ?? [], local.linkedinDrafts ?? []).slice(-500);
  next.reports = mergeReports(remote.reports ?? [], local.reports ?? []);
  next.folders = [...new Set([...(remote.folders ?? []), ...(local.folders ?? [])])];
  next.settings = { ...local.settings, ...(raw.settings && typeof raw.settings === "object" && !Array.isArray(raw.settings) ? raw.settings : {}) };
  next.councilMemories = sanitizeCouncilMemories(next.councilMemories).slice(-120);
  next.relationships = sanitizeRelationships(next.relationships);
  next.companyWorkspaces = mergeCompanyWorkspaces(remote.companyWorkspaces, local.companyWorkspaces);
  next.resumeStudio = mergeResumeStudio(remote.resumeStudio, local.resumeStudio);
  next.profileResumes = mergeProfileResumes(remote.profileResumes, migrateProfileResumes(local.profileResumes, local.mindprints)).filter(r=>ids.has(r.mindprintId));
  next.audit = next.audit.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300);
  return next;
}

/** An access-code change must never merge the previous owner's browser copy into a different vault. */
export function reconcileOwnerVault(remote: unknown, local: AppState, previousOwner: string | null, owner: string): AppState {
  const sameOwner = previousOwner === owner || (previousOwner === null && owner === "owner");
  const base = sameOwner ? local : SEED_STATE;
  return remote ? mergeSavedState(remote, base) : base;
}