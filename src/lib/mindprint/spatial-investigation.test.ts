import { describe,expect,it } from "vitest";
import { buildIntelligenceScene,defaultSceneFilter,filterScene,parseSceneCommand,type SceneRecord } from "./intelligence-view";
import { buildSpatialScene,DEFAULT_CAMERA,MAX_SPATIAL_RECORDS,normalizeCamera,projectPoint,traceSourcePath,isTrailEdge,zoomViewportAt,panViewport } from "./spatial-investigation";
import { sampleProfile,linkedReports,decisionText,secondDecision } from "../../../tests/report-ui/intelligence-view-sample";

describe("spatial geometry",()=>{
  it("projects true depth and rotates without changing source data",()=>{
    const point={x:1,y:.3,z:.7};
    const front=projectPoint(point,DEFAULT_CAMERA,800,460);
    const side=projectPoint(point,{...DEFAULT_CAMERA,yaw:1.4},800,460);
    expect(front.x).not.toBe(side.x);
    expect(front.depth).not.toBe(side.depth);
    expect(projectPoint({...point,z:-.7},DEFAULT_CAMERA,800,460)).not.toEqual(front);
    expect(normalizeCamera({yaw:NaN,pitch:8,zoom:-1})).toEqual({yaw:0,pitch:1.15,zoom:.65});
  });
  it("zooms around a pointer with existing pan, layout scale and inset",()=>{
    const size={width:800,height:460},scale=.84,inset=24,point={x:.7,y:.4,z:.2};
    const view={camera:DEFAULT_CAMERA,pan:{x:30,y:-20}};
    const p=projectPoint(point,{...view.camera,zoom:view.camera.zoom*scale},size.width,size.height);
    const anchor={x:p.x+view.pan.x+inset,y:p.y+view.pan.y};
    const next=zoomViewportAt(view,1.6,anchor,size,scale,inset);
    const q=projectPoint(point,{...next.camera,zoom:next.camera.zoom*scale},size.width,size.height);
    expect(q.x+next.pan.x+inset).toBeCloseTo(anchor.x,6);
    expect(q.y+next.pan.y).toBeCloseTo(anchor.y,6);
    expect(zoomViewportAt(next,100,anchor,size).camera.zoom).toBe(4.5);
    expect(panViewport(next,5,-7).pan).toEqual({x:next.pan.x+5,y:next.pan.y-7});
  });
  it("bounds the visible graph and retains exact trace endpoints",()=>{
    const records:SceneRecord[]=Array.from({length:100},(_,i)=>({id:"r"+i,layer:"work",title:"Professional record "+i,detail:"Source record",provenance:"source-traceable",sourceName:"Capture",sourceKey:"saved:one",year:2020,terms:[]}));
    const source:SceneRecord={id:"source:one",layer:"sources",title:"Saved capture",detail:"Linked records",provenance:"source-traceable",sourceName:"Capture",sourceKey:"saved:one",year:2020,terms:[]};
    const visible=[...records,source];
    const filter={...defaultSceneFilter(),focus:"work" as const};
    const graph=buildSpatialScene(visible,filter,0,"r99",["r99",source.id,"r98"]);
    expect(graph.recordCount).toBeLessThanOrEqual(MAX_SPATIAL_RECORDS);
    expect(graph.nodes.some(n=>n.recordId==="r99")).toBe(true);
    expect(graph.nodes.some(n=>n.recordId==="r98")).toBe(true);
    expect(graph.nodes.some(n=>n.recordId===source.id)).toBe(true);
    expect(graph.nodes.every(n=>Object.values(n.point).every(Number.isFinite))).toBe(true);
    expect(graph).toEqual(buildSpatialScene(visible,filter,0,"r99",["r99",source.id,"r98"]));
    expect(graph.edges.some(e=>isTrailEdge(e,["r99",source.id,"r98"]))).toBe(true);
    expect(graph.edges.every(e=>graph.nodes.some(n=>n.id===e.a)&&graph.nodes.some(n=>n.id===e.b))).toBe(true);
    const withoutSources=buildSpatialScene(records,{...filter,layers:["work"]},0,"r99",["r99",source.id]);
    expect(withoutSources.nodes.some(n=>n.id===source.id)).toBe(false);
    expect(withoutSources.edges.some(e=>e.kind==="capture")).toBe(false);
  });
});
describe("source investigation",()=>{
  it("joins professional records only through their exact saved document",()=>{
    const scene=buildIntelligenceScene(sampleProfile,linkedReports);
    const a=scene.records.find(r=>r.detail===decisionText)!;
    const b=scene.records.find(r=>r.detail===secondDecision)!;
    const source=scene.records.find(r=>r.layer==="sources"&&r.sourceKey===a.sourceKey)!;
    const related=scene.records.find(r=>r.id!==a.id&&r.layer==="history"&&r.sourceKey===a.sourceKey)!;
    const path=traceSourcePath(scene.records,a.id,related.id);
    expect(path.kind).toBe("traceable");
    expect(path.ids).toEqual([a.id,source.id,related.id]);
    expect(traceSourcePath(scene.records,a.id,b.id).kind).toBe("unavailable");
    expect(traceSourcePath(scene.records,source.id,related.id).ids).toEqual([source.id,related.id]);
    expect(traceSourcePath(scene.records,a.id).ids).toEqual([a.id,source.id]);
    expect(traceSourcePath(scene.records,"missing").kind).toBe("unavailable");
    const visible=filterScene(scene,defaultSceneFilter());
    const graph=buildSpatialScene(visible,{...defaultSceneFilter(),focus:a.layer},0,a.id,path.ids);
    expect(graph.edges.filter(e=>isTrailEdge(e,path.ids))).toHaveLength(2);
    expect(graph.edges.some(e=>e.kind==="capture"&&e.a===a.id&&e.b===b.id)).toBe(false);
    const isolated=buildSpatialScene(visible,defaultSceneFilter(),0,a.id,[b.id],true,true);
    expect(isolated.nodes.filter(n=>n.recordId).every(n=>visible.find(r=>r.id===n.recordId)?.sourceKey===a.sourceKey)).toBe(true);
    expect(isolated.nodes.some(n=>n.id===source.id)).toBe(true);
    expect(isolated.nodes.some(n=>n.id===b.id)).toBe(false);
  });
  it("registers local view and path commands",()=>{
    expect(parseSceneCommand("Open spatial view")).toEqual({kind:"spatial"});
    expect(parseSceneCommand("2D map")).toEqual({kind:"map"});
    expect(parseSceneCommand("Trace source")).toEqual({kind:"trace"});
    expect(parseSceneCommand("Clear trace")).toEqual({kind:"clear-trace"});
  });
});
