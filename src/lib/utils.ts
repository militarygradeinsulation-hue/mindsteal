import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Printing is blocked inside embedded previews (and some mobile browsers ignore it there),
// so open the page in its own tab and print from there.
export function printPage() {
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
  if (embedded) {
    const u = new URL(window.location.href); u.searchParams.set("print", "1");
    const w = window.open(u.toString(), "_blank");
    if (w) return;
  }
  window.print();
}

export function useAutoPrint() {
  if (typeof window === "undefined") return;
  const u = new URL(window.location.href);
  if (u.searchParams.get("print") === "1") {
    u.searchParams.delete("print"); window.history.replaceState(null, "", u.toString());
    setTimeout(() => window.print(), 800);
  }
}
