import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { compareRecordedValues, recommendNextAction, type RecordedValue, type ActionRule } from "../aetheris/reasoning-engine";
import { applyEvidenceReview, buildReasoningReview } from "./adaptive-reasoning";
import { objectiveTopicTerms, workspaceContext, intentPassages } from "./intent-workspace";
import { executeWorkspacePacket } from "./task-packet";
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";

const statement = "We changed our regional expansion plan";
const first = statement + " because customer feedback showed insufficient project delivery capacity.";
const second = statement + " because supply costs increased beyond our planned budget.";
const row = (value:string,sourceKey:string,scope="one",subject=statement):RecordedValue => ({
  scope,subject,field:"stated reason",value,sourceKey,sourceName:sourceKey,quote:subject+" because "+value,
});
function profile() {
  const docs:SourceDocument[] = [first,second].map((text,i)=>({id:"s"+i,type:"linkedin_manual",name:"Professional record "+i,url:"https://example.org/record/"+i,text,date:"2026-12-01",observationType:"user_provided",reliability:.8}));
  const evidence:EvidenceRecord[] = docs.map((s,i)=>({id:"e"+i,sourceId:s.id,sourceType:s.type,sourceName:s.name,sourceUrl:"https://incorrect.example/stale-citation",date:s.date,rawExcerpt:s.text,normalizedSignal:"Documented work",category:"execution",signals:["fact.professional"],weight:1,recencyWeight:1,confidence:65,observationType:"user_provided",sourceReliability:.8}));
  return {id:"one",subject:{name:"Example Professional",role:"Director",company:"Example Co",headline:""},sources:docs,evidence:[...evidence,{...evidence[0],id:"fake",rawExcerpt:"We invented an unsupported explanation for the expansion plan."}],demo:false,tags:[],snapshots:[]} as unknown as Mindprint;
}
describe("portable reasoning contract",()=>{
  it("compares different literal values for the same recorded event, not unrelated statements",()=>{
    const records=[row("delivery capacity","publisher-a"),row("supply costs","publisher-b"),row("other","publisher-c","another"),row("unrelated","publisher-d","one","We created an unrelated project")];
    const result=compareRecordedValues("one",records);
    expect(result).toHaveLength(1);
    expect(result[0].records.map(x=>x.value)).toEqual(["delivery capacity","supply costs"]);
    expect(compareRecordedValues("one",[row("A","same"),row("B","same")])).toEqual([]);
    expect(compareRecordedValues("one",[row("A","first"),row(" a ","second")])).toEqual([]);
  });
  it("preserves a cross-source pair even when one source contains many different values",()=>{
    const records=[...Array.from({length:8},(_,i)=>row("value "+i,"one-source")),row("value 0","other-source")];
    const result=compareRecordedValues("one",records);
    expect(new Set(result[0].records.map(r=>r.sourceKey)).size).toBeGreaterThanOrEqual(2);
    expect(result[0].records.length).toBeLessThanOrEqual(4);
  });
  it("only recommends available allowlisted actions and does not default to paid execution",()=>{
    type A="local"|"research";
    const rules:ActionRule<A>[]=[{action:"research",label:"Research",mode:"provider",available:true,reason:"Confirm first."},{action:"local",label:"Review",mode:"local",available:true,reason:"Local."}];
    expect(recommendNextAction<A>(["research","local"],[],rules)?.action).toBe("local");
    expect(recommendNextAction<A>(["research"],[],rules)).toBeNull();
    const gap={id:"missing",title:"Missing record",detail:"No evidence.",importance:"blocking" as const,suggestedAction:"research" as const,question:"Which source?"};
    expect(recommendNextAction<A>(["local"],[gap],rules)?.action).toBe("local");
    expect(recommendNextAction<A>(["research","local"],[gap],rules)?.action).toBe("research");
  });
});
describe("Mindprint objective-specific reasoning",()=>{
  it("uses the actual saved source URL, never a stale citation or fabricated excerpt",()=>{
    const context=workspaceContext(profile());
    expect(context.findings.some(f=>f.evidence.rawExcerpt===first)).toBe(true);
    expect(context.findings.every(f=>f.evidence.sourceUrl?.startsWith("https://example.org/record/"))).toBe(true);
    expect(context.findings.some(f=>f.evidence.rawExcerpt.includes("invented"))).toBe(false);
    const review=buildReasoningReview(context,"meeting","regional expansion",0);
    expect(review.matchedCount).toBeGreaterThanOrEqual(2);
    expect(review.comparisons.some(c=>c.records.some(r=>r.quote===first)&&c.records.some(r=>r.quote===second))).toBe(true);
    expect(review.gaps.some(g=>g.id==="differences")).toBe(true);
  });
  it("distinguishes general objectives, missing topics and deliberate evidence exclusions",()=>{
    const context=workspaceContext(profile());
    expect(objectiveTopicTerms("Prepare for a meeting")).toEqual([]);
    expect(intentPassages(context.findings,"meeting","unrelatedzzzz").matchedTopic).toBe(false);
    const missing=buildReasoningReview(context,"meeting","unrelatedzzzz",0);
    expect(missing.gaps.some(g=>g.id==="topic")).toBe(true);
    expect(missing.recommendation?.action).toBe("research");
    const reviewed=applyEvidenceReview(context,context.findings.map(f=>f.evidence.id));
    expect(reviewed.findings).toEqual([]);
    expect(context.findings.length).toBeGreaterThan(0);
    const review=buildReasoningReview(reviewed,"meeting","regional expansion",0);
    expect(review.comparisons).toEqual([]);
    expect(review.gaps.some(g=>g.id==="selection")).toBe(true);
    expect(review.recommendation?.action).toBe("evidence");
  });
  it("adds reasoning receipts and source-account differences to the actual reviewed task document",()=>{
    const mp=profile(),context=workspaceContext(mp);
    const result=executeWorkspacePacket({mp,context,intent:"meeting",query:"regional expansion",linkedReports:[],notes:[],reminders:[],options:{business:false,notes:false,reminders:false}});
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error("Execution failed");
    expect(result.receipts.map(r=>r.id)).toEqual(["collect","qualify","reason","assemble"]);
    expect(result.state.packet?.text).toContain("RECORDED ACCOUNTS TO COMPARE");
    expect(result.state.packet?.text).toContain("not confirmed contradictions");
    expect(result.state.packet?.text).toContain(first);
    const excluded=applyEvidenceReview(context,context.findings.filter(f=>f.evidence.rawExcerpt===first).map(f=>f.evidence.id));
    const revised=executeWorkspacePacket({mp,context:excluded,intent:"meeting",query:"regional expansion",linkedReports:[],notes:[],reminders:[],options:{business:false,notes:false,reminders:false}});
    expect(revised.ok).toBe(true);
    if (!revised.ok) throw Error("Execution failed");
    expect(revised.state.packet?.text).not.toContain(first);
    expect(revised.state.packet?.text).toContain("User-adjusted selection");
  });
  it("wires the review into the real workspace with user-controlled actions",()=>{
    const ui=readFileSync(new URL("../../components/mp/intent-workspace.tsx",import.meta.url),"utf8");
    const review=readFileSync(new URL("../../components/mp/reasoning-review-panel.tsx",import.meta.url),"utf8");
    expect(ui).toContain("<ReasoningReviewPanel");
    expect(ui).toContain("applyEvidenceReview(baseContext, excludedIds)");
    expect(ui).toContain("query={topic}");
    expect(review).toContain("onAction(recommendation.action)");
    expect(review).not.toContain("fetch(");
    expect(review).not.toContain("sessionStorage");
  });
});
