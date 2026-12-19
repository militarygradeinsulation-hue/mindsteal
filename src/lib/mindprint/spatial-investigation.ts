import { LAYERS, SCENE_PAGE_SIZE, layerRecords, type SceneFilter, type SceneRecord, type LayerId } from "./intelligence-view";

export type Point3 = { x:number; y:number; z:number };
export type Camera = { yaw:number; pitch:number; zoom:number };
export const DEFAULT_CAMERA:Camera = {yaw:-.34,pitch:.24,zoom:1};
export const MAX_SPATIAL_RECORDS=40;
export type SpatialNode = {
  id:string; kind:"layer"|"record"; layer:LayerId; recordId?:string;
  title:string; subtitle:string; color:string; point:Point3;
};
export type SpatialEdge = {a:string;b:string;kind:"membership"|"capture"};
export type SpatialScene = {nodes:SpatialNode[];edges:SpatialEdge[];recordCount:number;availableCount:number};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const finite=(v:number,fallback:number)=>Number.isFinite(v)?v:fallback;
export function normalizeCamera(c:Camera):Camera{
  return {yaw:finite(c.yaw,0)%(2*Math.PI),pitch:clamp(finite(c.pitch,0),-1.15,1.15),zoom:clamp(finite(c.zoom,1),.65,4.5)};
}
/** Rotate true x/y/z positions around the scene origin and apply perspective.
 * No WebGL context or continuously running render loop is required. */
export function projectPoint(point:Point3,camera:Camera,width:number,height:number){
  const c=normalizeCamera(camera),cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch);
  const x=point.x*cy+point.z*sy;
  const z=-point.x*sy+point.z*cy;
  const y=point.y*cp-z*sp;
  const depth=point.y*sp+z*cp;
  const perspective=5.8/Math.max(2,5.8-depth);
  const scale=Math.min(Math.max(1,width),Math.max(1,height))*.29*c.zoom*perspective;
  return {x:width/2+x*scale,y:height/2-y*scale,depth,perspective};
}

export type Viewport = { camera:Camera; pan:{x:number;y:number} };
export type ViewportSize = { width:number;height:number };
/** A projected scene point must remain at the pointer during a wheel zoom.
 * Use the actual projection zoom, including layout scaling and its bounds.
 */
export function zoomViewportAt(view:Viewport,factor:number,anchor:{x:number;y:number},size:ViewportSize,viewScale=1,inset=0):Viewport{
  const camera=normalizeCamera({...view.camera,zoom:view.camera.zoom*finite(factor,1)});
  const prev=normalizeCamera({...view.camera,zoom:view.camera.zoom*viewScale}).zoom;
  const next=normalizeCamera({...camera,zoom:camera.zoom*viewScale}).zoom;
  const ratio=next/prev;
  const x=finite(anchor.x,size.width/2)-size.width/2-inset;
  const y=finite(anchor.y,size.height/2)-size.height/2;
  return {camera,pan:{x:x-(x-view.pan.x)*ratio,y:y-(y-view.pan.y)*ratio}};
}
export function panViewport(view:Viewport,dx:number,dy:number):Viewport{
  return {...view,pan:{x:view.pan.x+finite(dx,0),y:view.pan.y+finite(dy,0)}};
}

