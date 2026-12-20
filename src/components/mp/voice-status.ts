import {useSyncExternalStore} from "react";
import type {Mindprint} from "@/lib/mindprint/types";
let active: Mindprint | undefined;
const listeners = new Set<() => void>();
export function announce(mp?:Mindprint) {
  active = mp;
  listeners.forEach(f => f());
}
function subscribe(f:()=>void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function useSearching(id:string) {
  return useSyncExternalStore(subscribe, () => active?.id === id, () => false);
}

