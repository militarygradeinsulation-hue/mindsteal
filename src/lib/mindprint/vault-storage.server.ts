import { decodeVault, MAX_VAULT_BYTES, type VaultPayload } from "./vault-transport";
import { applyVaultDelta, equalVaultJson, validateVaultDelta } from "./vault-delta";
import { asState, shares } from "./report-share-policy";
import { preserveServerViews } from "./report-view-events";
import { notesForVaultSave } from "./trail-notes";
import { SEED_STATE } from "./seed";

export type VaultFailure = "session"|"conflict"|"unavailable"|"size"|"invalid"|"configuration"|"database-read"|"database-write"|"transport";
export type VaultWriteResult = {ok:true; version:string|null}|{ok:false; reason:VaultFailure};
export type VaultReadResult = {ok:true; user:string; json:string|null; version:string|null}|{ok:false; reason:VaultFailure};
const fail = (reason:VaultFailure, code?:string) => {
  // Never log the vault, bearer token, credentials or database error message.
  console.warn("Mindprint cloud sync", reason, code ?? "");
  return {ok:false as const, reason};
};
const unexpected=(e:unknown):VaultFailure=>e instanceof Error&&/Missing Supabase environment variable/i.test(e.message)?"configuration":"transport";
async function admin() {const {supabaseAdmin}=await import("@/integrations/supabase/client.server");return supabaseAdmin;}
function validState(raw:unknown) {const state=asState(raw);return state&&Array.isArray(state.mindprints)&&Array.isArray(state.reports)?state:null;}
export async function readOwnerVault(user:string):Promise<VaultReadResult>{
  try{
    const db=await admin();
    const {data,error}=await db.from("mindprint_vault").select("state,updated_at").eq("id",user).maybeSingle();
    if(error)return fail("database-read",error.code);
    if(data&&!validState(data.state))return fail("invalid");
    return {ok:true,user,json:data?JSON.stringify(data.state):null,version:data?.updated_at??null};
  }catch(e){return fail(unexpected(e));}
}
/** Existing single-row vault remains canonical. The authenticated caller, not
 * payload identity, selects the row. The conditional write preserves server-side
 * report view events and prevents racing app/server writes. */
/** Deltas the database can apply on its own: list edits outside the two lists the
 * server rewrites (report-view counts on shares, private trail notes) and plain
 * value fields. Anything else takes the full in-app merge below. */
const SERVER_MERGED=new Set(["shares","trailNotes"]),LIST_FIELDS=new Set(["mindprints","reports","notes","comments","audit","queue","lenses","playbooks","integrations","reminders","memories","councilMemories","relationships","companyWorkspaces","linkedinDrafts","shares","trailNotes"]);
export function dbAppliesDelta(delta:{fields:{key:string}[];lists:{key:string}[]}){
  return delta.lists.every(l=>!SERVER_MERGED.has(l.key))&&delta.fields.every(f=>!LIST_FIELDS.has(f.key));
}
export async function writeOwnerVault(user:string,payload:VaultPayload,mode:"snapshot"|"delta",expectedVersion?:string|null):Promise<VaultWriteResult>{
  if(payload.owner!==undefined&&payload.owner!==user)return fail("session");
  let decoded:object;
  try{decoded=await decodeVault(payload);}catch{return fail("invalid");}
  try{
    const db=await admin();
    // Record-level edits are applied inside Postgres: the app server never loads
    // and re-uploads the whole vault, which ran it out of memory on large vaults.
    if(mode==="delta"){
      let delta;
      try{delta=validateVaultDelta(decoded);}catch{return fail("invalid");}
      if(dbAppliesDelta(delta)){
        const {data,error}=await db.rpc("mindprint_apply_vault_delta" as never,{p_id:user,p_delta:delta,p_max:MAX_VAULT_BYTES} as never);
        const code=(error as {code?:string}|null)?.code;
        // Function not installed yet (migration pending): use the in-app merge below.
        if(error&&code!=="PGRST202"&&code!=="42883")return fail("database-write",code);
        const r=error?null:data as unknown as {ok?:boolean;reason?:string;version?:string}|null;
        if(r?.ok)return {ok:true,version:r.version??null};
        if(r?.reason==="conflict"||r?.reason==="size")return fail(r.reason);
        if(r&&r.reason!=="missing")return fail("database-write");
      }
    }
    for(let attempt=0;attempt<2;attempt++){
      const {data:remote,error:readError}=await db.from("mindprint_vault").select("state,updated_at").eq("id",user).maybeSingle();
      if(readError)return fail("database-read",readError.code);
      const current=remote?validState(remote.state):null;
      if(remote&&!current)return fail("invalid");
      let incoming:ReturnType<typeof validState>;
      if(mode==="delta"){
        let delta;
        try{delta=validateVaultDelta(decoded);}catch{return fail("invalid");}
        const applied=applyVaultDelta(current??SEED_STATE,delta);
        if(!applied)return fail("conflict");
        incoming=validState(applied);
      }else{
        // Stable endpoint requires the version read by this browser. The
        // legacy RPC is retained for older clients and follows its old CAS.
        if(expectedVersion!==undefined&&expectedVersion!==(remote?.updated_at??null)){
          if(current&&equalVaultJson(current,decoded))return {ok:true,version:remote!.updated_at};
          return fail("conflict");
        }
        incoming=validState(decoded);
      }
      if(!incoming)return fail("invalid");
      const safeState={...incoming,...(current?{shares:preserveServerViews(shares(incoming),shares(current))}:{}),
        trailNotes:notesForVaultSave(incoming.mindprints,current?.trailNotes,incoming.trailNotes)};
      if(current&&equalVaultJson(current,safeState))return {ok:true,version:remote!.updated_at};
      if(new TextEncoder().encode(JSON.stringify(safeState)).length>MAX_VAULT_BYTES)return fail("size");
      const previous=remote?Date.parse(remote.updated_at):0;
      const version=new Date(Math.max(Date.now(),Number.isFinite(previous)?previous+1:0)).toISOString();
      const row={state:safeState as never,updated_at:version};
      if(remote){
        const {data:saved,error}=await db.from("mindprint_vault").update(row).eq("id",user).eq("updated_at",remote.updated_at).select("updated_at").maybeSingle();
        if(error)return fail("database-write",error.code);
        if(saved)return {ok:true,version:saved.updated_at};
      }else{
        const {data:saved,error}=await db.from("mindprint_vault").insert({id:user,...row}).select("updated_at").maybeSingle();
        if(error&&error.code!=="23505")return fail("database-write",error.code);
        if(saved)return {ok:true,version:saved.updated_at};
      }
      // A delta can safely retry after an unrelated compare-and-swap race.
      // A stale snapshot is never retried against a new row version.
      if(mode==="snapshot")return fail("conflict");
    }
    return fail("conflict");
  }catch(e){return fail(unexpected(e));}
}
