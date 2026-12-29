import { ENGLISH_OUTPUT_POLICY } from "../aetheris/thinking-core";
import { MINDPRINT_TEXT_AI_MODEL } from "./ai-model";
import { isSiteUnlocked } from "../gate.server";

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const str = (v: unknown, n = 800) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "";
const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
const RR_BASE = "https://api.rocketreach.co/api/v2";

type ContactIntel = {
  name?: string; title?: string; employer?: string; location?: string; linkedin_url?: string;
  emails: { email: string; type?: string; grade?: string | null; smtp_valid?: unknown; source?: string }[];
  best_email?: string | null;
  phones: { number: string; type?: string; source?: string }[];
  additional_contacts: { name?: string; title?: string; employer?: string; linkedin_url?: string; best_email?: string | null; phones?: { number: string; type?: string }[] }[];
  source: string;
};

function domainFromUrl(raw: string): string | null {
  if (!raw) return null;
  try { return new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw).hostname.replace(/^www\./i, "").toLowerCase(); }
  catch { return null; }
}
function rankEmail(e: { email?: string; type?: string; grade?: string | null; smtp_valid?: unknown }, domain: string | null) {
  let score = 0;
  const type = str(e.type, 80).toLowerCase();
  const grade = str(e.grade, 8).toUpperCase();
  const address = str(e.email, 240).toLowerCase();
  if (/professional|work|current/.test(type)) score += 60;
  else if (/personal/.test(type)) score += 10;
  else score += 25;
  if (e.smtp_valid === "valid" || e.smtp_valid === true) score += 30;
  if (e.smtp_valid === "invalid" || e.smtp_valid === false) score -= 40;
  score += ({ "A+":25, A:22, "A-":20, B:15, C:8, D:3, F:-20 } as Record<string, number>)[grade] ?? 0;
  if (/^(info|sales|support|contact|hello|admin|office|hr|billing|noreply|no-reply)@/.test(address)) score -= 30;
  if (domain && address.endsWith("@" + domain)) score += 15;
  return score;
}
function extractSiteContacts(payload: unknown, domain: string | null) {
  const root = asObj(payload);
  const data = asObj(root.data);
  const structured = asObj(data.json ?? root.json);
  const emails = new Set<string>();
  const phones = new Set<string>();
  for (const e of arr(structured.emails)) {
    const v = str(e, 240).toLowerCase(); if (v.includes("@")) emails.add(v);
  }
  for (const p of arr(structured.phones)) { const v = str(p, 80); if (v) phones.add(v); }
  const text = [str(data.markdown ?? root.markdown, 30000), str(data.summary ?? root.summary, 5000), JSON.stringify(structured)].join("\n");
  for (const e of text.match(EMAIL_RE) ?? []) emails.add(e.toLowerCase());
  for (const p of text.match(PHONE_RE) ?? []) {
    const digits = p.replace(/\D/g, ""); if (digits.length >= 10 && digits.length <= 13) phones.add(p.trim());
  }
  const cleanEmails = [...emails].filter(e => !/\.(png|jpg|jpeg|gif|svg|webp)@/i.test(e) && !/(sentry|wixpress|example\.com|test@test)/i.test(e));
  cleanEmails.sort((a,b) => Number(!!domain && b.endsWith("@"+domain)) - Number(!!domain && a.endsWith("@"+domain)));
  return {
    emails: cleanEmails,
    phones: [...phones],
    leadership: arr(structured.leadership).slice(0, 12),
    social_links: asObj(structured.social_links),
    company: structured,
    summary: str(data.summary ?? root.summary, 5000),
  };
}
async function firecrawlCompany(website: string, name: string, company: string) {
  const key = process.env["FIRECRAWL_API_KEY"] || process.env["FIRECRAWL_API_KEY_2"] || process.env["FIRECRAWL_API_KEY_1"];
  if (!key || !website) return null;
  const url = /^https?:\/\//i.test(website) ? website : "https://" + website;
  try {
    const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method:"POST", headers:{ Authorization:"Bearer "+key, "Content-Type":"application/json" },
      body:JSON.stringify({
        url, onlyMainContent:true,
        formats:["markdown","summary",{type:"json",prompt:"Extract company info: legal_name, tagline, description, services (array), industries (array), employee_count, headquarters, phones (array), emails (array), social_links (object: linkedin, twitter, facebook, instagram, youtube), leadership (array of {name,title}), tech_stack (array), unique_selling_points (array)"}],
      }),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch { return null; }
}
async function recentSignals(name: string, company: string) {
  const key = process.env["FIRECRAWL_API_KEY"] || process.env["FIRECRAWL_API_KEY_2"] || process.env["FIRECRAWL_API_KEY_1"];
  if (!key || !name) return [];
  const query = `"${name}" "${company}" (news OR interview OR podcast OR post OR award OR appointed OR promoted OR launched)`;
  try {
    const r = await fetch("https://api.firecrawl.dev/v2/search", {
      method:"POST", headers:{ Authorization:"Bearer "+key,"Content-Type":"application/json" },
      body:JSON.stringify({query,limit:8}),
    });
    if (!r.ok) return [];
    const raw = await r.json() as Obj;
    const results = Array.isArray(raw.data) ? raw.data : Array.isArray(asObj(raw.web).results) ? asObj(raw.web).results as unknown[] : [];
    return results.slice(0,8).flatMap(v => {
      const x=asObj(v), url=str(x.url,800), title=str(x.title,240), description=str(x.description ?? x.snippet,700);
      return url ? [{url,title,description}] : [];
    });
  } catch { return []; }
}
async function rocketReach(name: string, company: string, email: string, domain: string | null): Promise<ContactIntel | null> {
  const key = process.env["ROCKETREACH_API_KEY"]?.trim();
  if (!key) return null;
  const headers = { "Api-Key":key, "Content-Type":"application/json" };
  let person: Obj | null = null;
  const lookup = async (url: string) => {
    try { const r=await fetch(url,{headers}); if(!r.ok) return null; return asObj(await r.json()); } catch { return null; }
  };
  if (email) person = await lookup(`${RR_BASE}/person/lookup?email=${encodeURIComponent(email)}`);
  if ((!person || (!person.id && !person.name)) && name && (company || domain)) {
    const q=new URLSearchParams({name}); if(company) q.set("current_employer",company); if(domain) q.set("current_employer_domain",domain);
    person=await lookup(`${RR_BASE}/person/lookup?${q}`);
  }
  let additional: Obj[]=[];
  if (company || domain) {
    try {
      const r=await fetch(`${RR_BASE}/search`,{method:"POST",headers,body:JSON.stringify({query:{
        current_employer:company?[company]:undefined,current_employer_domain:domain?[domain]:undefined,
        current_title:["CEO","Owner","Founder","President","COO","CFO","CMO","CRO","VP","Director","Head","Manager"],
      },start:1,page_size:8})});
      const raw=asObj(await r.json().catch(()=>({}))); if(r.ok) additional=arr(raw.profiles).map(asObj);
    } catch {}
  }
  if ((!person || (!person.id && !person.name)) && additional.length) person=additional.shift() ?? null;
  if (!person || (!person.id && !person.name)) return null;
  additional=additional.filter(p => p.id!==person!.id && p.name!==person!.name);
  const emails=arr(person.emails).map(asObj).map(e=>({email:str(e.email,240),type:str(e.type,80),grade:str(e.grade,10)||null,smtp_valid:e.smtp_valid})).filter(e=>e.email).sort((a,b)=>rankEmail(b,domain)-rankEmail(a,domain));
  return {
    name:str(person.name,180), title:str(person.current_title ?? person.normalized_title,180), employer:str(person.current_employer,180),
    location:[str(person.city,100),str(person.region,100),str(person.country,100)].filter(Boolean).join(", "),
    linkedin_url:str(person.linkedin_url,800), emails, best_email:emails[0]?.email||null,
    phones:arr(person.phones).map(asObj).flatMap(p=>{const number=str(p.number,80);return number?[{number,type:str(p.type,80)}]:[]}),
    additional_contacts:additional.slice(0,3).map(p=>{
      const es=arr(p.emails).map(asObj).map(e=>({email:str(e.email,240),type:str(e.type,80),grade:str(e.grade,10)||null,smtp_valid:e.smtp_valid})).filter(e=>e.email).sort((a,b)=>rankEmail(b,domain)-rankEmail(a,domain));
      return {name:str(p.name,180),title:str(p.current_title ?? p.normalized_title,180),employer:str(p.current_employer,180),linkedin_url:str(p.linkedin_url,800),best_email:es[0]?.email||null,phones:arr(p.phones).map(asObj).flatMap(ph=>{const number=str(ph.number,80);return number?[{number,type:str(ph.type,80)}]:[]})};
    }),
    source:"rocketreach",
  };
}
function mergeContact(rr: ContactIntel | null, site: ReturnType<typeof extractSiteContacts> | null, domain: string | null, name: string, company: string): ContactIntel | null {
  const websiteEmails=(site?.emails??[]).map(email=>({email,type:"website",grade:null,smtp_valid:null,source:"firecrawl"}));
  const websitePhones=(site?.phones??[]).map(number=>({number,type:"website",source:"firecrawl"}));
  if (!rr && !websiteEmails.length && !websitePhones.length) return null;
  const base: ContactIntel=rr ?? {name,employer:company,emails:[],phones:[],additional_contacts:[],source:"firecrawl_only"};
  const emailMap=new Map(base.emails.map(e=>[e.email.toLowerCase(),e]));
  for(const e of websiteEmails) if(!emailMap.has(e.email.toLowerCase())) emailMap.set(e.email.toLowerCase(),e);
  const emails=[...emailMap.values()].sort((a,b)=>rankEmail(b,domain)-rankEmail(a,domain));
  const phoneMap=new Map(base.phones.map(p=>[p.number.replace(/\D/g,""),p]));
  for(const p of websitePhones) if(!phoneMap.has(p.number.replace(/\D/g,""))) phoneMap.set(p.number.replace(/\D/g,""),p);
  return {...base,emails,best_email:base.best_email||emails[0]?.email||null,phones:[...phoneMap.values()]};
}

const INDUSTRY_TIME: Array<[RegExp,string,string,string]> = [
  [/law|legal|attorney/i,"Tue-Thu","8:00-9:30 AM local","Before docket and client calls start."],
  [/restaurant|food|hospitality|bar|cafe/i,"Tue-Thu","2:30-4:30 PM local","Between lunch and dinner rush."],
  [/retail|ecom|shop|store/i,"Tue-Wed","10:00-11:30 AM local","Post-open, before midday rush."],
  [/real ?estate|realtor|broker|property/i,"Tue-Thu","9:00-10:30 AM local","Between morning showings and client calls."],
  [/construction|contractor|trades|hvac|plumb|electric|roof/i,"Mon-Wed","6:30-7:30 AM or 4:30-5:30 PM local","Before crews start or after they wrap."],
  [/health|clinic|dental|medical|chiropract|therap/i,"Tue-Thu","12:00-1:30 PM local","Lunch break between patient blocks."],
  [/operator|marketing|consult|saas|software|tech/i,"Tue-Thu","10:00-11:30 AM local","Post-standup, pre-lunch decision window."],
  [/finance|accounting|cpa|bookkeep|insurance/i,"Tue-Thu","9:30-11:00 AM local","After the morning open, before meetings stack."],
  [/manufactur|industrial|logistics|warehouse/i,"Tue-Wed","7:30-9:00 AM local","Around shift handover, before the day fragments."],
  [/auto|dealer|repair|mechanic/i,"Tue-Thu","10:00-11:30 AM local","After service bays fill, before lunch."],
  [/fitness|gym|wellness|spa|salon/i,"Tue-Thu","1:00-3:00 PM local","Between morning and evening client waves."],
  [/education|school|tutor|coach/i,"Tue-Thu","3:30-5:00 PM local","Post-class, pre-evening prep."],
];
function bestTime(industry: string) {
  for(const [re,day,window,reason] of INDUSTRY_TIME) if(re.test(industry)) return {day,window,reason};
  return {day:"Tue-Thu",window:"10:00-11:30 AM local",reason:"Default B2B decision window when no stronger industry signal is available."};
}
function bestMethod(contact: ContactIntel | null, linkedin: string) {
  if(contact?.best_email) return {kind:"email",label:contact.best_email,reason:contact.source==="firecrawl_only"?"Found on the company website. Verify before a high-stakes send.":"Highest-confidence direct asynchronous channel found."};
  const li=contact?.linkedin_url||linkedin;
  if(li) return {kind:"linkedin",label:li,reason:"No strong email surfaced. Use a soft first touch on the verified professional profile."};
  if(contact?.phones?.[0]?.number) return {kind:"phone",label:contact.phones[0].number,reason:"No verified digital channel surfaced; phone is the strongest available path."};
  return {kind:"research",label:"Find a direct channel first",reason:"No verified contact path surfaced yet. Do not guess an address."};
}
async function detectivePlan(input: Obj, contact: ContactIntel | null, site: ReturnType<typeof extractSiteContacts> | null, signals: unknown[]) {
  const time=bestTime(str(input.industry,180));
  const method=bestMethod(contact,str(input.linkedinUrl,800));
  const fallback={best_angle:{title:"Evidence-first outreach",why_this_one:"Lead with the strongest observed business or professional signal rather than a generic pitch."},deduction_chain:[],recent_trigger:signals[0]??null,method,time,messages:{email:"",linkedin_soft:"",linkedin_forensic:"",call_opener:""},why_now:"No model-generated timing trigger available."};
  const key=process.env["LOVABLE_API_KEY"]?.trim();
  if(!key) return fallback;
  const prompt={
    person:{name:str(input.name,180),role:str(input.role,180),company:str(input.company,180),linkedin:str(input.linkedinUrl,800)},
    mindprint:asObj(input.mindprint),
    company_golden_report:asObj(input.goldenReport),
    contact,
    company_site:site?{summary:site.summary,company:site.company,leadership:site.leadership}:null,
    recent_signals:signals,
    recommended_time:time,
    recommended_method:method,
  };
  const system=`You are the Mindprint Detective. Use only supplied evidence. Your job is to decide how and when to engage one professional.
Treat Mindprint behavioral conclusions as hypotheses, not facts. Never infer protected or sensitive traits. Do not invent contact information, revenue, money loss, dates, or recent events.
Return strict JSON:
{
 "best_angle":{"title":"max 7 words","why_this_one":"1-2 sentences","evidence":["specific supplied evidence"]},
 "deduction_chain":[{"from":"observation","to":"practical outreach implication","evidence":"source-backed fragment"}],
 "recent_trigger":{"signal":"recent public trigger or null","why_now":"why it changes timing","url":"source URL or null"},
 "method":{"kind":"email|linkedin|phone|research","label":"best destination","reason":"why this channel"},
 "time":{"day":"recommended days","window":"local time window","reason":"why"},
 "messages":{
   "email":"60-120 words, direct, evidence-led, no fake familiarity",
   "linkedin_soft":"35-70 words, first-touch, warm, non-salesy, no meeting ask",
   "linkedin_forensic":"45-90 words, specific business/person observation, soft next step",
   "call_opener":"one natural opening sentence"
 },
 "why_now":"one sentence combining recent trigger, role context, and company evidence. If no trigger exists, say timing is based on industry/channel convention rather than a live event."
}
Prefer the deterministic method/time supplied unless stronger supplied evidence clearly overrides it. No hype. No manipulation. JSON only.`;
  try{
    const r=await fetch("https://ai.gateway.lovable.dev/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:MINDPRINT_TEXT_AI_MODEL,reasoning_effort:"none",response_format:{type:"json_object"},messages:[{role:"system",content:ENGLISH_OUTPUT_POLICY+"\n"+system},{role:"user",content:JSON.stringify(prompt).slice(0,28000)}]})});
    if(!r.ok) return fallback;
    const raw=asObj(await r.json()); const content=str(asObj(arr(raw.choices)[0]).message ? asObj(asObj(arr(raw.choices)[0]).message).content : "",30000);
    const parsed=JSON.parse(content);
    return {...fallback,...parsed,method:parsed?.method??method,time:parsed?.time??time};
  }catch{return fallback;}
}

export async function handleDetectiveEngage(request: Request) {
  if (!(await isSiteUnlocked())) return json({error:"Enter the Mindprint access code first."},401);
  if(request.method!=="POST") return json({error:"Method not allowed."},405);
  let input: Obj; try{input=await request.json() as Obj;}catch{return json({error:"Invalid request."},400);}
  const name=str(input.name,180),company=str(input.company,180),website=str(input.website,800),email=str(input.email,240).toLowerCase();
  if(!name && !company && !website) return json({error:"Provide a person, company, or website."},400);
  const domain=domainFromUrl(website);
  const [fc,rr,signals]=await Promise.all([website?firecrawlCompany(website,name,company):Promise.resolve(null),rocketReach(name,company,email,domain),recentSignals(name,company)]);
  const site=fc?extractSiteContacts(fc,domain):null;
  const contact=mergeContact(rr,site,domain,name,company);
  const plan=await detectivePlan(input,contact,site,signals);
  return json({ok:true,contact,company_site:site?{leadership:site.leadership,social_links:site.social_links,company:site.company,summary:site.summary}:null,recent_signals:signals,plan,providers:{rocketreach:!!process.env["ROCKETREACH_API_KEY"],firecrawl:!!(process.env["FIRECRAWL_API_KEY"]||process.env["FIRECRAWL_API_KEY_1"]||process.env["FIRECRAWL_API_KEY_2"]),ai:!!process.env["LOVABLE_API_KEY"]}});
}
