import type {BrainCodeReport} from "./brain-code-report";
import type {CategoryType,MindprintNode,MindprintProfile} from "./brain-network/types";
import type {buildWebsiteBrainGraph,WebsiteBrainRecord} from "./website-brain-graph";

type Graph=ReturnType<typeof buildWebsiteBrainGraph>;
const categories:Record<string,CategoryType>={
  EV:"Proof preferences",PR:"How they think",RC:"How they think",SA:"How they think",
  PE:"Leadership",OP:"Decisions",AC:"Decisions",OM:"Proof preferences",
  IT:"Risk & change",RS:"Decisions",QU:"Deeper hypotheses"
};
function categoryOf(record:WebsiteBrainRecord):CategoryType{
  if(record.kind==="formula")return categories[record.id.slice("formula:".length)]??"How they think";
  if(record.kind==="event")return "Work events";
  if(record.kind==="source")return "Documented work";
  const c=record.category.toLowerCase();
  if(c.includes("communication"))return "Communication";
  if(c.includes("trust"))return "Trust";
  if(c.includes("leadership"))return "Leadership";
  if(c.includes("decision"))return "Decisions";
  if(c.includes("priorit"))return "Expressed drivers";
  return "Documented work";
}
function labelOf(record:WebsiteBrainRecord,index:number){
  if(record.kind==="formula")return record.title.split(" · ").slice(1).join(" · ")||record.title;
  return (record.kind==="source"?"Source":record.kind==="event"?"Event":"Evidence")+" "+index;
}

/** Preserve actual record IDs and approved relationships. A bounded scene keeps
 * the original dense wireframe responsive. Every omitted record stays available
 * in the full directory; selecting it brings it into the anatomical scene. */
export function websiteAnatomicalProfile(report:BrainCodeReport,graph:Graph,selectedId?:string,limit=48):MindprintProfile{
  const cap=Math.max(1,Math.floor(limit));
  const priority=new Set<string>();
  if(selectedId&&graph.records.has(selectedId))priority.add(selectedId);
  for(const n of graph.nodes)if(graph.records.get(n.id)?.kind==="formula")priority.add(n.id);
  if(selectedId)for(const edge of graph.edges){
    if(edge.a===selectedId)priority.add(edge.b);
    else if(edge.b===selectedId)priority.add(edge.a);
  }
  for(const n of graph.nodes)priority.add(n.id);
  const included=new Set([...priority].slice(0,cap));
  const indices=new Map(graph.nodes.map((n,i)=>[n.id,i+1]));
  const connections=new Map<string,Map<string,"same_excerpt"|"same_source">>();
  for(const edge of graph.edges){
    if(!included.has(edge.a)||!included.has(edge.b)||edge.a===edge.b)continue;
    const kind=edge.kind==="Supporting statement"?"same_excerpt":"same_source";
    const a=connections.get(edge.a)??new Map(),b=connections.get(edge.b)??new Map();
    a.set(edge.b,kind);b.set(edge.a,kind);connections.set(edge.a,a);connections.set(edge.b,b);
  }
  const nodes:MindprintNode[]=graph.nodes.filter(n=>included.has(n.id)).flatMap(n=>{
    const record=graph.records.get(n.id);
    if(!record)return [];
    const links=connections.get(n.id)??new Map<string,"same_excerpt"|"same_source">();
    const count=record.kind==="formula"?Math.max(1,n.weight):record.kind==="evidence"?1:0;
    return [{id:n.id,label:labelOf(record,indices.get(n.id)!),fullTitle:record.title,category:categoryOf(record),
      x:n.point.x,y:n.point.y,z:n.point.z,significance:record.kind==="formula"?"High":"Medium",
      description:record.text,citations:count,connections:[...links.keys()],connectionKinds:Object.fromEntries(links)}];
  });
  return {id:report.signature.key,name:report.identity.name,role:report.identity.role||report.identity.company||"Professional profile",
    title:"DOCUMENTED REASONING",subtitle:"Approved evidence network",coreOverview:"Source-linked professional statements, not a measurement of brain activity.",
    unlockedQuestions:report.signature.terms.map(t=>t.next),nodes};
}
