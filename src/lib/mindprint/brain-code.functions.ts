import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "../gate.server";
import { attachGateToken } from "../gate-client";
import { parseBrainCode, brainKey, matchBrainProfile } from "./brain-code";
import { asState, findShare, ownerFromShareToken, grantedBrainPerson } from "./report-share-policy";
import { buildBrainCodeReport } from "./brain-code-report";

export const resolveBrainCode = createServerFn({method:"POST"})
  .middleware([attachGateToken])
  .inputValidator((d:{code:string})=>({code:z.string().trim().min(1).max(440).parse(d.code)}))
  .handler(async ({data})=>{
    const parsed=parseBrainCode(data.code);
    if(!parsed)return {status:"invalid" as const};
    const owner=parsed.token?ownerFromShareToken(parsed.token):await getGateUser();
    if(!owner)return {status:parsed.token?"unavailable" as const:"locked" as const};
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const {data:row,error}=await supabaseAdmin.from("mindprint_vault").select("state").eq("id",owner).maybeSingle();
    const state=!error&&row?.state?asState(row.state):null;
    if(!state)return {status:"unavailable" as const};
    const found=parsed.token?findShare(state,parsed.token,"brain-code"):null;
    const mp=parsed.token
      ?found&&grantedBrainPerson(found.person,found.share)
      :matchBrainProfile(state.mindprints,parsed.key);
    if(!mp||mp.demo||brainKey(mp.id)!==parsed.key)return {status:"unavailable" as const};
    // The profile key is not a secret or a password. Old signatures may resolve
    // to the current evidence version, but only inside the authorized scope.
    const report=buildBrainCodeReport(mp,!!parsed.token);
    return {status:"ok" as const,report};
  });
