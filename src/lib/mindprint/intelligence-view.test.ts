import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { passageTitle } from "./evidence-record-title";
import { intelligenceBrain } from "./research-intelligence";
import { buildIntelligenceScene, defaultSceneFilter, filterScene, layerRecords, layoutScene, parseSceneCommand, recordedYear, relatedSceneRecords, SCENE_PAGE_SIZE, validateSavedView, type SceneRecord } from "./intelligence-view";
import { sampleProfile, linkedReports, decisionText, secondDecision } from "../../../tests/report-ui/intelligence-view-sample";

describe("source-backed Intelligence View",()=>{
  it("shows only traceable records, exact saved sources and explicitly linked business context",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const first=scene.records.find(r=>r.layer==="decisions"&&r.detail===decisionText);
    const second=scene.records.find(r=>r.layer==="decisions"&&r.detail===secondDecision);
    expect(first?.url).toBe("https://example.org/career");
    expect(second?.url).toBe("https://example.org/operations");
    expect(scene.records.every(r=>!r.detail.includes("invented an unsupported")&&!r.url?.includes("incorrect.example"))).toBe(true);
    expect(scene.records.filter(r=>r.layer==="business").map(r=>r.title)).toEqual(["Linked company review"]);
    expect(scene.records.find(r=>r.layer==="business")?.provenance).toBe("linked business record");
    expect(relatedSceneRecords(scene,first!).some(r=>r.layer==="sources"&&r.title==="Career interview")).toBe(true);
    expect(relatedSceneRecords(scene,first!).some(r=>r.detail===secondDecision)).toBe(false);
    expect(scene.records.some(r=>r.layer==="review"&&r.comparison?.length===2)).toBe(true);
  });
  it("preserves documented periods but does not turn unsupported dates into timeline records",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const career=scene.records.find(r=>r.layer==="history"&&r.title==="Operations Director");
    const undated=scene.records.find(r=>r.layer==="history"&&r.title==="Project Manager");
    expect(career?.year).toBe(2020);
    expect(career?.dateLabel).toBe("Recorded period: 2020 - 2023");
    expect(undated?.year).toBeNull();
    expect(undated?.detail).not.toContain("2011");
    const filtered=filterScene(scene,{...defaultSceneFilter(),through:2020,includeUndated:false});
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every(r=>r.year!==null&&r.year<=2020)).toBe(true);
    expect(filterScene(scene,{...defaultSceneFilter(),query:"delivery capacity"}).some(r=>r.detail===decisionText)).toBe(true);
    expect(recordedYear("unknown")).toBeNull();
    expect(recordedYear("2024-05-01")).toBe(2024);
  });
  it("recovers missing layers from saved source text even when dossier and evidence are empty",()=>{
    const text = [
      "## Experience",
      "Role: Operations Manager",
      "Company: Example Works",
      "Dates: 2021 - 2024",
      "## Education",
      "School: Example University",
      "Degree: Bachelor of Engineering",
      "## About",
      "Taylor Example chose the regional delivery strategy because customer demand increased.",
      "Example Works provides engineering services to regional customers.",
      "An unrelated person served as Finance Director at Other Company.",
      "Taylor Example might choose a different strategy in future.",
    ].join("\n");
    const profile={...sampleProfile,dossier:undefined,evidence:[],goldenReportIds:[],
      sources:[{...sampleProfile.sources[0],text,name:"Saved professional profile"}]};
    const scene=buildIntelligenceScene(profile,[]);
    expect(scene.records.some(r=>r.layer==="history"&&r.title==="Operations Manager"&&r.year===2021)).toBe(true);
    expect(scene.records.some(r=>r.layer==="history"&&r.title==="Example University")).toBe(true);
    expect(scene.records.some(r=>r.layer==="affiliations"&&r.title==="Example Works")).toBe(true);
    expect(scene.records.some(r=>r.layer==="decisions"&&r.detail.includes("customer demand increased"))).toBe(true);
    expect(scene.records.some(r=>r.layer==="business"&&r.detail.includes("engineering services"))).toBe(true);
    expect(scene.records.filter(r=>r.layer==="history").every(r=>!r.detail.includes("Other Company"))).toBe(true);
    expect(scene.records.filter(r=>r.layer==="decisions").every(r=>!r.detail.includes("might choose"))).toBe(true);
    expect(scene.records.filter(r=>["history","affiliations","decisions","business"].includes(r.layer)).every(r=>r.sourceKey==="saved:s-career")).toBe(true);
  });
  it("keeps saved capture links distinct when two captures have the same URL",()=>{
    const profile={...sampleProfile,sources:sampleProfile.sources.map(s=>({...s,url:"https://example.org/shared"}))};
    const scene=buildIntelligenceScene(profile,[]);
    const a=scene.records.find(r=>r.layer==="decisions"&&r.detail===decisionText);
    const b=scene.records.find(r=>r.layer==="decisions"&&r.detail===secondDecision);
    expect(a).toBeDefined();expect(b).toBeDefined();
    expect(a!.sourceKey).not.toBe(b!.sourceKey);
    expect(relatedSceneRecords(scene,a!).some(r=>r.id===b!.id)).toBe(false);
  });
});
describe("stable scene navigation",()=>{
  it("keeps scene nodes within the viewport, with a bounded page of records and no layout churn",()=>{
    const records:SceneRecord[]=Array.from({length:24},(_,i)=>({id:"r"+i,layer:"work",title:"Work record "+i,detail:"Saved document",provenance:"source-traceable",sourceName:"Source",year:2020+i%3,terms:[]}));
    const filter={...defaultSceneFilter(),focus:"work" as const};
    for(const [w,h] of [[390,350],[850,500],[280,300]]){
      const layout=layoutScene(records,filter,0,w,h);
      expect(layout.nodes).toHaveLength(SCENE_PAGE_SIZE);
      expect(layout.pageCount).toBe(3);
      expect(layout.nodes.every(n=>n.x-n.width/2>=0&&n.x+n.width/2<=w&&n.y-n.height/2>=0&&n.y+n.height/2<=h)).toBe(true);
      expect(layoutScene(records,filter,0,w,h)).toEqual(layout);
      expect(layoutScene(records,filter,1,w,h).nodes[0].id).toBe(layerRecords(records,"work")[8].id);
    }
  });
  it("interprets supported local commands and validates saved view settings",()=>{
    expect(parseSceneCommand("Show career")).toEqual({kind:"layer",layer:"history"});
    expect(parseSceneCommand("Show gaps")).toEqual({kind:"layer",layer:"review"});
    expect(parseSceneCommand("Show sources")).toEqual({kind:"layer",layer:"sources"});
    expect(parseSceneCommand("Where did you find that?")).toEqual({kind:"selected-source"});
    expect(parseSceneCommand("Find delivery")).toEqual({kind:"query",query:"delivery"});
    expect(parseSceneCommand("Through 2020")).toEqual({kind:"year",year:2020});
    expect(parseSceneCommand("Prepare for a meeting")).toEqual({kind:"meeting"});
    expect(parseSceneCommand("Tell me their home address")).toEqual({kind:"unsupported"});
    expect(validateSavedView({layers:["work","work"],focus:"history",through:2024,includeUndated:true,query:"private query"})).toEqual({layers:["work"],focus:null,through:2024,includeUndated:true});
    expect(validateSavedView({layers:["not-a-layer"],includeUndated:true})).toBeNull();
  });
  it("uses the real private profile route and does not add AI or network requests",()=>{
    const route=readFileSync(new URL("../../routes/_app.mindprints.$id.tsx",import.meta.url),"utf8");
    const component=readFileSync(new URL("../../components/mp/intelligence-view.tsx",import.meta.url),"utf8");
    expect(route).toContain("<IntelligenceView");
    expect(route).toContain("onAction={executeIntentAction}");
    expect(component).toContain("parseSceneCommand(raw)");
    expect(component).not.toContain("fetch(");
    expect(component).toContain("sessionStorage.setItem");
  });
});
describe("English evidence navigation headings",()=>{
  it("uses English topic labels rather than chopped Portuguese and Spanish source words",()=>{
    const examples=[
      ["A equipe precisa de liderança.","Team & leadership"],
      ["A obra caiu para o projeto.","Projects & delivery"],
      ["Anote todas as tarefas.","Tasks & execution"],
      ["O processo e o processamento variavam.","Process & workflow"],
      ["Utilizamos software e sistemas.","Software & systems"],
      ["Un equipo gestiona el proyecto.","Team & leadership"],
      ["Conte quantas vezes ocorreu.","Execution record"],
    ];
    for(const [text,label] of examples)expect(passageTitle({text,topic:"Execution",number:7})).toBe(label+" · 07");
    expect(passageTitle({text:"We chose a path because costs increased.",topic:"Execution",relation:"stated reason",number:12})).toBe("Stated reason · 12");
    expect(passageTitle({text:"Unmapped source words",topic:"unknown label",number:1})).toBe("Evidence record · 01");
  });
  it("preserves original evidence, citations, search and unique record headings",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const generated=scene.records.filter(r=>r.generatedTitle);
    expect(generated.length).toBeGreaterThan(0);
    expect(new Set(generated.map(r=>r.title)).size).toBe(generated.length);
    expect(generated.every(r=>/ · \d+$/.test(r.title))).toBe(true);
    for(const r of generated){
      expect(sampleProfile.sources.some(s=>s.url===r.url&&s.text.includes(r.detail))).toBe(true);
    }
    expect(filterScene(scene,{...defaultSceneFilter(),query:"delivery capacity"}).some(r=>r.detail===decisionText)).toBe(true);
    const brain=intelligenceBrain(scene.records,null);
    for(const node of brain.nodes)expect(node.title).toBe(scene.records.find(r=>r.id===node.id)?.title);
  });
  it("does not treat a generated English heading as an additional thinking signal",()=>{
    const record:SceneRecord={id:"passage:pt",layer:"work",title:"Team & leadership · 01",generatedTitle:true,detail:"A equipe precisa de liderança.",provenance:"source-traceable",sourceName:"Example interview",year:null,terms:["equipe"]};
    const node=intelligenceBrain([record],null).nodes[0];
    expect(node.zones?.map(z=>z.id)).toEqual(["act"]);
    expect(node.title).toBe(record.title);
    expect(record.detail).toBe("A equipe precisa de liderança.");
  });
});
