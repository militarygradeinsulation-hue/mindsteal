import { describe, expect, it } from "vitest";
import { intakeFlow, savedResearchFlow, isActiveResearchPhase, sourceFieldConnections } from "./research-flow";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";

describe("connected research visualization",()=>{
  it("does not invent progress, identity scores or source activity during a pending request",()=>{
    const flow=intakeFlow({name:"Taylor Example",phase:"searching",ready:14,stats:{discovered:100,attributed:10,forReview:2,queries:23},sources:[{label:"Previous source"}]});
    expect(flow.metrics).toEqual([]);
    expect(flow.sources).toEqual([]);
    expect(flow.completed).toBe(0);
    expect(flow.mapped).toBe(false);
  });
  it("preserves actual result counts and omits missing telemetry",()=>{
    const flow=intakeFlow({name:"Taylor Example",phase:"review",ready:3,stats:{discovered:7,attributed:2,autoAdded:1,forReview:4,queries:5,excluded:2}});
    expect(flow.metrics).toEqual([
      {label:"Search requests",value:5},{label:"Candidates discovered",value:7},
      {label:"Auto-attached",value:1},{label:"Awaiting review",value:4},
      {label:"Excluded",value:2},{label:"Ready text inputs",value:3},
    ]);
    expect(flow.mapped).toBe(false);
    expect(flow.completed).toBe(1);
  });
  it("does not treat extracted records or a cloud-save attempt as a saved brain",()=>{
    const flow=intakeFlow({name:"Taylor Example",phase:"saving",ready:2,extracted:7});
    expect(flow.metrics).toEqual([{label:"Text documents",value:2},{label:"Extracted signals (before review)",value:7}]);
    expect(flow.completed).toBe(3);
    expect(flow.mapped).toBe(false);
  });
  it("derives the saved view from identity-bound captures and exact passages, not fabricated source data",()=>{
    const flow=savedResearchFlow(sampleProfile);
    expect(flow.name).toBe(sampleProfile.subject.name);
    expect(flow.mapped).toBe(true);
    expect(flow.metrics.find(m=>m.label==="Saved text sources")?.value).toBe(2);
    expect(flow.metrics.find(m=>m.label==="Traceable passages")?.value).toBeGreaterThan(0);
    expect(flow.sources.map(s=>s.url)).toEqual(sampleProfile.sources.map(s=>s.url));
    expect(JSON.stringify(flow)).not.toMatch(/unsupported professional accomplishment|incorrect\.example/);
    const empty=savedResearchFlow({...sampleProfile,sources:[],evidence:[]});
    expect(empty.mapped).toBe(false);
    expect(empty.metrics.find(m=>m.label==="Traceable passages")?.value).toBe(0);
  });
  it("animates only the pending phases and never exposes source links during discovery",()=>{
    expect(["searching","extracting","saving"].every(p=>isActiveResearchPhase(p as "searching"|"extracting"|"saving"))).toBe(true);
    expect(isActiveResearchPhase("review")).toBe(false);
    expect(isActiveResearchPhase("limited")).toBe(false);
    expect(isActiveResearchPhase("saved")).toBe(false);
    const connections=[{from:"intake:a",to:"intake:b",signals:["decision.test"]}];
    expect(intakeFlow({name:"Taylor Example",phase:"searching",connections}).connections).toEqual([]);
    expect(intakeFlow({name:"Taylor Example",phase:"saving",connections}).connections).toEqual(connections);
  });
  it("connects two actual distinct passages with a shared extracted signal",()=>{
    const records=sampleProfile.evidence.slice(0,2).map(e=>({...e,signals:["decision.review"]}));
    expect(sourceFieldConnections(sampleProfile.sources,records)).toEqual([
      {from:"intake:s-career",to:"intake:s-decision",signals:["decision.review"]},
    ]);
    expect(sourceFieldConnections(sampleProfile.sources,[records[0],{...records[1],rawExcerpt:"This claim is not present in the captured document."}])).toEqual([]);
    expect(sourceFieldConnections(sampleProfile.sources,[records[0],{...records[1],observationType:"inferred"}])).toEqual([]);
    expect(sourceFieldConnections(sampleProfile.sources,sampleProfile.evidence)).toEqual([]);
    expect(sourceFieldConnections(sampleProfile.sources.map(s=>({...s,url:"https://example.org/same"})),records)).toEqual([]);
  });

});
