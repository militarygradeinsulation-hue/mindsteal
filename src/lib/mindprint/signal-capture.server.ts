import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendSignalLeadToCommand, type SignalLeadStatus } from "@/lib/command-bridge.server";
import {
  DAILY_SIGNAL_LOOKUPS, DAILY_SIGNAL_TEXT_PREVIEWS, PRIVATE_MIND_CODE_DAYS, parsePrivateMindCode,
  signalConsentFromNotes, signalLeadNotes, type PrivateMindAccess, type SignalMode,
} from "./signal-capture";

function hmac(secret: string, value: string) {
  if (!secret || secret.length < 32) throw new Error("Signal Capture is not configured.");
  return createHmac("sha256",secret).update(value).digest("hex");
}
const secret = () => process.env["SESSION_SECRET"] || "";
const ownerSig = (owner: string, key: string, salt: string) => hmac(salt,JSON.stringify(["signal-owner",owner,key]));
const tokenDigest = (key:string, nonce:string, salt:string) => hmac(salt,JSON.stringify(["signal-token",key,nonce]));
const matches = (a:string,b:string) => /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) &&
  timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));

export function issuePrivateMindCode(key:string,owner:string,salt=secret(),now=Date.now(),nonce=randomBytes(32).toString("hex")) {
  const code="MIND1."+key+"."+nonce;
  if(!parsePrivateMindCode(code))throw new Error("Invalid Mind Code.");
  const access:PrivateMindAccess={owner:ownerSig(owner,key,salt),digest:tokenDigest(key,nonce,salt),
    expiresAt:new Date(now+PRIVATE_MIND_CODE_DAYS*86400_000).toISOString()};
  return {code,access};
}
export function authorizePrivateMindCode(code:string,owner:string,access:PrivateMindAccess|undefined,salt=secret(),now=Date.now()) {
  const parsed=parsePrivateMindCode(code);
  return !!parsed && !!access && typeof access.owner==="string" && typeof access.digest==="string" &&
    Date.parse(access.expiresAt)>now &&
    matches(access.owner,ownerSig(owner,parsed.key,salt)) && matches(access.digest,tokenDigest(parsed.key,parsed.nonce,salt));
}

/** Each candidate claims three unique PKs in one atomic database insert.
 * No count-then-write race: even concurrent requests across workers cannot
 * exceed three external scans a UTC day or one per account/mailbox in that mode. */
export function quotaCandidateKeys(owner:string,email:string,mode:SignalMode,now=Date.now(),salt=secret()) {
  const prefix="signal-capture-quota:v1:"+new Date(now).toISOString().slice(0,10)+":"+mode+":";
  const account=prefix+"account:"+hmac(salt,JSON.stringify(["account",owner]));
  const mailbox=prefix+"mailbox:"+hmac(salt,JSON.stringify(["mailbox",email.toLowerCase().trim()]));
  return Array.from({length:mode==="public_lookup"?DAILY_SIGNAL_LOOKUPS:DAILY_SIGNAL_TEXT_PREVIEWS},(_,i)=>
    [account,mailbox,prefix+"slot:"+i]);
}
export async function claimSignalQuota(candidates:string[][],claim:(keys:string[])=>Promise<boolean>) {
  for (const keys of candidates) if (await claim(keys)) return true;
  return false;
}
export async function reserveVerifiedSignalQuota(owner:string,email:string,mode:SignalMode) {
  const candidates=quotaCandidateKeys(owner,email,mode);
  const used=await supabaseAdmin.from("mindprint_vault").select("id").in("id",candidates[0].slice(0,2)).limit(1);
  if(used.error)throw new Error("The daily Mindprint allowance could not be verified.");
  if(used.data?.length)return false;
  const result=await claimSignalQuota(candidates,async(keys)=>{
    // Reuse the server-only vault registry's unique ID constraint. Quota records
    // are not linked to any account vault and include neither email nor URL.
    const {error}=await supabaseAdmin.from("mindprint_vault").insert(keys.map(id=>({
      id,state:{schema:"mindprint.signal-quota/v1"},updated_at:new Date().toISOString(),
    })));
    if(!error)return true;
    if(error.code==="23505")return false;
    throw new Error("The daily Mindprint allowance could not be verified.");
  });
  // Keep only recent private quota rows. A separate fixed prefix limits deletion
  // to this registry, never an owner vault/report.
  await supabaseAdmin.from("mindprint_vault").delete().like("id","signal-capture-quota:v1:%")
    .lt("updated_at",new Date(Date.now()-7*86400_000).toISOString()).then(()=>undefined,()=>undefined);
  return result;
}

