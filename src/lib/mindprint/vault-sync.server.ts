import { getGateUser } from "../gate.server";
import { readOwnerVault, writeOwnerVault, type VaultFailure } from "./vault-storage.server";
import { MAX_VAULT_BYTES, validateVaultPayload } from "./vault-transport";

const headers={"content-type":"application/json; charset=utf-8","cache-control":"private, no-store, max-age=0","vary":"Cookie, x-mp-gate"};
const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
const error=(reason:VaultFailure,status:number)=>reply({ok:false,reason},status);
/** Same-origin check for writes. Behind the preview proxy the handler sees an
 * internal request.url (http://localhost:8080), so the browser Origin is also
 * compared with the host the browser addressed (x-forwarded-host / host).
 * A cross-site page still fails: its Origin host never equals our host. */
/** www.example.com and example.com are the same site for this check. */
const bare=(host:string)=>host.toLowerCase().replace(/^www\./,"");
export const sameOrigin=(request:Request)=> {
  const origin=request.headers.get("origin"), site=request.headers.get("sec-fetch-site");
  if(!origin||site==="cross-site")return false;
  let originHost:string;try{originHost=new URL(origin).host;}catch{return false;}
  const url=new URL(request.url);
  const addressed=[url.host,request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(),request.headers.get("host")].filter((h):h is string=>!!h);
  // same-origin: exact host. same-site: only the www and apex form of the same host.
  if(site==="same-site")return addressed.some(h=>h!==originHost&&bare(h)===bare(originHost));
  return origin===url.origin||addressed.includes(originHost)||addressed.some(h=>bare(h)===bare(originHost));
};
const statusFor=(reason:VaultFailure)=>reason==="session"?401:reason==="conflict"?409:reason==="size"?413:reason==="invalid"?400:503;
export async function handleVaultRead(request:Request){
  const origin=request.headers.get("origin");
  if((origin&&!sameOrigin(request))||request.headers.get("sec-fetch-site")==="cross-site")return error("session",403);
  let user:string|null;try{user=await getGateUser();}catch{return error("configuration",503);}
  if(!user)return error("session",401);
  const result=await readOwnerVault(user);
  return result.ok?reply(result):reply(result,statusFor(result.reason));
}
async function boundedJson(request:Request):Promise<unknown>{
  const max=MAX_VAULT_BYTES+1024*1024;
  const length=Number(request.headers.get("content-length")||0);
  if(length>max)throw new RangeError("size");
  const reader=request.body?.getReader();
  if(!reader)throw new Error("body");
  const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,text="";
  try{
    for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new RangeError("size");}text+=decoder.decode(value,{stream:true});}
    text+=decoder.decode();
  }finally{reader.releaseLock();}
  return JSON.parse(text);
}
export async function handleVaultWrite(request:Request){
  // This is a regular HTTP handler, not a TanStack server function, so check
  // same-origin mutations explicitly. The signed access-code session still
  // selects the private vault and no client can choose another owner's row.
  if(!sameOrigin(request))return error("session",403);
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return error("invalid",415);
  let user:string|null;try{user=await getGateUser();}catch{return error("configuration",503);}
  if(!user)return error("session",401);
  let raw:unknown;
  try{raw=await boundedJson(request);}catch(e){return e instanceof RangeError?error("size",413):error("invalid",400);}
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return error("invalid",400);
  const data=raw as Record<string,unknown>;
  if(data.owner!==user)return error("session",403);
  if(data.mode!=="delta"&&data.mode!=="snapshot")return error("invalid",400);
  if(data.version!==null&&(typeof data.version!=="string"||data.version.length>80))return error("invalid",400);
  let payload;
  try{payload=validateVaultPayload(data.payload);}catch{return error("invalid",400);}
  const result=await writeOwnerVault(user,payload,data.mode,data.version as string|null);
  return result.ok?reply(result):reply(result,statusFor(result.reason));
}
