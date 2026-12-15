import { collectScopedContext, runLocalPlan, type ContextRecord, type LocalStep, type LocalExecution } from "../aetheris/context-execution";
import { WORKSPACE_INTENTS, intentPassages, type WorkspaceIntent, type WorkspaceAction, type workspaceContext } from "./intent-workspace";
import type { Mindprint, Note, PrepReminder, CompanyGoldenReport } from "./types";

export type PacketKind = "evidence" | "background" | "business" | "notes" | "reminders";
export type PacketOptions = { business: boolean; notes: boolean; reminders: boolean };
export type PacketInput = {
  mp: Mindprint; context: ReturnType<typeof workspaceContext>; intent: WorkspaceIntent; query: string;
  linkedReports: { report: CompanyGoldenReport; workspaceName?: string }[];
  notes: readonly Note[]; reminders: readonly PrepReminder[];
  options: PacketOptions;
};
export type TaskPacket = {
  title: string; records: ContextRecord<PacketKind>[]; text: string;
  nextActions: WorkspaceAction[]; needsReview: boolean;
};
type State = { records: ContextRecord<PacketKind>[]; packet: TaskPacket | null };

const TITLE: Record<WorkspaceIntent, string> = {
  meeting: "Meeting preparation brief", background: "Professional background brief",
  evidence: "Evidence review packet", conversation: "Professional conversation preparation",
  report: "Source-backed summary", research: "Research gap plan", business: "Business context review",
};
const SECTION: Record<PacketKind, string> = {
  evidence: "SOURCE-TRACEABLE PROFESSIONAL PASSAGES",
  background: "DOCUMENTED BACKGROUND",
  business: "LINKED BUSINESS RECORDS — NOT PERSONAL EVIDENCE",
  notes: "YOUR NOTES — USER-PROVIDED CONTEXT, NOT VERIFIED FACTS",
  reminders: "YOUR REMINDERS — USER-ENTERED PLANS",
};
const KINDS: PacketKind[] = ["background","evidence","business","notes","reminders"];
const singleLine = (s: string) => s.replace(/\s+/g, " ").trim();
function flattenPacket(input: PacketInput, records: ContextRecord<PacketKind>[]): TaskPacket {
  const definition = WORKSPACE_INTENTS.find(x => x.id === input.intent);
  if (!definition) throw new Error("Unsupported objective");
  const title = TITLE[input.intent];
  const lines = ["AETHERIS / MINDPRINT", title, "Profile: " + singleLine(input.mp.subject.name),
    input.mp.demo ? "DEMO — synthetic records only." : "PRIVATE WORKING DOCUMENT — review before sharing.",
    "This document organizes saved records and proposed questions. Source traceability does not establish that every source is correct. It does not measure personality or predict individual behavior.",
    "", "EVIDENCE COVERAGE",
    input.context.readiness.label + " · " + input.context.findings.length + " source-traceable passages available · " + input.context.sourceCount + " cited source records."];
  const relevant = intentPassages(input.context.findings, input.intent, input.query);
  if (input.query.trim() && !relevant.matchedTopic)
    lines.push("No exact saved topic match. Selected professional passages provide general context only.");
  for (const kind of KINDS) {
    const group = records.filter(r => r.kind === kind);
    if (!group.length) continue;
    lines.push("", SECTION[kind]);
    group.forEach((r,i) => {
      lines.push("", (i+1) + ". " + singleLine(r.title), r.body,
        "Origin: " + singleLine(r.origin) + " · " + r.provenance,
        ...(r.url ? ["Source: " + r.url] : []));
    });
  }
  if (!records.some(r => r.kind === "evidence" || r.kind === "background"))
    lines.push("", "No source-traceable professional record is available in this packet. Obtain source material before drawing conclusions.");
  lines.push("", "QUESTIONS TO DISCUSS — PROPOSED, NOT CLAIMS", ...definition.questions.map((q,i)=>(i+1)+". "+q));
  if (input.context.readiness.issues.length) {
    lines.push("", "RESEARCH LIMITATIONS", ...input.context.readiness.issues.slice(0,6).map(x=>"- "+x));
    if (input.intent === "research") lines.push("", "PROPOSED RESEARCH STEPS", ...input.context.readiness.nextSteps.slice(0,6).map(x=>"- "+x));
  }
  lines.push("", "REVIEW CHECKPOINT", "Check source attribution, relevance, and permissions. Do not use this material as the sole basis for consequential decisions. No external action or new research was performed.");
  return { title, records, text: lines.join("\n"), nextActions: definition.actions, needsReview: true };
}

