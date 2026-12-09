// Local-first store, synced to the access-code owner's cloud vault so work follows every device.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { AppState } from "./types";
import { SEED_STATE } from "./seed";
import { hydrateSavedState, mergeSavedState } from "./state-persistence";
import { loadVault, saveVault } from "./vault.functions";

const KEY = "mindprint.state.v1";
let state: AppState = SEED_STATE;
let hydrated = false;
let synced = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = false;
let pendingSave = false;
const saveWarning = (message: string) => toast.error(message, { id: "mindprint-save-warning", duration: 10000 });
function persistLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { saveWarning("Browser storage is full or unavailable. Keep this page open until cloud saving succeeds."); }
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
      const result = await saveVault({ data: { state } });
      if (!result.ok) throw new Error("Cloud save was not accepted.");
      toast.dismiss("mindprint-save-warning");
    } catch {
      saveWarning(JSON.stringify(state).length > 8_000_000 ? "Cloud vault exceeds its current save limit. Your changes may only exist on this device." : "Cloud save failed. Changes may only exist on this device. Reconnect before closing this page.");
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
    const base = sameOwner ? state : hydrateSavedState(null);
    state = remote !== null ? mergeSavedState(remote, base) : base;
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
  void syncFromCloud();
}

export function getState() { return state; }

/** Only offer a local report for sharing after the current vault has synced. */
export function getSyncedVaultOwner(): string | null {
  if (!synced || typeof window === "undefined") return null;
  try { return localStorage.getItem(USER_KEY); } catch { return null; }
}

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  persistLocal();
  notify();
  scheduleSave();
}

export function resetStore() {
  state = SEED_STATE;
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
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

