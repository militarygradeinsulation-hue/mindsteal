// Local-first store, synced to the access-code owner's cloud vault so work follows every device.
import { useSyncExternalStore } from "react";
import type { AppState } from "./types";
import { mergeReports } from "./reports";
import { SEED_STATE } from "./seed";
import { sanitizeRelationships } from "./graph";
import { sanitizeCompanyWorkspaces } from "./company";
import { loadVault, saveVault } from "./vault.functions";

const KEY = "mindprint.state.v1";
let state: AppState = SEED_STATE;
let hydrated = false;
let synced = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const LIST_KEYS = ["mindprints", "notes", "comments", "audit", "queue", "lenses", "playbooks", "reports", "shares", "integrations", "reminders", "memories", "relationships", "companyWorkspaces"] as const;

function mergeById<T>(remote: T[] = [], local: T[] = []): T[] {
  const out = new Map<string, T>();
  const key = (x: T) => String((x as { id?: string }).id ?? JSON.stringify(x));
  for (const x of Array.isArray(remote) ? remote : []) { if (x && typeof x === "object") out.set(key(x), x); }
  for (const x of Array.isArray(local) ? local : []) {
    if (!x || typeof x !== "object") continue;
    const k = key(x); const r = out.get(k) as { updatedAt?: string } | undefined;
    const l = x as { updatedAt?: string };
    if (!r || (l.updatedAt && r.updatedAt && l.updatedAt > r.updatedAt)) out.set(k, x);
  }
  return [...out.values()];
}

function merge(remote: Partial<AppState>, local: AppState): AppState {
  const next = { ...SEED_STATE, ...local, ...remote } as AppState;
  const n = next as unknown as Record<string, unknown>;
  for (const k of LIST_KEYS) n[k] = mergeById((remote[k] as unknown[]) ?? [], (local[k] as unknown[]) ?? []);
  next.reports = mergeReports(remote.reports ?? [], local.reports ?? []);
  next.folders = [...new Set([...(remote.folders ?? []), ...(local.folders ?? [])])];
  next.settings = { ...local.settings, ...(remote.settings ?? {}) };
  next.relationships = sanitizeRelationships(next.relationships);
  next.companyWorkspaces = sanitizeCompanyWorkspaces(next.companyWorkspaces);
  next.audit = next.audit.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300);
  return next;
}

function scheduleSave() {
  if (!synced || typeof window === "undefined") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveVault({ data: { state } }).catch(() => { /* retry on next change */ }); }, 1200);
}

const USER_KEY = "mindprint.user";

async function syncFromCloud() {
  try {
    const { json, user } = await loadVault();
    if (!user) return;
    const remote: unknown = json ? JSON.parse(json) : null;
    // A different code on this browser: never merge another person's local data into this vault.
    const prev = localStorage.getItem(USER_KEY);
    if (prev !== user && !(prev === null && user === "owner")) state = SEED_STATE;
    localStorage.setItem(USER_KEY, user);
    if (remote && typeof remote === "object") state = merge(remote as Partial<AppState>, state);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
    notify();
    synced = true;
    scheduleSave();
  } catch { /* offline: stay local */ }
}

export function hydrateStore() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppState>;
      const demoIds = new Set((saved.mindprints ?? []).filter((m) => m.demo).map((m) => m.id));
      const keep = <T extends { mindprintId?: string }>(xs: T[] | undefined) => (xs ?? []).filter((x) => !x.mindprintId || !demoIds.has(x.mindprintId));
      state = {
        ...SEED_STATE, ...saved,
        mindprints: (saved.mindprints ?? []).filter((m) => !m.demo),
        notes: keep(saved.notes), comments: keep(saved.comments), reports: keep(saved.reports), reminders: keep(saved.reminders),
        relationships: sanitizeRelationships(saved.relationships),
        companyWorkspaces: sanitizeCompanyWorkspaces(saved.companyWorkspaces),
      } as AppState;
      localStorage.setItem(KEY, JSON.stringify(state));
    }
  } catch { /* ignore corrupt state */ }
  notify();
  void syncFromCloud();
}

export function getState() { return state; }

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  notify();
  scheduleSave();
}

export function resetStore() {
  state = SEED_STATE;
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
  notify();
  scheduleSave();
}

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => sel(state),
    () => sel(SEED_STATE),
  );
}

export const uid = (p = "id") => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export function audit(action: string, target?: string) {
  setState((s) => ({ ...s, audit: [{ id: uid("a"), at: new Date().toISOString(), actor: s.settings.userName, action, target }, ...s.audit].slice(0, 300) }));
}

