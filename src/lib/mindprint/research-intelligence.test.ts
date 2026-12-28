import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {buildIntelligenceScene,type SceneRecord} from "./intelligence-view";
import {savedResearchFlow} from "./research-flow";
import {sourceForFlow,sourceRecordCount,intelligenceBrain,retainIntelligenceBrain,captureDocument} from "./research-intelligence";
import {sampleProfile,linkedReports,decisionText} from "../../../tests/report-ui/intelligence-view-sample";

describe("shared research and intelligence workspace",()=>{
  it("joins every eligible capture by exact saved ID and not repeated URL",()=>{
    const mp={...sampleProfile,sources:sampleProfile.sources.map(s=>({...s,url:"https://example.org/shared"}))};
    const scene=buildIntelligenceScene(mp,linkedReports),flow=savedResearchFlow(mp);
    expect(flow.sources).toHaveLength(2);
    for(const source of flow.sources){
      const row=sourceForFlow(scene,source);
      expect(row?.sourceKey).toBe(source.sourceKey);
      expect(row?.id).toBe("source:"+source.sourceKey!.slice(6));
      expect(captureDocument(mp,row?.sourceKey)?.id).toBe(source.sourceKey!.slice(6));
    }
    expect(sourceForFlow(scene,{label:flow.sources[0].label,url:flow.sources[0].url})).toBeUndefined();
    expect(sourceForFlow(scene,{...flow.sources[0],sourceKey:"saved:missing"})).toBeUndefined();
  });
  it("does not invent findings for a source-only capture or substitute another document",()=>{
    const mp={...sampleProfile,sources:[...sampleProfile.sources,{...sampleProfile.sources[0],id:"capture-only",name:"Additional capture",text:"Taylor Example.",url:"https://example.org/empty"}]};
    const scene=buildIntelligenceScene(mp,[]);
    const flow=savedResearchFlow(mp);
    const source=flow.sources.find(s=>s.sourceKey==="saved:capture-only")!;
    expect(sourceForFlow(scene,source)?.detail).toContain("No extracted professional record");
    expect(sourceRecordCount(scene,"saved:capture-only")).toBe(0);
    expect(captureDocument(mp,"saved:capture-only")?.text).toBe("Taylor Example.");
    expect(captureDocument(mp,"saved:missing")).toBeUndefined();
  });
  it("uses only real graph records and exact-capture brain edges",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const record=scene.records.find(r=>r.detail===decisionText)!;
    const brain=intelligenceBrain(scene.records,record.id);
    expect(brain.nodes.some(n=>n.id===record.id)).toBe(true);
    expect(brain.nodes.some(n=>n.id===sourceForFlow(scene,savedResearchFlow(sampleProfile).sources[0])?.id)).toBe(true);
    expect(brain.edges.length).toBeGreaterThan(0);
    for(const edge of brain.edges){
      const a=scene.records.find(r=>r.id===edge.a)!,b=scene.records.find(r=>r.id===edge.b)!;
      expect(a.sourceKey).toBe(b.sourceKey);
      expect(b.layer).toBe("sources");
    }
  });
  it("retains the identical sampled field while selecting visible evidence, even above the record limit",()=>{
    const records:SceneRecord[]=Array.from({length:80},(_,i)=>({id:"passage:"+String(i).padStart(3,"0"),layer:"work",title:"Record "+i,detail:"Documented work",provenance:"source-traceable",sourceName:"Example",year:null,terms:[]}));
    const initial=retainIntelligenceBrain(records,null);
    expect(initial.graph.nodes).toHaveLength(64);
    const visible=initial.graph.nodes[20].id;
    expect(retainIntelligenceBrain(records,visible,initial)).toBe(initial);
    const outside=records.find(r=>!initial.graph.nodes.some(n=>n.id===r.id))!;
    const expanded=retainIntelligenceBrain(records,outside.id,initial);
    expect(expanded).not.toBe(initial);
    expect(expanded.graph.nodes.some(n=>n.id===outside.id)).toBe(true);
    expect(retainIntelligenceBrain(records,expanded.graph.nodes[10].id,expanded)).toBe(expanded);
    const filtered=retainIntelligenceBrain(records.slice(0,10),null,expanded);
    expect(filtered.graph.nodes).toHaveLength(10);
  });
  it("uses the integrated profile entry and routes newly saved scans to it",()=>{
    const route=readFileSync(new URL("../../routes/_app.mindprints.$id.tsx",import.meta.url),"utf8");
    const scan=readFileSync(new URL("../../routes/_app.scan.tsx",import.meta.url),"utf8");
    expect(route).toContain("profileEntry openRequest=");
    expect(route).not.toContain("<SavedResearchFlowPanel");
    expect(scan).toContain('view: resumeAfterSave ? "resume" : "intelligence"');
  });
});
