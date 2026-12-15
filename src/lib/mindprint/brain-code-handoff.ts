import type { BrainCodeReport } from "./brain-code-report";

// Browser-only, short-lived handoff. Never put a private code, access suffix,
// or report contents in a URL, history entry, local storage or query cache.
let pending: {report:BrainCodeReport;expiresAt:number}|undefined;
export function stageBrainCodeReport(report:BrainCodeReport){
  if(typeof window==="undefined")return;
  pending={report,expiresAt:Date.now()+30_000};
}
export function peekBrainCodeReport(){
  if(typeof window==="undefined"||!pending||Date.now()>pending.expiresAt)return null;
  return pending.report;
}
export function clearBrainCodeHandoff(){pending=undefined;}
