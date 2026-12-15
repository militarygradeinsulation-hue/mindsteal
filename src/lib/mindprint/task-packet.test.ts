import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { collectScopedContext, runLocalPlan, type ContextRecord } from "../aetheris/context-execution";
import { executeWorkspacePacket, type PacketInput } from "./task-packet";
import { workspaceContext, WORKSPACE_INTENTS } from "./intent-workspace";
import type { Mindprint, SourceDocument, EvidenceRecord, CompanyGoldenReport, Note, PrepReminder } from "./types";

const passage = "We implemented a customer feedback process in order to improve project delivery.";
const source: SourceDocument = { id:"source",name:"Professional statement",type:"linkedin_manual",text:passage,date:"2026-12-01",observationType:"user_provided",reliability:.8 };
const evidence: EvidenceRecord = {id:"evidence",sourceId:source.id,sourceType:source.type,sourceName:source.name,date:source.date,rawExcerpt:passage,normalizedSignal:"Documented work",signals:["fact.professional"],category:"execution",weight:1,recencyWeight:1,confidence:60,sourceReliability:.8,observationType:"user_provided"};
const report = (id:string): CompanyGoldenReport => ({
  id, title:"Company operations review",fileName:id+".txt",format:"txt",version:1,uploadedAt:"2026-12-01",
  executiveSummary:"Recorded company delivery issue "+id,findings:[],leaks:[],
} as unknown as CompanyGoldenReport);
const note = (id:string,mindprintId:string,text:string):Note => ({id,mindprintId,text,author:"Owner",createdAt:"2026-12-01",private:true});
const reminder = (id:string,mindprintId:string,title:string):PrepReminder => ({id,mindprintId,title,at:"2026-12-20"});
function sample():PacketInput {
  const mp = {id:"person",subject:{name:"Example Person",role:"Director",company:"Example Co",headline:""},
    sources:[source],evidence:[evidence,{...evidence,id:"fake",rawExcerpt:"Fabricated source quotation without a supporting passage."}],demo:false,
    snapshots:[],tags:[],goldenReportIds:["linked"]} as unknown as Mindprint;
  return {mp,context:workspaceContext(mp),intent:"meeting",query:"customer feedback",linkedReports:[{report:report("linked")},{report:report("unrelated")},{report:{...report("deleted"),matchedMindprintIds:["person"],deletedAt:"2026-12-02"}}],
    notes:[note("mine","person","My private meeting note"),note("other","other-person","Other person's confidential note")],
    reminders:[reminder("mine","person","Review project scope"),reminder("other","other-person","Other person's reminder")],
    options:{business:false,notes:false,reminders:false}};
}
function packet(input:PacketInput) {
  const result=executeWorkspacePacket(input);
  expect(result.ok).toBe(true);
  if (!result.ok || !result.state.packet) throw Error("Missing packet");
  return {packet:result.state.packet,receipts:result.receipts};
}

describe("shared scoped context contract",()=>{
  it("filters scope and categories, deduplicates records and rejects unsafe links",()=>{
    const row:ContextRecord<"evidence"|"notes"> = {id:"one",scope:"person",kind:"evidence",title:"Source",body:"Documented statement",origin:"Saved evidence",provenance:"source-traceable",url:"javascript:alert(1)"};
    const records=collectScopedContext("person",[row,row,{...row,id:"other",scope:"other-person"},{...row,id:"note",kind:"notes"},{...row,id:"credentials",url:"https://user:secret@example.org/"},{...row,id:"safe",url:"https://example.org/source"}],["evidence"]);
    expect(records.map(r=>r.id)).toEqual(["one","credentials","safe"]);
    expect(records[0].url).toBeUndefined();
    expect(records[1].url).toBeUndefined();
    expect(records[2].url).toBe("https://example.org/source");
  });
  it("records real execution outcomes and blocks subsequent steps on failure",()=>{
    let t=0;
    const result=runLocalPlan(0,[
      {id:"collect",label:"Collect",run:n=>({state:n+1,detail:"Collected"})},
      {id:"fail",label:"Fail",run:()=>{throw Error("secret should not appear");}},
      {id:"later",label:"Later",run:()=>{throw Error("must not run");}},
    ],()=>t++);
    expect(result.ok).toBe(false);
    expect(result.receipts.map(s=>s.status)).toEqual(["complete","failed","blocked"]);
    expect(result.receipts[0].elapsedMs).toBe(1);
    expect(JSON.stringify(result)).not.toContain("secret should not appear");
  });
});
describe("actual task document execution",()=>{
  it("assembles a source-backed meeting document with no optional private context",()=>{
    const input=sample();
    const before=JSON.stringify(input.mp);
    const result=packet(input);
    expect(result.receipts.map(s=>s.status)).toEqual(["complete","complete","complete","complete"]);
    expect(result.packet.text).toContain("Meeting preparation brief");
    expect(result.packet.text).toContain(passage);
    expect(result.packet.text).not.toContain("Fabricated source quotation");
    expect(result.packet.text).not.toContain("My private meeting note");
    expect(result.packet.text).not.toContain("Recorded company delivery issue");
    expect(result.packet.text).not.toContain("Review project scope");
    expect(result.packet.needsReview).toBe(true);
    expect(JSON.stringify(input.mp)).toBe(before);
  });
  it("includes only opted-in, explicitly linked records and labels their provenance",()=>{
    const input=sample();
    const result=packet({...input,options:{business:true,notes:true,reminders:true}}).packet;
    expect(result.text).toContain("Recorded company delivery issue linked");
    expect(result.text).toContain("My private meeting note");
    expect(result.text).toContain("Review project scope");
    expect(result.text).toContain("NOT PERSONAL EVIDENCE");
    expect(result.text).toContain("USER-PROVIDED CONTEXT, NOT VERIFIED FACTS");
    expect(result.text).not.toContain("Recorded company delivery issue unrelated");
    expect(result.text).not.toContain("Recorded company delivery issue deleted");
    expect(result.text).not.toContain("Other person's");
  });
  it("produces an honest research-gap plan when evidence is missing",()=>{
    const input=sample();
    const mp={...input.mp,sources:[],evidence:[]};
    const result=packet({...input,mp,context:workspaceContext(mp),intent:"research",query:"unmatchedzzzz"}).packet;
    expect(result.text).toContain("No source-traceable professional record is available");
    expect(result.text).toContain("No exact saved topic match");
    expect(result.text).toContain("PROPOSED RESEARCH STEPS");
    expect(result.text).not.toContain(passage);
    expect(result.text).not.toContain("unmatchedzzzz");
  });
  it("supports all seven existing objective categories",()=>{
    for (const definition of WORKSPACE_INTENTS) {
      const result=packet({...sample(),intent:definition.id}).packet;
      expect(result.nextActions).toEqual(definition.actions);
      expect(result.text).toContain("QUESTIONS TO DISCUSS");
      expect(result.text).toContain("REVIEW CHECKPOINT");
    }
  });
  it("requires review, detects changes and uses no network in the execution panel",()=>{
    const ui=readFileSync(new URL("../../components/mp/task-packet-panel.tsx",import.meta.url),"utf8");
    const workspace=readFileSync(new URL("../../components/mp/intent-workspace.tsx",import.meta.url),"utf8");
    expect(ui).toContain("const canExport = !!packet && reviewed");
    expect(ui).toContain("execution.key !== key");
    expect(ui).toContain("if (!packet || !canExport) return;");
    expect(ui).not.toContain("fetch(");
    expect(ui).not.toContain("sessionStorage");
    expect(workspace).toContain("<TaskPacketPanel");
  });
});
