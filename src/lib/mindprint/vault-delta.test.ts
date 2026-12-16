import { describe, expect, it } from "vitest";
import { applyVaultDelta,buildVaultDelta,equalVaultJson,validateVaultDelta,vaultDeltaEmpty } from "./vault-delta";
import { encodeVault,decodeVault } from "./vault-transport";
const profile=(id:string,text:string)=>({id,text});
const large={mindprints:Array.from({length:113},(_,i)=>profile("p"+i,("Saved source "+i+" café. ").repeat(4500))),reports:[{id:"r1",version:1}],folders:["original"],settings:{workspace:"A"}};
describe("record-level cloud delta",()=>{
  it("sends only the changed record from a large private vault and preserves all original source text",async()=>{
    expect(JSON.stringify(large).length).toBeGreaterThan(8_000_000);
    const updated={...large,mindprints:large.mindprints.map(p=>p.id==="p4"?{...p,text:"Edited source"}:p)};
    const delta=buildVaultDelta(large,updated);
    expect(delta.lists[0].edits.map(x=>x.id)).toEqual(["p4"]);
    expect(JSON.stringify(delta).length).toBeLessThan(JSON.stringify(large).length/10);
    const restored=validateVaultDelta(await decodeVault(await encodeVault(delta)));
    expect(applyVaultDelta(large,restored)).toEqual(updated);
  });
  it("acknowledges an unchanged snapshot and ignores JSONB key order",()=>{
    expect(equalVaultJson({b:1,a:{x:2},z:undefined},{a:{x:2},b:1})).toBe(true);
    expect(vaultDeltaEmpty(buildVaultDelta(large,JSON.parse(JSON.stringify(large))))).toBe(true);
  });
  it("preserves unrelated concurrent records and handles repeated delivery",()=>{
    const original={mindprints:[profile("a","old"),profile("b","keep")],reports:[],folders:["one"]};
    const edited={...original,mindprints:[profile("a","edited"),profile("b","keep")]};
    const delta=validateVaultDelta(JSON.parse(JSON.stringify(buildVaultDelta(original,edited))));
    const concurrent={...original,mindprints:[profile("a","old"),profile("b","changed elsewhere"),profile("c","new elsewhere")],reports:[{id:"extra"}]};
    const result=applyVaultDelta(concurrent,delta);
    expect(result?.mindprints).toEqual([profile("a","edited"),profile("b","changed elsewhere"),profile("c","new elsewhere")]);
    expect(result?.reports).toEqual([{id:"extra"}]);
    expect(applyVaultDelta(result!,delta)).toEqual(result);
  });
  it("refuses a conflicting record or field edit without partial changes",()=>{
    const original={mindprints:[profile("a","old")],reports:[],folders:["one"]};
    const edited={...original,mindprints:[profile("a","local")],folders:["two"]};
    const concurrent={...original,mindprints:[profile("a","remote")]};
    expect(applyVaultDelta(concurrent,buildVaultDelta(original,edited))).toBeNull();
    expect(concurrent.folders).toEqual(["one"]);
    expect(applyVaultDelta({...original,folders:["other"]},buildVaultDelta(original,edited))).toBeNull();
  });
  it("synchronizes changes to a company workspace independently of profiles",()=>{
    const old={companyWorkspaces:[{id:"c1",name:"Old"},{id:"c2",name:"Other"}],mindprints:[]};
    const next={...old,companyWorkspaces:[{id:"c1",name:"New"},{id:"c2",name:"Other"}]};
    const delta=validateVaultDelta(JSON.parse(JSON.stringify(buildVaultDelta(old,next))));
    expect(delta.lists[0].key).toBe("companyWorkspaces");
    expect(applyVaultDelta(old,delta)).toEqual(next);
  });
  it("supports explicit deletions without deleting unrelated remote additions",()=>{
    const old={mindprints:[profile("a","old"),profile("b","keep")],reports:[]};
    const next={...old,mindprints:[profile("b","keep")]};
    const delta=validateVaultDelta(JSON.parse(JSON.stringify(buildVaultDelta(old,next))));
    expect(applyVaultDelta({...old,mindprints:[...old.mindprints,profile("c","new")]},delta)?.mindprints).toEqual([profile("b","keep"),profile("c","new")]);
    expect(()=>validateVaultDelta({fields:[{key:"__proto__",value:{}}],lists:[]})).toThrow();
    expect(()=>validateVaultDelta({fields:[],lists:[{key:"mindprints",order:["a"],edits:[{id:"a",value:profile("b","wrong")}]}]})).toThrow();
  });
});
