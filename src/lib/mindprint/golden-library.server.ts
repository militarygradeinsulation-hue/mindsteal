import { isSiteUnlocked } from "../gate.server";

type Obj = Record<string, unknown>;
const str=(v:unknown,n=500)=>typeof v==="string"?v.trim().slice(0,n):"";
const arr=(v:unknown)=>Array.isArray(v)?v:[];
const json=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"content-type":"application/json"}});

function normalizeDomain(v:string){
  if(!v)return "";
  try{return new URL(/^https?:\/\//i.test(v)?v:"https://"+v).hostname.replace(/^www\./i,"").toLowerCase();}
  catch{return v.replace(/^https?:\/\//i,"").replace(/^www\./i,"").split("/")[0].toLowerCase();}
}
function normName(v:string){return v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");}

async function sb(path:string, init:RequestInit={}){
  const url=(process.env["SUPABASE_URL"]||process.env["VITE_SUPABASE_URL"]||"").replace(/\/$/,"");
  const key=process.env["SUPABASE_SECRET_KEY"]||process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if(!url||!key) throw new Error("Mindprint database is not configured.");
  const r=await fetch(url+"/rest/v1/"+path,{...init,headers:{apikey:key,Authorization:"Bearer "+key,"content-type":"application/json",...(init.headers||{})}});
  const text=await r.text();
  if(!r.ok) throw new Error(text||("Database request failed "+r.status));
  return text?JSON.parse(text):null;
}

export async function handleGoldenLibrary(req:Request){
  if(!(await isSiteUnlocked())) return json({error:"Enter the Mindprint access code first."},401);
  if(req.method!=="POST") return json({error:"Method not allowed."},405);
  let body:Obj; try{body=await req.json() as Obj;}catch{return json({error:"Invalid request."},400);}
  const action=str(body.action,40)||"list";

  if(action==="list"){
    const limit=Math.max(1,Math.min(200,Number(body.limit)||100));
    const offset=Math.max(0,Number(body.offset)||0);
    const rows=await sb("forensic_scans?select=id,target_url,company_name,report,raw_findings,report_source,portal_source,creator_name,creator_email,lead_name,lead_email,lead_phone,status,completed_at,created_at&status=eq.completed&report=not.is.null&order=completed_at.desc.nullslast&offset="+offset+"&limit="+limit);
    const items=(rows as Obj[]).map(r=>{
      const report=(r.report&&typeof r.report==="object")?r.report as Obj:{};
      const overall=(report.overall_leakage&&typeof report.overall_leakage==="object")?report.overall_leakage as Obj:{};
      return {
        scanId:str(r.id),companyName:str(r.company_name)||str(report.company_name)||str(report.companyName),
        targetUrl:str(r.target_url),domain:normalizeDomain(str(r.target_url)),
        completedAt:str(r.completed_at)||str(r.created_at),
        reportSource:str(r.report_source),portalSource:str(r.portal_source),
        creatorName:str(r.creator_name),creatorEmail:str(r.creator_email),
        leadName:str(r.lead_name),leadEmail:str(r.lead_email),leadPhone:str(r.lead_phone),
        executiveSummary:str(report.executive_summary||report.executiveSummary||report.summary,2000),
        annualLow:Number(overall.annual_low||overall.low||overall.dollars_low)||undefined,
        annualHigh:Number(overall.annual_high||overall.high||overall.dollars_high)||undefined,
        report:r.report,
      };
    });
    return json({ok:true,items,nextOffset:items.length===limit?offset+limit:null});
  }

  if(action==="match"){
    const scanId=str(body.scanId);
    if(!scanId) return json({error:"scanId required"},400);
    const rows=await sb("forensic_scans?select=id,target_url,company_name,report,creator_name,creator_email,lead_name,lead_email,lead_phone,completed_at,created_at&id=eq."+encodeURIComponent(scanId)+"&limit=1");
    const r=(rows as Obj[])[0]; if(!r) return json({error:"Report not found"},404);
    const report=(r.report&&typeof r.report==="object")?r.report as Obj:{};
    return json({ok:true,identity:{
      scanId:str(r.id),companyName:str(r.company_name)||str(report.company_name)||str(report.companyName),
      domain:normalizeDomain(str(r.target_url)),targetUrl:str(r.target_url),
      names:[str(r.lead_name),str(r.creator_name)].filter(Boolean).map(normName),
      emails:[str(r.lead_email),str(r.creator_email)].filter(Boolean).map(x=>x.toLowerCase()),
      completedAt:str(r.completed_at)||str(r.created_at),report:r.report
    }});
  }

  return json({error:"Unknown action."},400);
}
