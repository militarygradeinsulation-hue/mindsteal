// Local-first store, synced to the access-code owner's cloud vault so work follows every device.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { AppState } from "./types";
import { SEED_STATE } from "./seed";
import { hydrateSavedState, mergeSavedState } from "./state-persistence";
import { encodeVault, MAX_VAULT_BYTES } from "./vault-transport";
import { readVaultBackup, writeVaultBackup } from "./vault-backup";
import { loadVault, saveVault, saveIndividualMindprint } from "./vault.functions";

const KEY = "mindprint.state.v1";
let state: AppState = SEED_STATE;
let hydrated = false;
let synced = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = false;
let pendingSave = false;
let activeOwner: string | null = null;
let revision = 0;
let lastBackupTime = 0;
let saveChain: Promise<unknown> = Promise.resolve();
function serializeSave<T>(fn: () => Promise<T>): Promise<T> {
  const next = saveChain.then(fn, fn);
  saveChain = next.catch(() => undefined);
  return next;
}
const LOCAL_TIME = "mindprint.local-saved-at";
const saveWarning = (message: string) => toast.error(message, { id: "mindprint-save-warning", duration: 10000 });
function persistLocal() {
  const snapshot = state;
  const owner = activeOwner;
  const savedAt = lastBackupTime = Math.max(Date.now(), lastBackupTime + 1);
  let localSaved = false;
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
    localStorage.setItem(LOCAL_TIME, String(savedAt));
    localSaved = true;
  } catch { /* large vaults use IndexedDB */ }
  if (owner) {
    void writeVaultBackup(owner, snapshot, savedAt).catch(() => {
      if (!localSaved && snapshot === state) saveWarning("Local backup unavailable. Keep this page open until cloud saving succeeds.");
    });
  } else if (!localSaved) saveWarning("Local backup unavailable until cloud identity is confirmed. Keep this page open.");
}
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function scheduleSave() {
  if (!synced || typeof window === "undefined") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    if (saving) { pendingSave = true; return; }
    saving = true;
    try {
      const owner = activeOwner;
      await serializeSave(async () => {
        if (owner !== activeOwner) return;
        const payload = await encodeVault(state);
        if (owner !== activeOwner) return;
        const result = await saveVault({ data: { ...payload, owner: owner ?? undefined } });
        if (!result.ok) throw new Error("Cloud save was not accepted.");
      });
      toast.dismiss("mindprint-save-warning");
    } catch {
      saveWarning(new TextEncoder().encode(JSON.stringify(state)).length > MAX_VAULT_BYTES ? "Cloud vault exceeds its current save limit. Your changes may only exist on this device." : "Cloud save failed. Changes may only exist on this device. Reconnect before closing this page.");
    } finally {
      saving = false;
      if (pendingSave) { pendingSave = false; scheduleSave(); }
    }
  }, 1200);
}

const USER_KEY = "mindprint.user";

async function syncFromCloud(): Promise<boolean> {
  try {
    const { json, user } = await loadVault();
    if (!user) return false;
    let remote: unknown = null;
    try { remote = json ? JSON.parse(json) : null; } catch { /* corrupt vault: preserve this owner's valid local copy */ }
    // A different code on this browser: never merge another person's local data into this vault.
    const prev = localStorage.getItem(USER_KEY);
    const sameOwner = prev === user || (prev === null && user === "owner");
    const startRevision = revision;
    const backup = await readVaultBackup(user).catch(() => null);
    const localTime = Number(localStorage.getItem(LOCAL_TIME) || 0);
    let base = sameOwner ? state : hydrateSavedState(null);
    if (backup && activeOwner !== user && (!sameOwner || backup.savedAt >= localTime)) {
      base = revision !== startRevision && sameOwner ? mergeSavedState(backup.state, state) : hydrateSavedState(backup.state);
      lastBackupTime = Math.max(lastBackupTime, backup.savedAt);
    }
    state = remote !== null ? mergeSavedState(remote, base) : base;
    activeOwner = user;
    if (!sameOwner) { localStorage.removeItem(KEY); localStorage.removeItem(LOCAL_TIME); }
    localStorage.setItem(USER_KEY, user);
    persistLocal();
    notify();
    synced = true;
    scheduleSave();
    return true;
  } catch { saveWarning("Cloud sync unavailable. Working with the local copy."); return false; }
}

/** Explicit refresh for tools that must re-read the current vault on every run. */
export async function refreshStoreFromCloud(): Promise<boolean> {
  hydrateStore();
  return await syncFromCloud();
}

export function hydrateStore() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved: unknown = JSON.parse(raw);
      state = hydrateSavedState(saved);
      localStorage.setItem(KEY, JSON.stringify(state));
    }
  } catch { /* ignore corrupt state */ }
  notify();
  window.addEventListener?.("online", () => { if (synced) scheduleSave(); else void syncFromCloud(); });
  void syncFromCloud();
}

export function getState() { return state; }

/** Explicit cloud acknowledgement for a completed scan; no full-vault upload needed. */
export async function confirmMindprintSave(id: string): Promise<void> {
  const profile = state.mindprints.find(p => p.id === id && !p.demo);
  const owner = activeOwner;
  if (!profile || !owner || !synced) throw new Error("Cloud sync is not ready. Keep this scan open and retry.");
  await serializeSave(async () => {
    if (owner !== activeOwner) throw new Error("Cloud session changed.");
    const result = await saveIndividualMindprint({ data: { owner, profile } });
    if (!result.ok || result.id !== id) throw new Error("Cloud did not confirm the scan.");
  });
  toast.dismiss("mindprint-save-warning");
}


/** Only offer a local report for sharing after the current vault has synced. */
export function getSyncedVaultOwner(): string | null {
  if (!synced || typeof window === "undefined") return null;
  try { return localStorage.getItem(USER_KEY); } catch { return null; }
}

export function setState(fn: (s: AppState) => AppState) {
  revision++;
  state = fn(state);
  persistLocal();
  notify();
  scheduleSave();
}

export function resetStore() {
  revision++;
  state = SEED_STATE;
  persistLocal();
  notify();
  scheduleSave();
}

// Snapshot identity MUST be stable between store updates. Selectors which
// allocate new arrays cannot run inside getSnapshot or React enters a render loop.
const subscribeToStore = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const readClientSnapshot = () => state;
const readServerSnapshot = () => SEED_STATE;

export function useStore<T>(sel: (s: AppState) => T): T {
  const snapshot = useSyncExternalStore(subscribeToStore, readClientSnapshot, readServerSnapshot);
  return sel(snapshot);
}

export const uid = (p = "id") => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export function audit(action: string, target?: string) {
  setState((s) => ({ ...s, audit: [{ id: uid("a"), at: new Date().toISOString(), actor: s.settings.userName, action, target }, ...s.audit].slice(0, 300) }));
}


/** Saves an owner-edited résumé with its Mindprint; updatedAt lets the vault merge keep the newest copy. */
export function saveResumeDraft(id: string, draft: import("./types").ResumeDraft) {
  setState((s) => ({
    ...s,
    mindprints: s.mindprints.map((p) => (p.id === id ? { ...p, resumeDraft: draft, updatedAt: draft.updatedAt } : p)),
  }));
}
