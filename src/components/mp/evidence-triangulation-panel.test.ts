import { describe, expect, it } from "vitest";
import type { EvidenceRecord, Mindprint, SourceDocument } from "@/lib/mindprint/types";
import { evidenceVerifiedDecisionTraits } from "./evidence-triangulation-panel";

const makeSource = (id: string, text: string): SourceDocument => ({
 id,type:"meeting_transcript",name:"Attributed professional interview "+id,url:"https://publisher-"+id+".example/interview",
 text,date:"2026-10-26",observationType:"observed",reliability:0.8,
});
const signal = (id:string, source:SourceDocument, excerpt:string, signals:string[]): EvidenceRecord => ({
 id,sourceId:source.id,sourceType:source.type,sourceName:source.name,sourceUrl:source.url,
 date:source.date,rawExcerpt:excerpt,normalizedSignal:excerpt,signals,category:"decision",
 weight:1,recencyWeight:1,confidence:70,observationType:"observed",sourceReliability:.8,
});
const profile = (sources:SourceDocument[],evidence:EvidenceRecord[]):Mindprint => ({
 id:"subject",subject:{name:"Example Professional",role:"Executive",company:"Example",headline:"Executive"},
 goal:"Understand",depth:"Full Intelligence",createdAt:"2026-10-27",updatedAt:"2026-10-27",
 sources,evidence,demo:false,favorite:false,pinned:false,tags:[],stakeholderRole:"Unassigned",
 snapshots:[],crmStatus:"not_synced",
});

describe("source-verified evidence-expanded conclusions",()=>{
  it("triangulates cross-document evidence with named citations and honest support scores",()=>{
    const quote1="I require measurable outcomes from every investment before approving a project.";
    const quote2="We evaluate the technical benchmarks and publish evidence before moving forward.";
    const s1=makeSource("one",quote1+" This is the original full interview text.");
    const s2=makeSource("two",quote2+" The article includes further detail.");
    const traits=evidenceVerifiedDecisionTraits(profile([s1,s2],[
      signal("a",s1,quote1,["trust.evidence","proof.roi"]),
      signal("b",s2,quote2,["proof.technical","think.analytical"]),
    ]));
    const t=traits.find(t=>t.label==="Information threshold")!;
    expect(t.value).toContain("Likely");
    expect(t.independentSources).toBe(2);
    expect(t.claim.evidence.length).toBeGreaterThanOrEqual(2);
    expect(t.supportScore).toBeLessThanOrEqual(85);
  });
  it("refuses to use a quote not present in the saved original source",()=>{
    const src=makeSource("one","A company history without a personal decision statement.");
    const traits=evidenceVerifiedDecisionTraits(profile([src],[signal("fake",src,"Invented interview statement with no original source proof.",["trust.evidence"])]));
    const threshold=traits.find(t=>t.label==="Information threshold")!;
    expect(threshold.value).toBe("Not observed");
    expect(threshold.supportScore).toBe(0);
    expect(threshold.claim.evidence).toHaveLength(0);
  });
  it("keeps opposing source-backed signals instead of presenting false certainty",()=>{
    const one="We always run a limited pilot to reduce implementation risk.";
    const two="I favor bold experiments and move quickly when the opportunity appears.";
    const s1=makeSource("one",one),s2=makeSource("two",two);
    const traits=evidenceVerifiedDecisionTraits(profile([s1,s2],[
      signal("a",s1,one,["risk.cautious","proof.pilot"]),
      signal("b",s2,two,["risk.experimental","change.positive"]),
    ]));
    const risk=traits.find(t=>t.label==="Risk posture")!;
    expect(risk.value).toContain("Mixed");
    expect(risk.claim.contradicting).toHaveLength(1);
  });
  it("rejects search previews and third-party commentary as decision proof", () => {
    const one="I require measurable outcomes from every investment before approving a project.";
    const two="We evaluate the technical benchmarks and publish evidence before moving forward.";
    const preview={...makeSource("preview",one),name:"Search result corroboration: Example Professional"};
    const commentary={...makeSource("commentary",two),type:"article" as const,name:"Third-party commentary"};
    const traits=evidenceVerifiedDecisionTraits(profile([preview,commentary],[
      signal("a",preview,one,["trust.evidence","proof.roi"]),
      signal("b",commentary,two,["proof.technical","think.analytical"]),
    ]));
    expect(traits.find(t=>t.label==="Information threshold")?.supportScore).toBe(0);
  });
  it("does not count two saved captures of a single URL as independent", () => {
    const one="I require measurable outcomes from every investment before approving a project.";
    const two="We evaluate the technical benchmarks and publish evidence before moving forward.";
    const first=makeSource("first",one);
    const second={...makeSource("second",two),url:first.url+"?utm_source=duplicate"};
    const trait=evidenceVerifiedDecisionTraits(profile([first,second],[
      {...signal("a",first,one,["trust.evidence","proof.roi"]),sourceUrl:"https://incorrect.example/citation"},
      signal("b",second,two,["proof.technical","think.analytical"]),
    ])).find(t=>t.label==="Information threshold")!;
    expect(trait.independentSources).toBe(1);
    expect(trait.claim.evidence.every(e=>e.sourceUrl!== "https://incorrect.example/citation")).toBe(true);
  });
  it("does not promote inferred records into observation",()=>{
    const src={...makeSource("one","Someone speculated that this executive enjoys calculated risks."),type:"article" as const};
    const ev={...signal("a",src,"Someone speculated that this executive enjoys calculated risks.",["risk.experimental"]),observationType:"inferred" as const};
    const risk=evidenceVerifiedDecisionTraits(profile([src],[ev])).find(t=>t.label==="Risk posture")!;
    expect(risk.value).toBe("Not observed");
  });
});
