import { describe, expect, it } from "vitest";
import { contextualFindings, contextualLink, contextBranches, contextSourceCount, rankContext, relatedContext } from "./adaptive-context";
import { askMindprint } from "./generators";
import { buildModel } from "./model";
import { buildThinkingGraph } from "./thinking-graph";
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";

const reason = "We changed our expansion plan because customer feedback showed that our existing market was underserved.";
const purpose = "We implemented a customer feedback process in order to improve project delivery.";
const junk = "This category only includes cookies that ensures basic functionalities and security features of the website.";
const source = (id:string,text:string):SourceDocument => ({
  id,text,name:"User-provided professional statement",type:"linkedin_manual",date:"2026-12-01",observationType:"user_provided",reliability:.8,
});
const record = (s:SourceDocument, excerpt=s.text):EvidenceRecord => ({
  id:"ev-"+s.id,sourceId:s.id,sourceType:s.type,sourceName:s.name,date:s.date,rawExcerpt:excerpt,
  normalizedSignal:"Documented work",category:"execution",signals:["fact.professional"],weight:1,
  recencyWeight:1,confidence:60,sourceReliability:.8,observationType:"user_provided",
});
const profile = (sources:SourceDocument[], evidence:EvidenceRecord[]):Mindprint => ({
  id:"person",demo:false,subject:{name:"Example Person",role:"Director",company:"Example Company",headline:""},
  sources,evidence,snapshots:[],tags:[],
} as unknown as Mindprint);

describe("person-first adaptive context",()=>{
  it("retains verbatim reasons, purposes and contrasts without inferring hypothetical causation",()=>{
    expect(contextualLink(reason)).toEqual({kind:"stated reason",statement:"We changed our expansion plan",context:"customer feedback showed that our existing market was underserved."});
    expect(contextualLink(purpose)?.kind).toBe("stated purpose");
    expect(contextualLink("We planned to expand our operations, but the team decided to improve current delivery.")).toMatchObject({kind:"contrast"});
    expect(contextualLink("We might change our expansion plan because customer feedback could change our priorities.")).toBeUndefined();
    expect(contextualLink(junk)).toBeUndefined();
  });
  it("works without a Golden Report and excludes forged or boilerplate quotations",()=>{
    const a=source("a",reason), b=source("b",purpose), c=source("c",junk);
    const mp=profile([a,b,c],[record(a),record(b),record(c),record(a,"We invented a fabricated professional quotation.")]);
    const f=contextualFindings(mp);
    expect(f.some(x=>x.evidence.rawExcerpt===reason)).toBe(true);
    expect(f.every(x=>x.evidence.rawExcerpt!==junk && !x.evidence.rawExcerpt.includes("fabricated"))).toBe(true);
    expect(contextBranches(f,"decisions").map(b=>b.label)).toContain("Stated reasons");
    expect(rankContext(f,"understand","customer feedback").length).toBeGreaterThan(0);
    expect(rankContext(f,"understand","unrelatedzxq")).toEqual([]);
    expect(contextSourceCount(f)).toBe(2);
    expect(askMindprint("customer feedback",mp).answer).toContain("relevant saved passage");
    expect(askMindprint("unrelatedzxq",mp).evidence).toEqual([]);
    expect(Object.values(buildThinkingGraph(mp,buildModel(mp)).details).some(d=>d.label==="Stated reasons")).toBe(true);
    expect(mp.attachedGoldenReports).toBeUndefined();
  });
  it("does not link unrelated passages or discard later evidence",()=>{
    const a=source("a",reason), b=source("b",purpose);
    const more=Array.from({length:30},(_,i)=>source("x"+i,"We implemented project delivery process number "+i+" for our regional customers."));
    const mp=profile([a,b,...more],[record(a),record(b),...more.map(s=>record(s))]);
    const f=contextualFindings(mp);
    expect(f.length).toBeGreaterThanOrEqual(32);
    const first=f.find(x=>x.evidence.rawExcerpt===reason)!;
    expect(relatedContext(first,f).some(x=>x.finding.evidence.rawExcerpt===purpose)).toBe(true);
    expect(relatedContext(first,f).some(x=>x.finding.evidence.rawExcerpt.includes("regional customers"))).toBe(false);
    expect(contextBranches(f,"understand").flatMap(x=>x.rows)).toHaveLength(f.length);
  });
});
