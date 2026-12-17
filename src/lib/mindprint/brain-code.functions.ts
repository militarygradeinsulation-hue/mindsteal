import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import { attachGateToken } from "../gate-client";
import { parseBrainCode, brainKey, matchBrainProfile } from "./brain-code";
import { asState, findShare, ownerFromShareToken, grantedBrainPerson } from "./report-share-policy";
import { buildBrainCodeReport } from "./brain-code-report";
import { parseWebsiteBrainCode, websiteReport } from "./public-brain-code";

export const resolveBrainCode = createServerFn({method:"POST"})
  .middleware([attachGateToken])
  .inputValidator((d:{code:string})=>({code:z.string().trim().min(1).max(440).parse(d.code)}))
  .handler(async ({data})=>{
    const website=parseWebsiteBrainCode(data.code);
    if(website){
      const {resolveWebsiteBrain}=await import("./brain-code-registry.server");
      const report=await resolveWebsiteBrain(website.key);
      return report?{status:"ok" as const,report}:{status:"unavailable" as const};
    }
    const parsed=parseBrainCode(data.code);
    if(!parsed)return {status:"invalid" as const};
    const owner=parsed.token?ownerFromShareToken(parsed.token):await getGateUser();
    const published=async()=>{
      if(parsed.token)return null;
      const {resolveLegacyBrain}=await import("./brain-code-registry.server");
      return resolveLegacyBrain(parsed.key);
    };
    if(!owner){
      const report=await published();
      return report?{status:"ok" as const,report}:{status:parsed.token?"unavailable" as const:"locked" as const};
    }
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const {data:row,error}=await supabaseAdmin.from("mindprint_vault").select("state").eq("id",owner).maybeSingle();
    const state=!error&&row?.state?asState(row.state):null;
    if(!state){const report=await published();return report?{status:"ok" as const,report}:{status:"unavailable" as const};}
    const found=parsed.token?findShare(state,parsed.token,"brain-code"):null;
    const mp=parsed.token
      ?found&&grantedBrainPerson(found.person,found.share)
      :matchBrainProfile(state.mindprints,parsed.key);
    if(!mp||mp.demo||brainKey(mp.id)!==parsed.key){const report=await published();return report?{status:"ok" as const,report}:{status:"unavailable" as const};}
    // The profile key is not a secret or a password. Old signatures may resolve
    // to the current evidence version, but only inside the authorized scope.
    const report=buildBrainCodeReport(mp,!!parsed.token);
    return {status:"ok" as const,report};
  });

/** A workspace owner may explicitly publish a professional-only snapshot.
 * No existing private profile is exposed just because a code was generated. */
export const manageWebsiteBrainCode=createServerFn({method:"POST"})
  .middleware([attachGateToken])
  .inputValidator((value:{profileId:string;action:"load"|"publish"|"revoke";consent?:boolean})=>z.object({
    profileId:z.string().min(1).max(140),action:z.enum(["load","publish","revoke"]),consent:z.boolean().optional()
  }).parse(value))
  .handler(async({data})=>{
    const owner=await getGateUser();
    if(!owner)throw new Error("Unlock your workspace to manage this profile's website code.");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const {websiteKey,loadWebsiteBrain,saveWebsiteBrain,websiteGrantCurrent,websiteGrantLive,saveBrainAlias}=await import("./brain-code-registry.server");
    const key=websiteKey("workspace",owner,data.profileId);
    const previous=await loadWebsiteBrain(key);
    const saved=previous?.state;
    if(data.action==="load"){
      if(!saved)return {published:false,code:null as string|null};
      const published=saved.published&&await websiteGrantLive(saved);
      if(published)await saveBrainAlias(brainKey(data.profileId),key).catch(()=>undefined);
      return {published,code:published?saved.report.signature.code:null,needsRepublish:published&&!(await websiteGrantCurrent(saved))};
    }
    if(data.action==="revoke"){
      if(saved)await saveWebsiteBrain({...saved,published:false,approvedAt:undefined},previous);
      return {published:false,code:null as string|null};
    }
    if(data.consent!==true)throw new Error("Explicit permission to share this person's professional information is required.");
    const {data:row,error}=await supabaseAdmin.from("mindprint_vault").select("state").eq("id",owner).maybeSingle();
    if(error)throw new Error("Workspace unavailable.");
    const state=asState(row?.state),person=state?.mindprints.find(p=>p.id===data.profileId&&!p.demo);
    if(!person)throw new Error("Save this profile to your workspace before publishing.");
    const report=websiteReport(buildBrainCodeReport(person,true),key);
    if(!report.sources.length||(!report.evidence.length&&!report.timeline.length&&!report.signature.terms.length))throw new Error("No shareable professional evidence is available. Add attributable sources first.");
    await saveWebsiteBrain({schema:"mindprint.website-brain/v2",key,published:true,report,approvedAt:new Date().toISOString(),
      grant:{owner,profileId:person.id,profileUpdatedAt:person.updatedAt}},previous);
    await saveBrainAlias(brainKey(person.id),key);
    return {published:true,code:report.signature.code,needsRepublish:false};
  });
