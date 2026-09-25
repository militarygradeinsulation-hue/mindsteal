// Local-first store. Swap `persist`/`load` for a backend adapter later.
import { useSyncExternalStore } from "react";
import type { AppState } from "./types";
import { SEED_STATE } from "./seed";

const KEY = "mindprint.state.v1";
let state: AppState = SEED_STATE;
let hydrated = false;
const listeners = new Set<() => void>();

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
      } as AppState;
      localStorage.setItem(KEY, JSON.stringify(state));
    }
  } catch { /* ignore corrupt state */ }
  listeners.forEach((l) => l());
}

export function getState() { return state; }

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  listeners.forEach((l) => l());
}

export function resetStore() {
  state = SEED_STATE;
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
  listeners.forEach((l) => l());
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
