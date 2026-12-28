import type {ConstellationGraph,ConstellationNode,ConstellationTelemetry} from "./constellation-field.js";

export type FieldActionKind="LOAD"|"MODE"|"GROUP"|"RECORD"|"MOTION"|"ORBIT"|"ZOOM"|"GAIN"|"RESET"|"OPEN";
export type FieldAction={id:number;at:number;kind:FieldActionKind;message:string;recordId?:string};
export type FieldFocus={kind:"overview"}|{kind:"group";name:string}|{kind:"record";id:string};
export type FieldSample=ConstellationTelemetry & {at:number};
export const ACTION_ROWS=["GRAPH","SELECT","VIEW","CONTROL"] as const;
export type ActionRow=typeof ACTION_ROWS[number];
export function actionRow(kind:FieldActionKind):ActionRow{
  if(kind==="LOAD")return "GRAPH";
  if(kind==="GROUP"||kind==="RECORD"||kind==="OPEN")return "SELECT";
  if(kind==="MODE"||kind==="RESET")return "VIEW";
  return "CONTROL";
}
export function appendAction(previous:FieldAction[],event:FieldAction):FieldAction[]{
  // A graph click also updates the parent record state. Count this one time.
  const latest=previous[0];
  if(latest&&event.at-latest.at<300&&event.kind===latest.kind&&event.message===latest.message&&event.recordId===latest.recordId)return previous;
  return [event,...previous].slice(0,120);
}
export function categoryLedger(nodes:readonly ConstellationNode[]){
  // Must match the source-category grouping in buildConstellation.
  const byName=new Map<string,number>();
  for(const n of nodes){const name=n.category.trim()||"Other";byName.set(name,(byName.get(name)??0)+1)}
  const rows=[...byName].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return {count:rows.length,rows:rows.length>7?[...rows.slice(0,6),["Other categories",rows.slice(6).reduce((n,r)=>n+r[1],0)] as [string,number]]:rows};
}
export function evidenceCoverage(graph:ConstellationGraph){
  const nodes=[...graph.nodeMap.values()].map(x=>x.n);
  const linked=new Set<string>();
  for(const e of graph.links){linked.add(e.a.n.id);linked.add(e.b.n.id)}
  const mapped=nodes.filter(n=>n.zones?.length).length;
  return {nodes,linked,mapped,unmapped:nodes.length-mapped,unlinked:nodes.length-linked.size,ledger:categoryLedger(nodes)};
}
export function linkRadius(graph:ConstellationGraph,focus:FieldFocus){
  const counts=graph.clusters.map(()=>0);
  const selected=focus.kind==="record"?graph.nodeMap.get(focus.id):undefined;
  const group=focus.kind==="group"?graph.clusters.findIndex(c=>c.name===focus.name):-1;
  let links=0;
  for(const e of graph.links){
    if(selected){if(e.a.n.id===selected.n.id){counts[e.b.cluster]++;links++}else if(e.b.n.id===selected.n.id){counts[e.a.cluster]++;links++}}
    else if(group>=0){if(e.a.cluster===group&&e.b.cluster===group){counts[group]++;links++}else if(e.a.cluster===group){counts[e.b.cluster]++;links++}else if(e.b.cluster===group){counts[e.a.cluster]++;links++}}
    else{counts[e.a.cluster]++;counts[e.b.cluster]++;links++}
  }
  const rows=graph.clusters.map((c,i)=>({name:c.name,count:counts[i],color:c.color})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  const axes=rows.length>6?[...rows.slice(0,5),{name:"Other groups",count:rows.slice(5).reduce((a,r)=>a+r.count,0),color:"#a0a2ac"}]:rows;
  return {axes,links,label:selected||group>=0?"Direct graph links":"Link endpoints across the field",endpoints:selected||group>=0?links:links*2};
}
export function actionHeat(events:readonly FieldAction[],now:number,bucketMs=10000,buckets=28){
  // Fixed time bins: final column is the current bucket; no random activity.
  const end=Math.floor(now/bucketMs),start=end-buckets+1;
  const cells=ACTION_ROWS.map(()=>Array.from({length:buckets},()=>0));
  for(const event of events){const col=Math.floor(event.at/bucketMs)-start;if(col>=0&&col<buckets&&event.at<=now){const row=ACTION_ROWS.indexOf(actionRow(event.kind));cells[row][col]++}}
  return cells;
}
export function recordTiles(graph:ConstellationGraph,focus:FieldFocus,limit=112){
  const selected=focus.kind==="record"?focus.id:undefined,group=focus.kind==="group"?graph.clusters.findIndex(c=>c.name===focus.name):undefined;
  const all=[...graph.nodeMap.values()];
  const preferred=all.filter(x=>x.n.id===selected||x.cluster===group);
  const rest=all.filter(x=>!preferred.includes(x));
  const coverage=evidenceCoverage(graph);
  return [...preferred,...rest].slice(0,limit).map(x=>({id:x.n.id,title:x.n.title,category:x.n.category,linked:coverage.linked.has(x.n.id),mapped:!!x.n.zones?.length,selected:x.n.id===selected}));
}
export function actionsInMinute(events:readonly FieldAction[],now:number){return events.filter(e=>e.at<=now&&e.at>now-60000).length}
export function appendSample(previous:FieldSample[],telemetry:ConstellationTelemetry,at:number,running:boolean){return [...previous,{at,signals:running?Math.max(0,telemetry.signals):0,fps:running?Math.max(0,telemetry.fps):0,zoom:telemetry.zoom}].slice(-40)}
