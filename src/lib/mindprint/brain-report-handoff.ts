import type {BrainCodeReport} from "./brain-code-report";

// Client-side, single-use handoff. No report data or capability code is
// written to the URL, browser storage, server module state, or history state.
let pending:BrainCodeReport|null=null;
export function stageBrainReport(report:BrainCodeReport){
  if(typeof window==="undefined")throw new Error("Report navigation requires a browser");
  pending=report;
}
export function takeBrainReport(){
  if(typeof window==="undefined")return null;
  const report=pending;
  pending=null;
  return report;
}
export function clearBrainReport(){pending=null;}
