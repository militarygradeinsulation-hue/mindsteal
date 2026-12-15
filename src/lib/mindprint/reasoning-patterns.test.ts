import { describe,it,expect } from "vitest";
import { languageMarkers,recordPatternEntries,selfPatternEntries,summarizePatterns,patternPoint } from "./reasoning-patterns";
import { buildIntelligenceScene } from "./intelligence-view";
import { intelligenceBrain } from "./research-intelligence";
import { blankNote,mergeTrailNotes,notesForVaultSave } from "./trail-notes";
import { buildLifeTrail } from "./life-trail";
import { buildIModel } from "./i-model";
import { sampleProfile,linkedReports,decisionText } from "../../../tests/report-ui/intelligence-view-sample";
const note={...blankNote,id:"trail_self_test",mindprintId:sampleProfile.id,updatedAt:"2025-03-10T13:00:00Z",title:"Conversation statement",event:"I chose this plan because customer feedback showed a problem. I will test alternatives and verify the result.",source:"Self-reflection conversation",reflection:true};
describe("living evidence patterns",()=>{
  it("reports only literal markers and keeps one passage per wording",()=>{
    expect(languageMarkers("I chose this because evidence supported it. I will test the alternatives.").map(m=>m.id)).toEqual(["reason","alternatives","evidence","plans"]);
    expect(languageMarkers("A blue chair.")).toEqual([]);
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const entries=recordPatternEntries(scene.records);
    expect(entries.some(e=>e.text===decisionText&&e.markers.some(m=>m.marker.toLowerCase()==="because"))).toBe(true);
    expect(entries.every(e=>e.sourceKey&&e.recordId&&e.markers.every(m=>e.text.includes(m.marker)))).toBe(true);
    expect(recordPatternEntries([...scene.records,...scene.records])).toEqual(entries);
  });
  it("keeps endpoints in the graph and reserves the selected record with its exact saved source",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const rec=scene.records.find(r=>r.detail===decisionText)!;
    const graph=intelligenceBrain(scene.records,rec.id);
    expect(graph.nodes.some(n=>n.id===rec.id&&n.category==="Stated reasons")).toBe(true);
    expect(graph.edges.some(e=>e.a===rec.id&&e.b==="source:s-career")).toBe(true);
    expect(graph.edges.every(e=>graph.nodes.some(n=>n.id===e.a)&&graph.nodes.some(n=>n.id===e.b))).toBe(true);
    expect(patternPoint(rec.detail,{x:0,y:0,z:1},rec.id)).toEqual(patternPoint(rec.detail,{x:1,y:1,z:-1},rec.id));
  });
  it("keeps consented statements private, separate from event dates and model-generated content",()=>{
    const notes=mergeTrailNotes([note,{...note,id:"trail_other_test",mindprintId:"other"}]);
    expect(selfPatternEntries(notes,sampleProfile.id)).toHaveLength(1);
    expect(selfPatternEntries(notes,"none")).toHaveLength(0);
    expect(summarizePatterns(selfPatternEntries(notes,sampleProfile.id)).find(p=>p.id==="reason")?.entries).toHaveLength(1);
    expect(buildLifeTrail(sampleProfile,notes).some(r=>r.id===note.id)).toBe(false);
    const removed=notesForVaultSave([sampleProfile],notes,[{...note,deleted:true}]);
    expect(selfPatternEntries(removed,sampleProfile.id)).toEqual([]);
    expect(JSON.stringify(removed)).not.toContain(note.event);
    const privateExport=buildIModel(sampleProfile,{trailNotes:notes},{privateContext:true,self:true,archive:true});
    const otherExport=buildIModel(sampleProfile,{trailNotes:notes},{privateContext:true,self:false,archive:true});
    expect(JSON.stringify(privateExport)).toContain(note.event);
    expect(JSON.stringify(otherExport)).not.toContain(note.event);
  });
});
