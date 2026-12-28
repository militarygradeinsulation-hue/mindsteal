import { getState, getSyncedVaultOwner, setState } from "@/lib/mindprint/store";
import { MAX_VAULT_BYTES } from "./vault-transport";
import type { Mindprint } from "./types";
import { cogDue, runCogMaintenance, reviewCogIssue } from "./cog-maintenance";
/** Only the currently synchronized owner's in-memory vault may be changed.
 * Bounded work keeps the app responsive and avoids repeated bulk syncs. */
const failed = new WeakSet<Mindprint>();
const fits = (next: object) => new TextEncoder().encode(JSON.stringify(next)).length < MAX_VAULT_BYTES;
export function runCogBatch(limit = 3): number {
  const owner = getSyncedVaultOwner();
  if (!owner) return 0;
  const current = getState();
  const now = new Date().toISOString();
  const due = current.mindprints.filter(p => {
    try { return !p.demo && !failed.has(p) && cogDue(p, current.audit, now); }
    catch { failed.add(p); return false; }
  }).slice(0, limit);
  let next = current;
  let completed = 0;
  for (const profile of due) {
    try { const result = runCogMaintenance(next, profile.id, now, "automatic"); if (result !== next && fits(result)) { next = result; completed++; } else if (result !== next) failed.add(profile); }
    catch { failed.add(profile); /* Malformed legacy capture cannot block other profiles or change its evidence. */ }
  }
  if (next !== current && getSyncedVaultOwner() === owner && getState() === current) { setState(() => next); return completed; }
  return 0;
}
export function runCogNow(id: string): boolean {
  if (!getSyncedVaultOwner()) return false;
  const current = getState(), next = runCogMaintenance(current, id, new Date().toISOString(), "manual");
  if (next === current || !fits(next)) return false;
  setState(() => next); return true;
}
export function acknowledgeCog(id: string, issueId: string, reviewed: boolean): boolean {
  if (!getSyncedVaultOwner()) return false;
  const current = getState(), next = reviewCogIssue(current, id, issueId, reviewed, new Date().toISOString());
  if (next === current) return false;
  setState(() => next); return true;
}
