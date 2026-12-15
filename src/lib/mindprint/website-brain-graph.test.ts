import {describe,it,expect,vi,afterEach} from "vitest";
import {buildWebsiteBrainGraph} from "./website-brain-graph";
import {websiteAnatomicalProfile} from "./website-anatomical-brain";
import {buildBrainCodeReport} from "./brain-code-report";
import {stageBrainReport,peekBrainReport,clearBrainReport} from "./brain-report-handoff";
import {sampleProfile} from "../../../tests/report-ui/intelligence-view-sample";
import type {SourceDocument} from "./types";

const text="I look for patterns and build the structure that lets teams make better decisions. I question assumptions and follow the handoffs to find the root cause. I prefer measurable improvement over more software.";
const source:SourceDocument={id:"brain-public",name:"Taylor Example professional interview",type:"linkedin_manual",observationType:"observed",reliability:.9,url:"https://example.org/taylor",date:"2026-12-14",text};
const person={...sampleProfile,id:"website-fixture",createdAt:"2026-12-15",updatedAt:"2026-12-15",dossier:undefined,sources:[source],evidence:[],aboutMe:"PRIVATE_ACCOUNT_NOTE"};
const report=buildBrainCodeReport(person,true);

describe("Website intelligence graph",()=>{
  it("lights source-backed records and connects each visible theme to its supporting passages",()=>{
    const graph=buildWebsiteBrainGraph(report);
    expect(graph.defaultId).toMatch(/^formula:/);
    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.edges.length).toBeGreaterThan(0);
    const ids=new Set(graph.nodes.map(n=>n.id));
    expect(ids.size).toBe(graph.nodes.length);
    for(const edge of graph.edges){
      expect(ids.has(edge.a)&&ids.has(edge.b)).toBe(true);
      const a=graph.records.get(edge.a)!,b=graph.records.get(edge.b)!;
      expect(a.sources.some(s=>b.sources.some(t=>s.ref===t.ref))).toBe(true);
      if(a.kind==="formula")expect(b.kind).toBe("evidence");
      if(a.kind==="evidence"&&edge.kind==="Original source")expect(b.kind).toBe("source");
    }
    expect([...graph.records.values()].filter(r=>r.kind==="evidence").every(r=>source.text.includes(r.text))).toBe(true);
    expect(JSON.stringify([...graph.records.values()])).not.toContain("PRIVATE_ACCOUNT_NOTE");
  });
  it("does not turn unsupported references into visual records",()=>{
    const graph=buildWebsiteBrainGraph({...report,sources:[],timeline:[],evidence:[],signature:{...report.signature,terms:report.signature.terms}});
    expect(graph.nodes).toEqual([]);
    expect(graph.edges).toEqual([]);
  });
});
describe("Dedicated report navigation",()=>{
  afterEach(()=>{clearBrainReport();vi.unstubAllGlobals();vi.restoreAllMocks();});
  it("keeps the authorized report in memory for a short one-use handoff",()=>{
    vi.stubGlobal("window",{});
    stageBrainReport(report);
    expect(peekBrainReport()).toBe(report);
    clearBrainReport();
    expect(peekBrainReport()).toBeNull();
    vi.spyOn(Date,"now").mockReturnValue(1000);
    stageBrainReport(report);
    vi.spyOn(Date,"now").mockReturnValue(62000);
    expect(peekBrainReport()).toBeNull();
  });
});


describe("Original anatomical renderer for Brain Code",()=>{
  it("uses actual approved records with only the saved graph's bidirectional edges",()=>{
    const graph=buildWebsiteBrainGraph(report);
    const profile=websiteAnatomicalProfile(report,graph);
    expect(profile.name).toBe(report.identity.name);
    expect(profile.nodes.length).toBeGreaterThan(0);
    expect(profile.nodes.length).toBeLessThanOrEqual(48);
    const ids=new Set(profile.nodes.map(n=>n.id));
    const expected=new Set(graph.edges.map(e=>[e.a,e.b].sort().join("|")));
    for(const n of profile.nodes){
      expect(graph.records.has(n.id)).toBe(true);
      expect(n.description).toBe(graph.records.get(n.id)!.text);
      for(const other of n.connections){
        expect(ids.has(other)).toBe(true);
        expect(expected.has([n.id,other].sort().join("|"))).toBe(true);
        expect(profile.nodes.find(x=>x.id===other)?.connections).toContain(n.id);
      }
    }
    expect(JSON.stringify(profile)).not.toContain("PRIVATE_ACCOUNT_NOTE");
  });
  it("keeps a selected record accessible in a bounded dense scene",()=>{
    const graph=buildWebsiteBrainGraph(report);
    const selected=graph.nodes.at(-1)!.id;
    const scene=websiteAnatomicalProfile(report,graph,selected,3);
    expect(scene.nodes).toHaveLength(3);
    expect(scene.nodes.some(n=>n.id===selected)).toBe(true);
    expect(scene.nodes.every(n=>n.connections.every(id=>scene.nodes.some(other=>other.id===id)))).toBe(true);
    expect(websiteAnatomicalProfile(report,graph,selected,3)).toEqual(scene);
    expect(websiteAnatomicalProfile(report,buildWebsiteBrainGraph({...report,sources:[],timeline:[],evidence:[]})).nodes).toEqual([]);
  });
});
