import {describe,it,expect,vi,afterEach} from "vitest";
import {buildWebsiteBrainGraph} from "./website-brain-graph";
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
