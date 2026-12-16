import { readGateToken } from "../gate-client";
import { loadVault,saveVault } from "./vault.functions";
import { encodeVault } from "./vault-transport";
import { buildVaultDelta, vaultDeltaEmpty } from "./vault-delta";
import type { VaultFailure, VaultWriteResult } from "./vault-storage.server";

const endpoint="/api/vault-sync";
export class VaultConnectionError extends Error {
  constructor(readonly reason:VaultFailure){super(reason);}
}
const allowed=new Set<VaultFailure>(["session","conflict","unavailable","size","invalid","configuration","database-read","database-write","transport"]);
function reasonOf(value:unknown,status:number):VaultFailure{
  const reason=(value as {reason?:VaultFailure}|null)?.reason;
  if(reason&&allowed.has(reason))return reason;
  return status===401||status===403?"session":status===409?"conflict":status===413?"size":"transport";
}
async function request(init:RequestInit){
  const token=readGateToken();
  const headers=new Headers(init.headers);
  if(token)headers.set("x-mp-gate",token);
  try{return await fetch(endpoint,{...init,headers,credentials:"same-origin",cache:"no-store"});}
  catch{throw new VaultConnectionError("transport");}
}
async function body(response:Response):Promise<unknown>{try{return await response.json();}catch{throw new VaultConnectionError(reasonOf(null,response.status));}}
export type CloudRead = {json:string|null;user:string|null;version?:string|null};
export async function readCloudVault():Promise<CloudRead>{
  const response=await request({method:"GET"});
  // Rolling-deploy compatibility only. Never mask a 401/403 or a database error.
  if(response.status===404||response.status===405){const legacy=await loadVault();return {json:legacy.json,user:legacy.user};}
  const data=await body(response) as {ok?:boolean;user?:string;json?:string|null;version?:string|null};
  if(!response.ok||!data?.ok)throw new VaultConnectionError(reasonOf(data,response.status));
  if(typeof data.user!=="string"||!(data.json===null||typeof data.json==="string")||!(data.version===null||typeof data.version==="string"))throw new VaultConnectionError("transport");
  return {json:data.json,user:data.user,version:data.version};
}
export type CloudWrite = {owner:string;snapshot:object;baseline?:object;version?:string|null};
export async function writeCloudVault(input:CloudWrite):Promise<VaultWriteResult|{ok:true;version?:undefined}>{
  const {owner,snapshot,baseline,version}=input;
  if(version===undefined){
    const result=await saveVault({data:{...await encodeVault(snapshot),owner}});
    return result.ok?{ok:true}:result;
  }
  let delta=baseline?buildVaultDelta(baseline,snapshot):undefined;
  if(delta&&vaultDeltaEmpty(delta))return {ok:true,version};
  let payload;
  try{payload=await encodeVault(delta??snapshot);}catch(e){if(!delta)throw e;delta=undefined;payload=await encodeVault(snapshot);}
  const response=await request({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({owner,version,mode:delta?"delta":"snapshot",payload})});
  const data=await body(response) as VaultWriteResult;
  if(!response.ok||!data?.ok)return {ok:false,reason:reasonOf(data,response.status)};
  if(data.version!==null&&typeof data.version!=="string")throw new VaultConnectionError("transport");
  return data;
}