export function executeWorkspacePacket(input: PacketInput): LocalExecution<State> {
  const { mp, context, options } = input;
  const allowed: PacketKind[] = ["background", "evidence"];
  if (options.business) allowed.push("business");
  if (options.notes) allowed.push("notes");
  if (options.reminders) allowed.push("reminders");
  const steps: LocalStep<State>[] = [
    { id:"collect",label:"Collect scoped context",run(state) {
      const rows: ContextRecord<PacketKind>[] = [];
      const add = (r: Omit<ContextRecord<PacketKind>,"scope">,scope = mp.id) => rows.push({...r,scope});
      const relevant = intentPassages(context.findings, input.intent, input.query);
      for (const f of relevant.rows) {
        const e = f.evidence;
        add({ id:e.id,kind:"evidence",origin:e.sourceName,title:f.topic,body:e.rawExcerpt,url:f.safeUrl,
          provenance:e.observationType === "user_provided" ? "user-supplied" : "source-traceable" });
      }
      for (const [i,b] of context.background.slice(0,8).entries())
        add({id:"background-"+i,kind:"background",origin:"Saved professional background",title:b.label,body:b.detail,url:b.url,provenance:"source-traceable"});
      // The route supplies links from getPersonGoldenReportLinks; recheck
      // the explicit person association before including any imported report.
      if (options.business) for (const {report} of input.linkedReports.slice(0,6)) {
        if (report.deletedAt || !(report.matchedMindprintIds?.includes(mp.id) || mp.goldenReportIds?.includes(report.id) ||
          mp.attachedGoldenReports?.some(r=>r.id===report.id && !r.deletedAt))) continue;
        const findings = (report.findings ?? []).slice(0,3).map(f => f.title + ": " + (f.summary || "").slice(0,350) + " (report assertion; not independently verified here)");
        const body = [report.executiveSummary?.slice(0,600), ...findings].filter(Boolean).join("\n");
        add({id:report.id,kind:"business",title:report.title || report.fileName,origin:"Linked Golden Report · "+report.fileName,body,provenance:"business-context"});
      }
      // Do not even read or copy owner note bodies until explicitly enabled.
      if (options.notes) for (const n of input.notes.filter(n=>n.mindprintId===mp.id).slice(-6))
        add({id:n.id,kind:"notes",title:"Saved note",origin:"Owner-entered note · "+n.createdAt.slice(0,10),body:n.text,provenance:"owner-context"},n.mindprintId);
      if (options.reminders) for (const n of input.reminders.filter(n=>n.mindprintId===mp.id).slice(-6))
        add({id:n.id,kind:"reminders",title:"Saved reminder",origin:"Owner-entered reminder",body:n.title+" · "+n.at,provenance:"owner-context"},n.mindprintId);
      return {state:{...state,records:rows},detail:rows.length+" selected records from enabled context sources."};
    }},
    { id:"qualify",label:"Qualify and separate records",run(state) {
      const records = collectScopedContext(mp.id,state.records,allowed);
      return {state:{...state,records},detail:records.length+" bounded records retained; professional evidence, business records and owner context kept separate."};
    }},
    { id:"assemble",label:"Assemble the task document",run(state) {
      const packet = flattenPacket(input,state.records);
      return {state:{...state,packet},detail:packet.title+" assembled. Human review required before export."};
    }},
  ];
  return runLocalPlan<State>({records:[],packet:null},steps);
}
