import {describe,expect,it} from "vitest";
import {buildConstellation,type ConstellationNode} from "./constellation-field.js";
import {actionHeat,actionsInMinute,appendAction,appendSample,categoryLedger,evidenceCoverage,linkRadius,recordTiles,type FieldAction} from "./constellation-instrument-model";
const node=(id:string,category:string,mapped=false):ConstellationNode=>({id,title:"Record "+id,category,color:"#abc",weight:1,zones:mapped?[{id:"decide",why:"Decision record"}]:undefined});
const nodes=[node("a","A",true),node("b","A"),node("c","B",true),node("d","B")];
const graph=buildConstellation(nodes,[{a:"a",b:"b",kind:"related"},{a:"a",b:"c",kind:"cited"},{a:"a",b:"c",kind:"cited"},{a:"b",b:"missing",kind:"unknown"}]);
const event=(id:number,at:number,kind:FieldAction["kind"],message=kind):FieldAction=>({id,at,kind,message});
describe("Mindprint instrument deck",()=>{
  it("counts loaded evidence and unique linked records without inventing activity",()=>{
    const c=evidenceCoverage(graph);
    expect(graph.total).toBe(4);expect(graph.links).toHaveLength(2);
    expect(c.mapped).toBe(2);expect(c.unlinked).toBe(1);expect(c.linked.size).toBe(3);
    expect(c.ledger.rows).toEqual([["A",2],["B",2]]);
  });
  it("matches source category overflow to the graph grouping",()=>{
    const many=Array.from({length:9},(_,i)=>node(String(i),"Source "+i));
    const ledger=categoryLedger(many);
    expect(ledger.count).toBe(9);expect(ledger.rows).toHaveLength(7);expect(ledger.rows[6]).toEqual(["Other categories",3]);
    expect(ledger.rows.reduce((n,r)=>n+r[1],0)).toBe(9);
  });
  it("uses actual link endpoints in the overview and direct links in focused views",()=>{
    expect(linkRadius(graph,{kind:"overview"}).endpoints).toBe(4);
    const r=linkRadius(graph,{kind:"record",id:"a"});expect(r.links).toBe(2);expect(r.axes.map(a=>a.count)).toEqual([1,1]);
    expect(linkRadius(graph,{kind:"record",id:"d"}).links).toBe(0);
    expect(linkRadius(graph,{kind:"group",name:"A"}).links).toBe(2);
  });
  it("prioritizes the selected actual record and labels mapping separately from links",()=>{
    const tiles=recordTiles(graph,{kind:"record",id:"d"});
    expect(tiles[0]).toMatchObject({id:"d",selected:true,mapped:false,linked:false});
    expect(tiles.filter(t=>t.selected)).toHaveLength(1);
  });
  it("uses real ten-second action bins and excludes future/outdated events",()=>{
    const now=350000;
    const events=[event(1,now,"RECORD"),event(2,now-10000,"ZOOM"),event(3,now-280000,"LOAD"),event(4,now+1,"LOAD")];
    const heat=actionHeat(events,now);
    expect(heat).toHaveLength(4);expect(heat[1][27]).toBe(1);expect(heat[3][26]).toBe(1);
    expect(heat.flat().reduce((n,x)=>n+x,0)).toBe(2);expect(actionsInMinute(events,now)).toBe(2);
  });
  it("deduplicates callbacks and preserves truthful paused telemetry",()=>{
    const a=event(1,1000,"RECORD");expect(appendAction([a],event(2,1100,"RECORD"))).toEqual([a]);
    expect(appendAction([a],event(3,1400,"RECORD"))).toHaveLength(2);
    const sample=appendSample([],{signals:123,zoom:2,fps:28},1234,false);
    expect(sample[0]).toMatchObject({signals:0,fps:0,zoom:2});
  });
  it("supports empty evidence without fabricated values",()=>{
    const empty=buildConstellation([],[]);
    expect(evidenceCoverage(empty).mapped).toBe(0);expect(linkRadius(empty,{kind:"overview"}).axes).toEqual([]);expect(recordTiles(empty,{kind:"overview"})).toEqual([]);
  });
});
