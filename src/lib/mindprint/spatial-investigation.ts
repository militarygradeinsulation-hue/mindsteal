import { LAYERS, SCENE_PAGE_SIZE, layerRecords, type SceneFilter, type SceneRecord, type LayerId } from "./intelligence-view";

export type Point3 = { x:number; y:number; z:number };
export type Camera = { yaw:number; pitch:number; zoom:number; panX?:number; panY?:number };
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
  return {yaw:finite(c.yaw,0)%(2*Math.PI),pitch:clamp(finite(c.pitch,0),-1.15,1.15),zoom:clamp(finite(c.zoom,1),.65,4.5),panX:clamp(finite(c.panX??0,0),-3,3),panY:clamp(finite(c.panY??0,0),-3,3)};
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
  return {x:width/2+x*scale+(c.panX??0)*width,y:height/2-y*scale+(c.panY??0)*height,depth,perspective};
}

/** Zoom about a screen point, including the existing camera offset. The same
 * scene point stays beneath the cursor until a safety clamp is reached. */
export function zoomCameraAt(camera:Camera,factor:number,x:number,y:number,width:number,height:number):Camera{
  const c=normalizeCamera(camera);
  const next=normalizeCamera({...c,zoom:c.zoom*finite(factor,1)});
  const ratio=next.zoom/c.zoom;
  const ax=finite(x,width/2)/Math.max(1,width)-.5,ay=finite(y,height/2)/Math.max(1,height)-.5;
  return normalizeCamera({...next,panX:ax-((ax-(c.panX??0))*ratio),panY:ay-((ay-(c.panY??0))*ratio)});
}
export function panCamera(camera:Camera,dx:number,dy:number,width:number,height:number):Camera{
  return normalizeCamera({...camera,panX:(camera.panX??0)+finite(dx,0)/Math.max(1,width),panY:(camera.panY??0)+finite(dy,0)/Math.max(1,height)});
}
export function centerCameraOn(camera:Camera,point:Point3,width:number,height:number):Camera{
  const c=normalizeCamera({...camera,zoom:Math.max(camera.zoom,1.55)});
  const p=projectPoint(point,c,width,height);
  return panCamera(c,width/2-p.x,height/2-p.y,width,height);
}
export function wheelZoomFactor(delta:number,mode:number,height:number):number{
  const px=finite(delta,0)*(mode===1?16:mode===2?Math.max(1,height):1);
  return Math.exp(clamp(-px*.002,-.65,.65));
}

const hubPoint=(i:number):Point3=>{
  const theta=i*Math.PI/4+.25;
  return {x:Math.cos(theta)*1.06,y:i%2===0?.26:-.26,z:Math.sin(theta)*1.06};
};
const sourceOf=(r:SceneRecord)=>r.layer==="sources"?r.sourceKey:undefined;
export function buildSpatialScene(visible:readonly SceneRecord[],filter:SceneFilter,page:number,selectedId:string|null,trailIds:readonly string[]=[],sourceOnly=false):SpatialScene{
  const byId=new Map(visible.map(r=>[r.id,r]));
  const selected=selectedId?byId.get(selectedId):undefined;
  const exactRelated=selected?.sourceKey?visible.filter(r=>r.sourceKey===selected.sourceKey):[];
  const isolate=sourceOnly&&!!selected?.sourceKey;
  const chosen=new Map<string,SceneRecord>();
  const add=(r:SceneRecord|undefined)=>{if(r&&chosen.size<MAX_SPATIAL_RECORDS)chosen.set(r.id,r);};
  // Preserve the selected record and any visible trace endpoints first.
  add(selected);
  for(const id of trailIds){const r=byId.get(id);if(!isolate||r?.sourceKey===selected?.sourceKey)add(r);}
  // Prioritize the selected capture and its records before sampling other layers.
  exactRelated.filter(r=>r.layer==="sources").forEach(add);
  exactRelated.filter(r=>r.layer!=="sources").slice(0,isolate?MAX_SPATIAL_RECORDS:12).forEach(add);
  if(isolate){
    exactRelated.forEach(add);
  }else if(filter.focus){
    const list=layerRecords(visible,filter.focus);
    const start=Math.min(Math.max(0,Math.trunc(page)||0),Math.max(0,Math.ceil(list.length/SCENE_PAGE_SIZE)-1))*SCENE_PAGE_SIZE;
    list.slice(start,start+SCENE_PAGE_SIZE).forEach(add);
  }else{
    // A bounded overview sample. Full records remain in the layer pages.
    for(const layer of LAYERS)if(filter.layers.includes(layer.id))layerRecords(visible,layer.id).slice(0,4).forEach(add);
  }
  const sourceByKey=new Map(visible.flatMap(r=>sourceOf(r)?[[sourceOf(r)!,r] as const]:[]));
  for(const r of [...chosen.values()])if(r.sourceKey)add(sourceByKey.get(r.sourceKey));
  const nodes:SpatialNode[]=[];
  const edges:SpatialEdge[]=[];
  const layerIds=new Set([...(isolate?[]:filter.layers.filter(l=>!filter.focus||l===filter.focus)),...Array.from(chosen.values(),r=>r.layer)]);
  for(const [i,layer] of LAYERS.entries()){
    if(!layerIds.has(layer.id))continue;
    const center=hubPoint(i),list=[...chosen.values()].filter(r=>r.layer===layer.id).sort((a,b)=>a.id.localeCompare(b.id));
    nodes.push({id:"layer:"+layer.id,kind:"layer",layer:layer.id,title:layer.short,subtitle:visible.filter(r=>r.layer===layer.id).length+" records",color:layer.color,point:center});
    for(const [j,r] of list.entries()){
      // A stable cluster in all three dimensions, not a force simulation.
      const a=j*2.399963+i*.6;
      const ring=.38+Math.min(.36,Math.floor(j/5)*.12);
      const point={x:center.x+Math.cos(a)*ring,y:center.y+(j%2===0?.48:-.48)+Math.sin(a)*.17,z:center.z+Math.sin(a)*ring};
      nodes.push({id:r.id,kind:"record",layer:r.layer,recordId:r.id,title:r.title,subtitle:r.layer==="sources"?"Saved source":r.provenance==="review prompt"?"Review prompt":r.year===null?"Undated":String(r.year),color:layer.color,point});
      edges.push({a:"layer:"+r.layer,b:r.id,kind:"membership"});
    }
  }
  for(const r of chosen.values()){
    if(!r.sourceKey||r.layer==="sources")continue;
    const source=sourceByKey.get(r.sourceKey);
    if(source&&chosen.has(source.id))edges.push({a:r.id,b:source.id,kind:"capture"});
  }
  return {nodes,edges,recordCount:chosen.size,availableCount:isolate?exactRelated.length:visible.length};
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
