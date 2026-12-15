import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {buildBrainCodeScene} from "./brain-code-scene";
import {brainKey,buildBrainSignature,matchBrainProfile,parseBrainCode,brainProfessionalProfile} from "./brain-code";
import {buildBrainCodeReport} from "./brain-code-report";
import {approvedWebsiteReport,parseWebsiteBrainCode,readWebsiteBrainState,websiteBrainCode,websiteReport,type WebsiteBrainState} from "./public-brain-code";
import {findShare,grantedBrainPerson,makeBrainGrant,makeReportShareToken,type ReportShare} from "./report-share-policy";
import {preserveServerViews} from "./report-view-events";
import {SEED_STATE} from "./seed";
import {sampleProfile} from "../../../tests/report-ui/intelligence-view-sample";
import type {Mindprint,SourceDocument,ReportVersion,AppState} from "./types";

const at="2026-12-15T12:00:00Z";
const text="I look for patterns and build the structure that lets teams make better decisions. I question assumptions and follow the handoffs to find the root cause. I prefer measurable improvement over more software.";
const source:SourceDocument={id:"brain-public",name:"Taylor Example professional interview",type:"linkedin_manual",observationType:"observed",reliability:.9,url:"https://example.org/taylor",date:"2026-12-14",text};
const person:Mindprint={...sampleProfile,id:"brain-code-person",createdAt:at,updatedAt:at,dossier:undefined,sources:[source],evidence:[],aboutMe:"PRIVATE_ACCOUNT_NOTE"};
const copy={...person,sources:[source,{...source,id:"duplicate"}]};
const report:ReportVersion={id:"report-brain",mindprintId:person.id,format:"intel",version:1,createdAt:at,overall:0,evidenceCount:0};
const token=makeReportShareToken("owner");
const share:ReportShare={id:"brain-share",token,reportId:report.id,mindprintId:person.id,createdAt:at,updatedAt:at,expiresAt:new Date(Date.now()+60000).toISOString(),purpose:"brain-code",brainGrant:makeBrainGrant(person)};
const state:AppState={...SEED_STATE,mindprints:[person],reports:[report],shares:[share]};

describe("Human Intelligence Formula",()=>{
  it("builds a deterministic formula from attributable wording rather than title or credentials",()=>{
    const signature=buildBrainSignature(person);
    expect(signature.terms.map(t=>t.code)).toEqual(expect.arrayContaining(["PR","RC","SA"]));
    expect(signature.terms.every(t=>t.proof.every(p=>source.text.includes(p.passage)))).toBe(true);
    expect(buildBrainSignature(copy).passageCount).toBe(signature.passageCount);
    expect(buildBrainSignature({...person,sources:[],evidence:[]}).formula).toBe("UN");
    expect(signature.key).toBe(brainKey(person.id));
    expect(buildBrainSignature({...person,sources:[],evidence:[]}).key).toBe(signature.key);
  });
  it("resolves a stable profile key even if the formula evolves; rejects malformed and duplicate keys",()=>{
    const signature=buildBrainSignature(person);
    expect(parseBrainCode(signature.code)?.key).toBe(signature.key);
    expect(parseBrainCode("HIF1[UN]:"+signature.key)?.key).toBe(signature.key);
    expect(parseBrainCode("HIF1[ZZ]:"+signature.key)).toBeNull();
    expect(parseBrainCode("HIF1[EV+EV]:"+signature.key)).toBeNull();
    expect(parseBrainCode(signature.code+"~"+token)?.token).toBe(token);
    expect(matchBrainProfile([person],signature.key)?.id).toBe(person.id);
    expect(matchBrainProfile([person,person],signature.key)).toBeUndefined();
    expect(matchBrainProfile([{...person,demo:true}],signature.key)).toBeUndefined();
  });
  it("does not reveal private records or sensitive text in a shared lookup",()=>{
    const privateSource:SourceDocument={...source,id:"private",name:"Private session",type:"meeting_notes",observationType:"user_provided",text:"I have a private diagnosis and use a private process."};
    const uploaded:SourceDocument={...source,id:"upload",observationType:"user_provided",text:"I verify this confidential customer record every week."};
    const subject={...person,sources:[source,privateSource,uploaded]};
    expect(brainProfessionalProfile(subject,true).sources.map(s=>s.id)).toEqual([source.id]);
    const data=buildBrainCodeReport(subject,true);
    expect(data.sources).toHaveLength(1);
    expect(data.hypotheses).toEqual([]);
    expect(JSON.stringify(data)).not.toMatch(/PRIVATE_ACCOUNT_NOTE|private diagnosis|confidential customer|Private session/);
    expect(data.signature.key).toBe(brainKey(person.id));
  });
  it("separates share types, expiration and approved source versions",()=>{
    expect(findShare(state,token)).toBeNull();
    expect(findShare(state,token,"brain-code")?.person.id).toBe(person.id);
    expect(findShare({...state,shares:[{...share,revokedAt:at}]},token,"brain-code")).toBeNull();
    expect(findShare({...state,shares:[{...share,expiresAt:"2000-01-01"}]},token,"brain-code")).toBeNull();
    const updated={...person,sources:[source,{...source,id:"new",text:"I verify new facts before scaling."}]};
    expect(grantedBrainPerson(updated,share)?.sources.map(s=>s.id)).toEqual([source.id]);
    expect(grantedBrainPerson({...person,sources:[{...source,text:"Changed document"}]},share)).toBeNull();
    expect(grantedBrainPerson({...person,subject:{...person.subject,name:"Different Person"}},share)).toBeNull();
    expect(grantedBrainPerson(person,{...share,brainGrant:undefined})).toBeNull();
    expect(preserveServerViews([{...share,purpose:undefined,brainGrant:undefined}],[share])[0].brainGrant).toEqual(share.brainGrant);
  });
});

