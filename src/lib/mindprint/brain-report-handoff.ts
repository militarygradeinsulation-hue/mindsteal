import type {BrainCodeReport} from "./brain-code-report";

// One-use, browser-memory navigation handoff. Never store a private code,
// report, or bearer capability in a URL, browser storage, or server singleton.
let pending:{report:BrainCodeReport;expires:number}|undefined;
export function stageBrainReport(report:BrainCodeReport){
  if(typeof window==="undefined")return;
  pending={report,expires:Date.now()+60_000};
}
export function peekBrainReport():BrainCodeReport|null{
  if(typeof window==="undefined")return null;
  if(!pending||pending.expires<Date.now()){pending=undefined;return null;}
  return pending.report;
}
export function clearBrainReport(){if(typeof window!=="undefined")pending=undefined;}