export function stableSignalLeadId(owner:string,salt=secret()) {
  const h=hmac(salt,JSON.stringify(["mindprint-signal-lead",owner])).slice(0,32);
  return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);
}
export type VerifiedSignalLead={owner:string;email:string;url:string;name?:string;company?:string;followUpConsent:boolean};
export async function recordVerifiedSignalLead(lead:VerifiedSignalLead,status:SignalLeadStatus,sourceCount?:number) {
  const id=stableSignalLeadId(lead.owner);
  const patch={
    email:lead.email,
    linkedin_url:lead.url,
    full_name:lead.name || "Verified Mindprint requester",
    company:lead.company||null,
    input_mode:"url",
    notes:signalLeadNotes(lead.followUpConsent),
    profile_text:null,
    scan_preview:null,
    scan_status: status==="queued"?"submitted":status==="completed"||status==="delivered"?"completed":status==="failed"?"failed":"limited",
    source_count:typeof sourceCount==="number"?sourceCount:null,
    updated_at:new Date().toISOString(),
  };
  let followUpConsent=lead.followUpConsent;
  // Never overwrite the owner's contact-workflow status (new/contacted/closed).
  // Completion changes only scan state, not consent; an intervening opt-out
  // on another device cannot be overwritten by an in-flight scan.
  if(status==="queued"){
    const updated=await supabaseAdmin.from("mindprint_public_leads").update(patch).eq("id",id).select("id").maybeSingle();
    if(updated.error)throw new Error("Verified lead could not be saved.");
    if(!updated.data){
      const inserted=await supabaseAdmin.from("mindprint_public_leads").insert({id,...patch});
      if(inserted.error?.code==="23505"){
        const retry=await supabaseAdmin.from("mindprint_public_leads").update(patch).eq("id",id);
        if(retry.error)throw new Error("Verified lead could not be saved.");
      }else if(inserted.error)throw new Error("Verified lead could not be saved.");
    }
  } else {
    const updated=await supabaseAdmin.from("mindprint_public_leads")
      .update({scan_status:patch.scan_status,source_count:patch.source_count,updated_at:patch.updated_at})
      .eq("id",id).eq("email",lead.email).eq("linkedin_url",lead.url).select("notes").maybeSingle();
    if(updated.error||!updated.data)throw new Error("Verified lead status could not be saved.");
    followUpConsent=signalConsentFromNotes(updated.data.notes)===true;
  }
  // Only the verified mailbox and service status cross to Command. No research,
  // psychological characteristics, code, profile URL, or private excerpts.
  const commandReceived=await sendSignalLeadToCommand({id,email:lead.email,status,followUpConsent});
  return {commandReceived,followUpConsent};
}
export async function getVerifiedSignalConsent(owner:string,email:string,url:string){
  const id=stableSignalLeadId(owner);
  const found=await supabaseAdmin.from("mindprint_public_leads")
    .select("notes").eq("id",id).eq("email",email).eq("linkedin_url",url).maybeSingle();
  if(found.error)return false;
  return signalConsentFromNotes(found.data?.notes)===true;
}

export async function updateVerifiedSignalConsent(owner:string,email:string,url:string,followUpConsent:boolean){
  const id=stableSignalLeadId(owner);
  const found=await supabaseAdmin.from("mindprint_public_leads")
    .select("id,scan_status").eq("id",id).eq("email",email).eq("linkedin_url",url).maybeSingle();
  if(found.error)throw new Error("Your follow-up preference could not be verified.");
  if(!found.data)return false;
  const updated=await supabaseAdmin.from("mindprint_public_leads").update({
    notes:signalLeadNotes(followUpConsent),updated_at:new Date().toISOString(),
  }).eq("id",id).eq("email",email).eq("linkedin_url",url);
  if(updated.error)throw new Error("Your follow-up preference could not be saved.");
  const status:SignalLeadStatus=found.data.scan_status==="completed"?"completed":
    found.data.scan_status==="failed"?"failed":found.data.scan_status==="submitted"?"queued":"limited";
  await sendSignalLeadToCommand({id,email,status,followUpConsent});
  return true;
}
