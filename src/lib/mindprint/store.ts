// Local-first store, synced to the access-code owner's cloud vault so work follows every device.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { AppState } from "./types";
import { SEED_STATE } from "./seed";
import { hydrateSavedState, mergeSavedState } from "./state-persistence";
import { MAX_VAULT_BYTES } from "./vault-transport";
import { readCloudVault, writeCloudVault, VaultConnectionError } from "./vault-sync-client";
import { applyVaultDelta, buildVaultDelta, vaultDeltaEmpty } from "./vault-delta";
import type { VaultFailure } from "./vault-storage.server";
import { readVaultBackup, writeVaultBackup } from "./vault-backup";
import { saveIndividualMindprint } from "./vault.functions";

const KEY = "mindprint.state.v1";
let state: AppState = SEED_STATE;
let hydrated = false;
let synced = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = false;
let pendingSave = false;
let retryScheduled = false;
let retryCount = 0;
let confirmedSnapshot: AppState | undefined;
let confirmedOwner: string | null = null;
let cloudBaseline: object | undefined;
let cloudVersion: string|null|undefined;
let syncInFlight: Promise<boolean>|null = null;
const RETRY_DELAYS = [1000, 3000, 8000, 20000, 45000, 90000];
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
const storageGet=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const storageSet=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{/* IndexedDB remains available */}};
const storageRemove=(key:string)=>{try{localStorage.removeItem(key);}catch{/* storage blocked */}};
export type CloudSyncStatus={phase:"connecting"|"saved"|"pending"|"saving"|"error";reason?:VaultFailure;lastConfirmedAt?:string};
const initialCloudStatus:CloudSyncStatus={phase:"connecting"};
let cloudStatus=initialCloudStatus;
const cloudListeners=new Set<()=>void>();
const subscribeCloud=(fn:()=>void)=>{cloudListeners.add(fn);return()=>{cloudListeners.delete(fn);};};
function setCloudStatus(phase:CloudSyncStatus["phase"],reason?:VaultFailure,version?:string|null){cloudStatus={phase,reason,lastConfirmedAt:version??cloudStatus.lastConfirmedAt};cloudListeners.forEach(fn=>fn());}
export function useCloudSyncStatus(){return useSyncExternalStore(subscribeCloud,()=>cloudStatus,()=>initialCloudStatus);}
export function retryCloudSave(){hydrateStore();retryCount=0;retryScheduled=false;retryScheduled=false;if(synced&&cloudStatus.reason!=="conflict"&&cloudStatus.reason!=="session")scheduleSave(0);else void syncFromCloud();}
export function cloudFailureLabel(reason?:VaultFailure){switch(reason){case "session":return "Access-code session not confirmed";case "conflict":return "Another device changed the same record";case "size":return "Vault exceeds the save limit";case "invalid":return "Cloud rejected the data format";case "configuration":return "Cloud server configuration unavailable";case "database-read":return "Cloud database read failed";case "database-write":return "Cloud database write failed";case "transport":return "Connection to the cloud server interrupted";default:return "Cloud connection unavailable";}}
const saveWarning = (message: string, retry = false) => toast.error(message, {
  id: "mindprint-save-warning",
  duration: retry ? Infinity : 10000,
  ...(retry ? { action: { label: "Retry cloud save", onClick: () => {
    retryCloudSave();
  } } } : {}),
});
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

type CloudSaveFailure = VaultFailure;
class CloudSaveError extends Error {
  constructor(readonly reason: CloudSaveFailure) { super(reason); }
}

/** All workspace uploads share the same owner-checked, compressed, serialized path. */
export async function flushCloudSave(): Promise<void> {
  const owner = activeOwner;
  if (!synced || !owner) throw new CloudSaveError("session");
  try { await serializeSave(async () => {
    if (owner !== activeOwner) throw new CloudSaveError("session");
    const snapshot = state;
    if (confirmedOwner === owner && confirmedSnapshot === snapshot) {
      toast.dismiss("mindprint-save-warning");
      return;
    }
    const size = new TextEncoder().encode(JSON.stringify(snapshot)).length;
    if (size > MAX_VAULT_BYTES) throw new CloudSaveError("size");
    setCloudStatus("saving");
    if (owner !== activeOwner) throw new CloudSaveError("session");
    const result = await writeCloudVault({owner,snapshot,baseline:cloudBaseline,version:cloudVersion});
    if (!result.ok) throw new CloudSaveError(result.reason ?? "unavailable");
    if (owner !== activeOwner) throw new CloudSaveError("session");
    confirmedOwner = owner;
    confirmedSnapshot = snapshot;
    cloudBaseline = snapshot;
    if(result.version!==undefined)cloudVersion=result.version;
    setCloudStatus(snapshot===state?"saved":"pending",undefined,result.version??new Date().toISOString());
    if (snapshot === state) {
      retryCount = 0;
      toast.dismiss("mindprint-save-warning");
    }
  }); } catch(error) { if(owner===activeOwner)setCloudStatus("error",error instanceof VaultConnectionError||error instanceof CloudSaveError?error.reason:"unavailable");throw error; }
}

