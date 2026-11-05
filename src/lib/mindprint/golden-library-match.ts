import type { AppState, CompanyGoldenReport, CompanyWorkspace, Mindprint } from "./types";
import { normalizeLiveGoldenReport } from "./golden-report";
import { uid } from "./store";

type LibraryIdentity = {
  scanId:string; companyName:string; domain:string; targetUrl:string;
  names:string[]; emails:string[]; completedAt:string; report:unknown;
};

const normName=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const domain=(v?:string)=>{
  if(!v)return "";
  try{return new URL(/^https?:\/\//i.test(v)?v:"https://"+v).hostname.replace(/^www\./i,"").toLowerCase();}
  catch{return v.replace(/^https?:\/\//i,"").replace(/^www\./i,"").split("/")[0].toLowerCase();}
};
const companyName=(v?:string)=>normName(v||"");

function personEmails(mp:Mindprint):string[] {
  const out=new Set<string>();
  const dossier=mp.dossier as unknown as Record<string,unknown>|undefined;
  if(dossier){
    const links=Array.isArray(dossier.links)?dossier.links:[];
    for(const l of links){
      if(!l||typeof l!=="object") continue;
      const x=l as Record<string,unknown>;
      for(const k of ["email","value","url"]){
        const v=typeof x[k]==="string" ? String(x[k]).trim().toLowerCase() : "";
        if(v.includes("@")&&!v.startsWith("http")) out.add(v.replace(/^mailto:/,""));
      }
    }
  }
  return [...out];
}
function personDomains(mp:Mindprint):string[] {
  const out=new Set<string>();
  if(mp.subject.linkedinUrl) out.add(domain(mp.subject.linkedinUrl));
  const dossier=mp.dossier as unknown as Record<string,unknown>|undefined;
  if(dossier&&Array.isArray(dossier.links)){
    for(const l of dossier.links){
      if(!l||typeof l!=="object") continue;
      const u=String((l as Record<string,unknown>).url||"");
      const d=domain(u); if(d) out.add(d);
    }
  }
  return [...out].filter(d=>d&&d!=="linkedin.com");
}

export function matchGoldenLibraryIdentity(identity:LibraryIdentity, state:AppState) {
  const companyKey=companyName(identity.companyName);
  const domainKey=identity.domain;
  const emailSet=new Set(identity.emails.map(x=>x.toLowerCase()));
  const nameSet=new Set(identity.names);
  const mindprints=state.mindprints.filter(mp=>{
    const exactEmail=personEmails(mp).some(e=>emailSet.has(e));
    const exactName=nameSet.has(normName(mp.subject.name));
    const sameCompany=companyKey&&companyName(mp.subject.company)===companyKey;
    if(exactEmail) return true;
    if(exactName&&sameCompany) return true;
    return false;
  });
  const workspaces=state.companyWorkspaces.filter(w=>{
    const wd=domain(w.website);
    const sameDomain=!!domainKey&&!!wd&&domainKey===wd;
    const sameCompany=!!companyKey&&companyName(w.name)===companyKey;
    return sameDomain||sameCompany;
  });
  return {mindprints,workspaces};
}

export function attachGoldenLibraryReport(state:AppState, identity:LibraryIdentity):AppState {
  const {mindprints,workspaces}=matchGoldenLibraryIdentity(identity,state);
  const draft=normalizeLiveGoldenReport(identity.report,identity.companyName);
  const report:CompanyGoldenReport={
    ...draft,
    id:"golden_"+identity.scanId,
    fileName:(identity.domain||identity.companyName||"company")+"-golden-report.json",
    format:"json",
    version:1,
    uploadedAt:identity.completedAt||new Date().toISOString(),
    sourceScanId:identity.scanId,
    sourceDomain:identity.domain||undefined,
    sourceUrl:identity.targetUrl||undefined,
    sourceContactNames:identity.names,
    sourceContactEmails:identity.emails,
    matchedMindprintIds:mindprints.map(m=>m.id),
  };
  const matchedIds=new Set(mindprints.map(m=>m.id));
  const workspaceIds=new Set(workspaces.map(w=>w.id));

  let companyWorkspaces=state.companyWorkspaces.map(w=>{
    if(!workspaceIds.has(w.id)) return w;
    const existing=(w.goldenReports??[]).filter(r=>r.sourceScanId!==identity.scanId&&r.id!==report.id);
    return {...w,goldenReports:[...existing,report],updatedAt:new Date().toISOString()};
  });

  if(!workspaces.length&&identity.companyName){
    const at=new Date().toISOString();
    companyWorkspaces=[...companyWorkspaces,{
      id:uid("cw"),name:identity.companyName,website:identity.targetUrl||undefined,industry:undefined,description:undefined,
      members:[],actions:[],relationships:[],goldenReports:[report],createdAt:at,updatedAt:at
    } as CompanyWorkspace];
  }

  const mindprintsNext=state.mindprints.map(mp=>matchedIds.has(mp.id)
    ? {...mp,goldenReportIds:Array.from(new Set([...(mp.goldenReportIds??[]),identity.scanId])),updatedAt:new Date().toISOString()}
    : mp);

  return {...state,mindprints:mindprintsNext,companyWorkspaces};
}