describe("Website Brain Code registration and lookup",()=>{
  const key="1234567890abcdef1234567890abcdef";
  it("publishes the actual reviewed professional report under a separate website code",()=>{
    const original=buildBrainCodeReport(person,true);
    const approved=websiteReport(original,key);
    expect(approved.signature.key).toBe(key);
    expect(parseWebsiteBrainCode(approved.signature.code)).toEqual({key,formula:original.signature.formula});
    expect(approved.identity).toEqual(original.identity);
    expect(approved.evidence).toEqual(original.evidence);
    expect(approved.sources).toHaveLength(1);
    expect(approved.signature.terms.length).toBeGreaterThan(0);
    expect(JSON.stringify(approved)).not.toContain("PRIVATE_ACCOUNT_NOTE");
    expect(parseBrainCode(approved.signature.code)).toBeNull();
    expect(parseWebsiteBrainCode("HIF2[ZZ]:"+key)).toBeNull();
    expect(parseWebsiteBrainCode(websiteBrainCode("UN",key))?.key).toBe(key);
    expect(parseWebsiteBrainCode("HIF2[EV]:"+key.slice(1))).toBeNull();
  });
  it("never resolves unpublished or revoked registrations and does not return vault grants",()=>{
    const stored:WebsiteBrainState={schema:"mindprint.website-brain/v2",key,published:false,report:websiteReport(buildBrainCodeReport(person,true),key),grant:{owner:"PRIVATE_OWNER",profileId:person.id,profileUpdatedAt:at}};
    expect(readWebsiteBrainState(stored,key)).toEqual(stored);
    expect(approvedWebsiteReport(stored)).toBeNull();
    const published={...stored,published:true};
    expect(approvedWebsiteReport(published)?.identity.name).toBe(person.subject.name);
    expect(JSON.stringify(approvedWebsiteReport(published))).not.toContain("PRIVATE_OWNER");
    expect(approvedWebsiteReport({...published,published:false})).toBeNull();
    expect(readWebsiteBrainState(published,"f".repeat(32))).toBeNull();
  });
  it("includes opted-in professional writing for self-registration, not private workspace material",()=>{
    const self:SourceDocument={...source,id:"self-writing",name:"User-provided professional text",observationType:"user_provided"};
    const draft={...person,sources:[self],evidence:[]};
    expect(buildBrainCodeReport(draft,true).sources).toHaveLength(0);
    const registered=buildBrainCodeReport(draft,true,true);
    expect(registered.sources).toHaveLength(1);
    expect(registered.sources[0].basis).toBe("user_provided");
    expect(registered.signature.terms.length).toBeGreaterThan(0);
    expect(JSON.stringify(registered)).not.toContain("PRIVATE_ACCOUNT_NOTE");
  });
});


describe("Brain Code intelligence page",()=>{
  it("projects only approved statements and exact source links into the shared brain",()=>{
    const approved=websiteReport(buildBrainCodeReport(person,true),"1234567890abcdef1234567890abcdef");
    const graph=buildBrainCodeScene(approved);
    const refs=new Set(approved.sources.map(s=>s.ref));
    const ids=new Set(graph.nodes.map(n=>n.id));
    expect(graph.nodes.length).toBeGreaterThan(approved.sources.length);
    expect(ids.size).toBe(graph.nodes.length);
    expect(graph.nodes.some(n=>n.id==="term:PR")).toBe(true);
    expect(graph.nodes.every(n=>n.zones?.length&&Number.isFinite(n.point.x))).toBe(true);
    for(const edge of graph.edges){
      expect(ids.has(edge.a)&&ids.has(edge.b)).toBe(true);
      const a=graph.records.get(edge.a)!,b=graph.records.get(edge.b)!;
      if(edge.kind==="Supporting statement")expect(a.passages?.some(p=>p.text===b.text&&b.sources.includes(p.source))).toBe(true);
      else expect(a.sources.some(ref=>b.sources.includes(ref))&&edge.b.startsWith("source:")).toBe(true);
    }
    expect([...graph.records.values()].every(r=>r.sources.every(s=>refs.has(s)))).toBe(true);
    expect(JSON.stringify([...graph.records.values()])).not.toContain("PRIVATE_ACCOUNT_NOTE");
    expect(buildBrainCodeScene({...approved,sources:[]}).nodes).toEqual([]);
    expect(buildBrainCodeScene(approved).nodes).toEqual(graph.nodes);
  });
  it("opens a separate report route without encoding the report or code in the address, and has no collapsed report sections",()=>{
    const read=(path:string)=>readFileSync(new URL(path,import.meta.url),"utf8");
    const lookup=read("../../components/mp/brain-code-lookup.tsx");
    const dossier=read("../../components/mp/brain-code-dossier.tsx");
    const page=read("../../routes/brain-report.tsx");
    const visual=read("../../components/mp/brain-code-visual.tsx");
    expect(lookup).toContain('router.navigate({href:"/brain-report"})');
    expect(lookup).toContain("stageBrainCodeReport(result.report)");
    expect(page).toContain('createFileRoute("/brain-report")');
    expect(page).toContain("ssr:false");
    expect(page).toContain("noindex,nofollow,noarchive");
    expect(dossier).not.toMatch(/<details|<summary|<select/);
    expect(dossier).toContain("<BrainCodeVisual");
    expect(visual).toContain("<EvidenceBrain");
  });
});
