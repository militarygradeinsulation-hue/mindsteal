import { describe, expect, it } from "vitest";
import { runLeakReasoning } from "../src/lib/mindprint/leak-reasoning";
import { issueDisplayTitle } from "../src/lib/mindprint/leak-intelligence";
import type { CompanyGoldenReport, Mindprint } from "../src/lib/mindprint/types";

const mp={id:"p",subject:{name:"Person",company:"Company"},evidence:[{id:"e",sourceId:"s",sourceName:"Interview",sourceUrl:"https://example.org",confidence:.62,rawExcerpt:"Operational handoffs require complete customer records.",normalizedSignal:"Operational handoffs",observationType:"observed"}]} as unknown as Mindprint;
const report={id:"r",fileName:"Report.pdf",matchedMindprintIds:["p"],findings:[{title:"Pages 1–2 source excerpts",summary:"[Page 1] Operational handoffs need complete customer records. [Page 2] Audit trail missing.",verified:false,evidence:[],recommendations:[]}],leaks:[]} as unknown as CompanyGoldenReport;
describe("saved Golden Report provenance",()=>{
  it("recovers literal page references without inventing confidence or verified facts",()=>{
    const [item]=runLeakReasoning(mp,[report]);
    expect(item.pageReferences).toEqual([1,2]);expect(item.recordKind).toBe("page_excerpt");
    expect(item.reportConfidence).toBeUndefined();expect(item.reportVerified).toBe(false);
    expect(item.evidence[0].confidence).toBe(.62);expect(item.verificationGaps.length).toBeGreaterThan(0);
    expect(issueDisplayTitle(item)).toBe("Operational handoffs need complete customer records.");
  });
  it("keeps all saved issues and all attributable matching passages inspectable",()=>{
    const findings=Array.from({length:40},(_,i)=>({...report.findings[0],title:"Issue "+i}));
    const leaks=Array.from({length:40},(_,i)=>({name:"Leak "+i,rootCause:"Operational handoffs require customer records"}));
    const evidence=Array.from({length:6},(_,i)=>({...mp.evidence[0],id:"e"+i}));
    const result=runLeakReasoning({...mp,evidence},[{...report,findings,leaks}]);
    expect(result).toHaveLength(80);expect(result[0].evidence).toHaveLength(6);
  });
  it("never uses an unreferenced passage or deleted/unlinked report",()=>{
    expect(runLeakReasoning({...mp,evidence:[{...mp.evidence[0],sourceId:"",sourceName:""}]},[report])[0].evidence).toEqual([]);
    expect(runLeakReasoning(mp,[{...report,deletedAt:"2026-11-07"}])).toEqual([]);
    expect(runLeakReasoning({...mp,id:"other"},[report])).toEqual([]);
  });
  it("keeps ownership missing even with unrelated observed workflow vocabulary",()=>{
    const verified={...report,findings:[{...report.findings[0],verified:true,evidence:["Original audit quote"]}],exposureLow:100};
    const [item]=runLeakReasoning(mp,[verified]);
    expect(item.verificationGaps.some(gap=>gap.includes("specific company issue"))).toBe(true);
  });
});