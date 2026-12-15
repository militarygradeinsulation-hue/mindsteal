import type { AppState } from "./types";

const DATABASE = "mindprint-vault-backup-v1";
const STORE = "vaults";
export type VaultBackup = { owner: string; state: AppState; savedAt: number };
let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable."));
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "owner" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
    request.onerror = () => { connection = undefined; reject(request.error); };
    request.onblocked = () => { connection = undefined; reject(new Error("Backup database blocked.")); };
  });
  return connection;
}
export async function readVaultBackup(owner: string): Promise<VaultBackup | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(owner);
    request.onsuccess = () => resolve(request.result?.owner === owner ? request.result : null);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error);
  });
}
/** Transaction completion, not request success, is the durability boundary. */
export async function writeVaultBackup(owner: string, state: AppState, savedAt: number): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const previous = store.get(owner);
    previous.onsuccess = () => {
      if (!previous.result || previous.result.savedAt <= savedAt) store.put({ owner, state, savedAt });
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("Backup aborted."));
    tx.onerror = () => reject(tx.error || new Error("Backup failed."));
  });
}