const hubPoint=(i:number):Point3=>{
  const theta=i*Math.PI/4+.25;
  return {x:Math.cos(theta)*1.06,y:i%2===0?.26:-.26,z:Math.sin(theta)*1.06};
};
const sourceOf=(r:SceneRecord)=>r.layer==="sources"?r.sourceKey:undefined;
export function buildSpatialScene(visible:readonly SceneRecord[],filter:SceneFilter,page:number,selectedId:string|null,trailIds:readonly string[]=[],steady=false,sourceOnly=false):SpatialScene{
  const selection=visible.find(r=>r.id===selectedId);
  const isolated=sourceOnly&&!!selection?.sourceKey;
  if(isolated)visible=visible.filter(r=>r.sourceKey===selection?.sourceKey);
  const byId=new Map(visible.map(r=>[r.id,r]));
  const selected=selectedId?byId.get(selectedId):undefined;
  const chosen=new Map<string,SceneRecord>();
  const add=(r:SceneRecord|undefined)=>{if(r&&chosen.size<MAX_SPATIAL_RECORDS)chosen.set(r.id,r);};
  // Preserve the selected record and any visible trace endpoints first.
  add(selected);
  for(const id of trailIds)add(byId.get(id));
  if(isolated){
    visible.filter(r=>r.layer==="sources").forEach(add);
    visible.forEach(add);
  }else if(steady){
    // Keep the context visible while paging or inspecting another layer.
    if(selected?.sourceKey)add(visible.find(r=>r.layer==="sources"&&r.sourceKey===selected.sourceKey));
    for(const layer of LAYERS)if(filter.layers.includes(layer.id))layerRecords(visible,layer.id).slice(0,3).forEach(add);
  }
  if(!isolated&&filter.focus){
    const list=layerRecords(visible,filter.focus);
    const start=Math.min(Math.max(0,Math.trunc(page)||0),Math.max(0,Math.ceil(list.length/SCENE_PAGE_SIZE)-1))*SCENE_PAGE_SIZE;
    list.slice(start,start+SCENE_PAGE_SIZE).forEach(add);
    if(selected?.sourceKey){
      const related=visible.filter(r=>r.sourceKey===selected.sourceKey);
      related.filter(r=>r.layer==="sources").forEach(add);
      related.slice(0,16).forEach(add);
    }
  }else if(!isolated){
    // A bounded overview sample. Full records remain in the layer pages.
    for(const layer of LAYERS)if(filter.layers.includes(layer.id))layerRecords(visible,layer.id).slice(0,4).forEach(add);
  }
  const sourceByKey=new Map(visible.flatMap(r=>sourceOf(r)?[[sourceOf(r)!,r] as const]:[]));
  for(const r of [...chosen.values()])if(r.sourceKey)add(sourceByKey.get(r.sourceKey));
  const nodes:SpatialNode[]=[];
  const edges:SpatialEdge[]=[];
  const layerIds=new Set([...(isolated?[]:filter.layers.filter(l=>steady||!filter.focus||l===filter.focus)),...Array.from(chosen.values(),r=>r.layer)]);
  for(const [i,layer] of LAYERS.entries()){
    if(!layerIds.has(layer.id))continue;
    const center=hubPoint(i),list=[...chosen.values()].filter(r=>r.layer===layer.id).sort((a,b)=>a.id.localeCompare(b.id));
    if(!list.length)continue;
    nodes.push({id:"layer:"+layer.id,kind:"layer",layer:layer.id,title:layer.short,subtitle:visible.filter(r=>r.layer===layer.id).length+" records",color:layer.color,point:center});
    for(const [j,r] of list.entries()){
      // A stable cluster in all three dimensions, not a force simulation.
      const a=j*2.399963+i*.6;
      const ring=.38+Math.min(.36,Math.floor(j/5)*.12);
      const point={x:center.x+Math.cos(a)*ring,y:center.y+(j%2===0?.48:-.48)+Math.sin(a)*.17,z:center.z+Math.sin(a)*ring};
      nodes.push({id:r.id,kind:"record",layer:r.layer,recordId:r.id,title:r.title,subtitle:r.year===null?(r.provenance==="review prompt"?"Review prompt":"Source context"):String(r.year),color:layer.color,point});
      edges.push({a:"layer:"+r.layer,b:r.id,kind:"membership"});
    }
  }
  for(const r of chosen.values()){
    if(!r.sourceKey||r.layer==="sources")continue;
    const source=sourceByKey.get(r.sourceKey);
    if(source&&chosen.has(source.id))edges.push({a:r.id,b:source.id,kind:"capture"});
  }
  return {nodes,edges,recordCount:chosen.size,availableCount:visible.length};
}

export type SourceTrail = {kind:"traceable";ids:string[];description:string} | {kind:"unavailable";ids:string[];description:string};
/** A route between records exists only via an exact saved capture. A shared
 * layer, keyword, publisher, name or URL does not establish a relationship. */
export function traceSourcePath(records:readonly SceneRecord[],fromId:string,toId?:string):SourceTrail{
  const from=records.find(r=>r.id===fromId);
  if(!from||!from.sourceKey)return {kind:"unavailable",ids:[],description:"Select a record linked to a saved source document."};
  const source=records.find(r=>r.layer==="sources"&&r.sourceKey===from.sourceKey);
  if(!source)return {kind:"unavailable",ids:[],description:"The saved source node is not available."};
  const start=from.id===source.id?[source.id]:[from.id,source.id];
  if(!toId||toId===source.id)return {kind:"traceable",ids:start,description:"Exact saved capture. This is source attribution, not independent corroboration."};
  const target=records.find(r=>r.id===toId);
  if(!target||target.id===from.id||target.sourceKey!==from.sourceKey)
    return {kind:"unavailable",ids:[],description:"No exact saved-capture link joins these records. No relationship is inferred."};
  return {kind:"traceable",ids:[...start,target.id],description:"Both records cite the same saved capture. This does not establish causation or independent confirmation."};
}
export function isTrailEdge(edge:SpatialEdge,ids:readonly string[]){
  return edge.kind==="capture"&&ids.some((id,i)=>i>0&&((ids[i-1]===edge.a&&id===edge.b)||(ids[i-1]===edge.b&&id===edge.a)));
}

/** Group dated evidence on an ordered axis. Undated captures occupy a separate lane. */
export function timeLayout(scene:SpatialScene,records:readonly SceneRecord[]){
 const dates=new Map(records.map(r=>[r.id,r.year]))
 const visibleYears=records.map(r=>r.year)
 const years=[...new Set(visibleYears)].sort((a,b)=>(a??Infinity)-(b??Infinity))
 const lanes=years.map((year,i)=>({year,x:years.length===1?0:(i/(years.length-1)-.5)*2.75}))
 const slots=new Map<string,number>()
 const positions=new Map<string,number>()
 for(const r of records){
  const key=r.layer+"/"+r.year
  const i=slots.get(key)??0
  positions.set(r.id,i)
  slots.set(key,i+1)
 }
 const nodes=scene.nodes.map(n=>{
  const layer=LAYERS.findIndex(l=>l.id===n.layer)
  const y=1.05-layer*.3
  if(n.kind==="layer")return {...n,point:{x:-1.86,y,z:0}}
  const lane=lanes.find(l=>l.year===(dates.get(n.id)??null))!
  const index=positions.get(n.id)??0
  return {...n,point:{x:lane.x,y:y+Math.sin(index*2.4)*.085,z:index===0?0:(index%2?1:-1)*Math.min(1.1,Math.ceil(index/2)*.21)}}
 })
 return {layout:{...scene,nodes},lanes}
}