function scheduleSave(delay = 1200) {
  if (!synced || typeof window === "undefined") return;
  // If a retry is already scheduled, don't clear it — just mark that new
  // work is pending so the retry picks up the latest state.
  if (retryScheduled) {
    pendingSave = true;
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    retryScheduled = false;
    if (saving) { pendingSave = true; return; }
    saving = true;
    const owner = activeOwner;
    let retryDelay: number | undefined;
    try {
      await flushCloudSave();
      retryCount = 0;
      retryScheduled = false;
    } catch (error) {
      // A stale request cannot display a warning or queue work for another owner.
      if (owner !== activeOwner) return;
      const reason = error instanceof CloudSaveError || error instanceof VaultConnectionError ? error.reason : "unavailable";
      setCloudStatus("error",reason);
      if (reason === "session") {
        saveWarning("Cloud session expired or changed. Keep this page open. Reconnect with the same access code, then retry.", true);
      } else if (reason === "size") {
        saveWarning("Cloud vault exceeds its save limit. Your local changes are not confirmed in the cloud.", true);
      } else if (reason === "conflict") {
        saveWarning("Another device changed the same record. Local changes are retained. Retry cloud save to check for safe reconciliation.", true);
      } else if(reason==="invalid") {
        saveWarning("Cloud rejected the data format. Keep this page open and export a backup from Settings.", true);
      } else {
        retryDelay = RETRY_DELAYS[retryCount++];
        saveWarning(retryDelay !== undefined
          ? "Cloud save interrupted. Mindprint will retry automatically. Keep this page open."
          : cloudFailureLabel(reason)+". Your changes are not yet confirmed in the cloud.", true);
      }
    } finally {
      saving = false;
      if (pendingSave) { pendingSave = false; scheduleSave(); }
      else if (retryDelay !== undefined && owner === activeOwner) {
        // Schedule first: scheduleSave ignores calls while a retry is pending.
        scheduleSave(retryDelay);
        retryScheduled = true;
      }
    }
  }, delay);
}

const USER_KEY = "mindprint.user";

async function syncFromCloud(): Promise<boolean> {
  if (syncInFlight) return syncInFlight;
  const work=serializeSave(syncFromCloudImpl);
  syncInFlight=work;
  try{return await work;}finally{if(syncInFlight===work)syncInFlight=null;}
}
async function syncFromCloudImpl(): Promise<boolean> {
  try {
    setCloudStatus("connecting");
    const { json, user, version } = await readCloudVault();
    if (!user) {
      setCloudStatus("error","session");
      if(activeOwner||storageGet(USER_KEY))saveWarning("Cloud access is not confirmed. Reconnect with your access code, then retry.", true);
      return false;
    }
    let remote: unknown = null;
    try { remote = json ? JSON.parse(json) : null; } catch { throw new VaultConnectionError("invalid"); }
    if(json&&(!remote||typeof remote!=="object"||Array.isArray(remote)))throw new VaultConnectionError("invalid");
    // A different code on this browser: never merge another person's local data into this vault.
    const prev = storageGet(USER_KEY) ?? activeOwner;
    const sameOwner = prev === user || (prev === null && user === "owner");
    const startRevision = revision;
    const backup = await readVaultBackup(user).catch(() => null);
    const localTime = Number(storageGet(LOCAL_TIME) || 0);
    let base = sameOwner ? state : hydrateSavedState(null);
    if (backup && activeOwner !== user && (!sameOwner || backup.savedAt >= localTime)) {
      base = revision !== startRevision && sameOwner ? mergeSavedState(backup.state, state) : hydrateSavedState(backup.state);
      lastBackupTime = Math.max(lastBackupTime, backup.savedAt);
    }
    if(activeOwner===user&&cloudBaseline&&state!==confirmedSnapshot&&remote&&typeof remote==="object"){
      const rebased=applyVaultDelta(remote,buildVaultDelta(cloudBaseline,state));
      if(!rebased){setCloudStatus("error","conflict");saveWarning("Cloud contains a different edit to this record. Your local work is retained; export a backup from Settings.",true);return false;}
      state=hydrateSavedState(rebased);
    }else state = remote !== null ? mergeSavedState(remote, base) : base;
    if(activeOwner!==user)cloudStatus={phase:"connecting"};
    activeOwner = user;
    cloudVersion=version;
    cloudBaseline=remote&&typeof remote==="object"?remote as object:undefined;
    // A refresh may have reconciled new cloud data; don't reuse an old acknowledgement.
    confirmedSnapshot = undefined;
    confirmedOwner = null;
    if (!sameOwner) { storageRemove(KEY); storageRemove(LOCAL_TIME); }
    storageSet(USER_KEY, user);
    persistLocal();
    notify();
    synced = true;
    // A read-confirmed unchanged vault never causes a write just by opening a page.
    if(version!==undefined&&cloudBaseline&&vaultDeltaEmpty(buildVaultDelta(cloudBaseline,state))){confirmedOwner=user;confirmedSnapshot=state;setCloudStatus("saved",undefined,version);toast.dismiss("mindprint-save-warning");}
    else {setCloudStatus("pending");scheduleSave();}
    return true;
  } catch(error) { const reason=error instanceof VaultConnectionError?error.reason:"unavailable";setCloudStatus("error",reason);if(reason!=="session"||activeOwner||storageGet(USER_KEY))saveWarning(cloudFailureLabel(reason)+". Working with the local copy.",true);return false; }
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
  window.addEventListener?.("online", () => retryCloudSave());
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
  // A single scan acknowledgement does not confirm the rest of the workspace.
}


/** Only offer a local report for sharing after the current vault has synced. */
export function getSyncedVaultOwner(): string | null {
  if (!synced || cloudStatus.reason==="session" || typeof window === "undefined") return null;
  return activeOwner;
}

export function setState(fn: (s: AppState) => AppState) {
  revision++;
  state = fn(state);
  setCloudStatus("pending");
  persistLocal();
  notify();
  scheduleSave();
}

export function resetStore() {
  revision++;
  state = SEED_STATE;
  setCloudStatus("pending");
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
