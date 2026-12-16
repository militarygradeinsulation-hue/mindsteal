/** Lossless edits against the last loaded cloud snapshot.
 * Record ids are explicit; a change to one profile never uploads the rest.
 * Applying a delta verifies every changed value before a write. Other devices'
 * unrelated additions are preserved, and a conflicting edit cannot overwrite them.
 */
import type { AppState } from "./types";
const LIST_KEYS = ["mindprints","notes","comments","audit","queue","lenses","playbooks","reports","shares","integrations","reminders","memories","councilMemories","relationships","companyWorkspaces","trailNotes","linkedinDrafts","profileResumes"] as const;
const VALUE_KEYS = [...LIST_KEYS,"folders","settings","resumeStudio"] as const satisfies readonly (keyof AppState)[];
// Compile-time guard: adding a new AppState field must update the cloud protocol.
const allStateFieldsCovered: Exclude<keyof AppState, typeof VALUE_KEYS[number]> extends never ? true : never = true;
void allStateFieldsCovered;
type JsonRecord = Record<string, unknown>;
type Edit = { before?: unknown; value?: unknown };
type RecordEdit = Edit & { id: string };
export type VaultDelta = {
  fields: { key: string; before?: unknown; value?: unknown }[];
  lists: { key: string; edits: RecordEdit[]; order: string[] }[];
};
const isObject = (x: unknown): x is JsonRecord => !!x && typeof x === "object" && !Array.isArray(x);
const owns = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o,key);
const own = (o: JsonRecord, key: string) => owns(o,key) ? o[key] : undefined;
const allowed = new Set<string>(VALUE_KEYS);
const listAllowed = new Set<string>(LIST_KEYS);
const safeId = (s:unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 512;
export function equalVaultJson(a: unknown,b: unknown): boolean {
  if(a===b) return true;
  if(Array.isArray(a) || Array.isArray(b)) return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equalVaultJson(x,b[i]));
  if(!isObject(a)||!isObject(b)) return false;
  // JSON serialization omits undefined object properties. Postgres JSONB
  // changes key order, so do not compare raw JSON.stringify strings.
  const keys = Object.keys(a).filter(k=>a[k]!==undefined), other = Object.keys(b).filter(k=>b[k]!==undefined);
  return keys.length===other.length && keys.every(k=>owns(b,k)&&equalVaultJson(a[k],b[k]));
}
function keyed(x:unknown): Map<string,JsonRecord>|null {
  if(!Array.isArray(x))return null;
  const out=new Map<string,JsonRecord>();
  for(const row of x){if(!isObject(row)||!safeId(row.id)||out.has(row.id))return null;out.set(row.id,row);}
  return out;
}
export function buildVaultDelta(before:object,after:object):VaultDelta {
  const a=before as JsonRecord,b=after as JsonRecord,fields:VaultDelta["fields"]=[],lists:VaultDelta["lists"]=[];
  for(const key of VALUE_KEYS){
    const old=own(a,key),next=own(b,key);
    if(equalVaultJson(old,next))continue;
    const oldList=listAllowed.has(key)?keyed(old):null,nextList=listAllowed.has(key)?keyed(next):null;
    if(oldList&&nextList){
      const edits:RecordEdit[]=[];
      for(const id of new Set([...oldList.keys(),...nextList.keys()])){
        const prior=oldList.get(id),value=nextList.get(id);
        if(!equalVaultJson(prior,value))edits.push({id,before:prior,value});
      }
      lists.push({key,edits,order:[...nextList.keys()]});
    }else fields.push({key,before:old,value:next});
  }
  return {fields,lists};
}
export const vaultDeltaEmpty=(d:VaultDelta)=>d.fields.length===0&&d.lists.length===0;
export function validateVaultDelta(raw:unknown):VaultDelta {
  if(!isObject(raw)||!Array.isArray(raw.fields)||!Array.isArray(raw.lists)||raw.fields.length+raw.lists.length>VALUE_KEYS.length) throw new Error("Invalid delta");
  const keys=new Set<string>();
  for(const f of raw.fields){
    if(!isObject(f)||typeof f.key!=="string"||!allowed.has(f.key)||keys.has(f.key)||(!owns(f,"before")&&!owns(f,"value")))throw new Error("Invalid field edit");
    keys.add(f.key);
  }
  for(const l of raw.lists){
    if(!isObject(l)||typeof l.key!=="string"||!listAllowed.has(l.key)||keys.has(l.key)||!Array.isArray(l.edits)||!Array.isArray(l.order)||l.edits.length>100000||l.order.length>100000)throw new Error("Invalid list edit");
    keys.add(l.key);
    const ids=new Set<string>();
    for(const e of l.edits){
      if(!isObject(e)||!safeId(e.id)||ids.has(e.id)||(!owns(e,"before")&&!owns(e,"value")))throw new Error("Invalid record edit");
      for(const x of [e.before,e.value])if(x!==undefined&&(!isObject(x)||x.id!==e.id))throw new Error("Invalid record identity");
      ids.add(e.id);
    }
    if(!l.order.every(safeId)||new Set(l.order).size!==l.order.length)throw new Error("Invalid list order");
  }
  return raw as unknown as VaultDelta;
}
/** Returns null if any touched item was changed independently. Retrying after an
 * acknowledgement was lost is idempotent. Do not change current when rejecting. */
export function applyVaultDelta(current:object,delta:VaultDelta):JsonRecord|null {
  const out={...current} as JsonRecord;
  const accepts=(remote:unknown,e:Edit)=>equalVaultJson(remote,e.before)||equalVaultJson(remote,e.value);
  for(const f of delta.fields){
    if(!accepts(own(out,f.key),f))return null;
    if(f.value===undefined)delete out[f.key];else out[f.key]=f.value;
  }
  for(const l of delta.lists){
    const map=keyed(own(out,l.key));if(!map)return null;
    for(const e of l.edits){
      if(!accepts(map.get(e.id),e))return null;
      if(e.value===undefined)map.delete(e.id);else if(isObject(e.value))map.set(e.id,e.value);else return null;
    }
    const order=new Set([...l.order,...map.keys()]);
    out[l.key]=[...order].flatMap(id=>map.has(id)?[map.get(id)!]:[]);
  }
  return out;
}
