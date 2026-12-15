import {describe,expect,it} from "vitest";
import {buildLifeTrail,type Moment} from "./life-trail";
import {eventBranches,savedEventSource,timelineGroups,anchoredTimelineScroll} from "./trail-branches";
import {brainShell,brainSdf,snapToBrain,curveBetween,cockpitHeight,cockpitX} from "./mockup-spatial-geometry";
import {sampleProfile} from "../../../tests/report-ui/intelligence-view-sample";
const event=(id:string,more:Partial<Moment>={}):Moment=>({id,kind:"Work",title:id,detail:"Recorded professional event",date:"2020",source:"Example",origin:"Profile",...more});
describe("4D event explorer",()=>{
  it("distinguishes source and date branches without assigning causation",()=>{
    const a=event("a",{sourceKey:"saved:1",detail:"Regional expansion and delivery capacity"});
    const b=event("b",{sourceKey:"saved:1",date:"2024"});
    const c=event("c",{sourceKey:"saved:2",date:"2020"});
    const d=event("d",{sourceKey:"saved:3",date:"2025",detail:"Regional expansion and delivery capacity"});
    const e=event("e",{sourceKey:"saved:4",date:"2026",detail:"Other unrelated facts"});
    const branches=eventBranches([a,b,c,d,e],a);
    expect(branches.map(x=>[x.moment.id,x.kind])).toEqual([["b","Same saved source"],["c","Same year"],["d","Shared terminology"]]);
    expect(branches[0].explanation).toContain("does not establish causation");
  });
  it("retrieves the exact saved document and does not substitute another capture",()=>{
    const rows=buildLifeTrail(sampleProfile);
    const record=rows.find(x=>x.sourceKey==="saved:s-career")??rows.find(x=>x.sourceKey);
    expect(record).toBeDefined();
    const doc=savedEventSource(sampleProfile,record);
    expect(doc?.id).toBe(record!.sourceKey!.slice(6));
    expect(savedEventSource(sampleProfile,{...record!,sourceKey:"saved:does-not-exist"})).toBeUndefined();
    expect(savedEventSource(sampleProfile,{...record!,origin:"Private entry"})).toBeUndefined();
  });
  it("groups events by actual year, retains undated records and anchors scroll zoom",()=>{
    const grouped=timelineGroups([event("a",{date:"2024-01-01"}),event("b",{date:""}),event("c",{date:"2012"}),event("d",{date:"2024"})]);
    expect(grouped.map(x=>[x.year,x.events.length])).toEqual([["2012",1],["2024",2],["Undated",1]]);
    expect(anchoredTimelineScroll(100,50,500,1000)).toBe(250);
  });
  it("ports the original dense surface and curved paths with finite terrain coordinates",()=>{
    const shell=brainShell();
    expect(shell.n).toBeGreaterThan(8000);
    expect(brainShell()).toBe(shell);
    const p=snapToBrain(.5,.2),q=snapToBrain(-.5,.2,-1);
    expect(p.z).toBeGreaterThan(0);expect(q.z).toBeLessThan(0);
    expect(Math.abs(brainSdf(p.x,p.y,p.z))).toBeLessThan(.1);
    const curve=curveBetween(p,q);
    expect(curve).toHaveLength(25);
    expect(curve[0]).toEqual(p);expect(curve[24]).toEqual(q);
    expect(Number.isFinite(cockpitHeight(cockpitX(120),120))).toBe(true);
  });
});