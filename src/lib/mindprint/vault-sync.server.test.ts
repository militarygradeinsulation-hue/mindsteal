import { beforeEach, describe, expect, it, vi } from "vitest";
const gate=vi.hoisted(()=>({getGateUser:vi.fn()}));
const db=vi.hoisted(()=>({readOwnerVault:vi.fn(),writeOwnerVault:vi.fn()}));
vi.mock("../gate.server",()=>gate);
vi.mock("./vault-storage.server",()=>db);
import { handleVaultRead,handleVaultWrite,sameOrigin } from "./vault-sync.server";
const endpoint="https://mindprint.example/api/vault-sync";
const make=(owner="owner",origin="https://mindprint.example")=>new Request(endpoint,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json"},body:JSON.stringify({owner,version:"2026-12-15",mode:"delta",payload:{state:{fields:[],lists:[]}}})});
describe("stable vault HTTP route",()=>{
  beforeEach(()=>{vi.clearAllMocks();gate.getGateUser.mockResolvedValue("owner");db.readOwnerVault.mockResolvedValue({ok:true,user:"owner",json:"{}",version:"v1"});db.writeOwnerVault.mockResolvedValue({ok:true,version:"v2"});});
  it("refuses anonymous reads and cross-origin or wrong-owner writes",async()=>{
    gate.getGateUser.mockResolvedValueOnce(null);
    expect((await handleVaultRead(new Request(endpoint))).status).toBe(401);
    expect((await handleVaultWrite(make("owner","https://evil.example"))).status).toBe(403);
    expect((await handleVaultWrite(make("another"))).status).toBe(403);
    expect(db.readOwnerVault).not.toHaveBeenCalled();expect(db.writeOwnerVault).not.toHaveBeenCalled();
  });
  it("reads privately and returns a database-confirmed version after writing",async()=>{
    const read=await handleVaultRead(new Request(endpoint));
    expect(read.headers.get("cache-control")).toContain("no-store");
    expect(await read.json()).toEqual({ok:true,user:"owner",json:"{}",version:"v1"});
    const saved=await handleVaultWrite(make());expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ok:true,version:"v2"});
    expect(db.writeOwnerVault).toHaveBeenCalledWith("owner",{state:{fields:[],lists:[]}},"delta","2026-12-15");
  });
  it("reports database failures and conflicts without false acknowledgements",async()=>{
    db.writeOwnerVault.mockResolvedValueOnce({ok:false,reason:"database-write"});
    const failure=await handleVaultWrite(make());expect(failure.status).toBe(503);expect(await failure.json()).toEqual({ok:false,reason:"database-write"});
    db.writeOwnerVault.mockResolvedValueOnce({ok:false,reason:"conflict"});
    expect((await handleVaultWrite(make())).status).toBe(409);
  });
  it("accepts the addressed host behind the preview proxy and still blocks other sites",()=>{
    const preview="https://id-preview--abc.lovable.app";
    const req=(origin:string|null,h:Record<string,string>={},site="same-origin")=>new Request("http://localhost:8080/api/vault-sync",{method:"POST",headers:{...(origin?{origin}:{}),"sec-fetch-site":site,...h}});
    expect(sameOrigin(req(preview,{"x-forwarded-host":"id-preview--abc.lovable.app"}))).toBe(true);
    expect(sameOrigin(req(preview,{host:"id-preview--abc.lovable.app"}))).toBe(true);
    expect(sameOrigin(req("https://evil.example",{"x-forwarded-host":"id-preview--abc.lovable.app"}))).toBe(false);
    expect(sameOrigin(req("https://other.lovable.app",{"x-forwarded-host":"id-preview--abc.lovable.app"},"same-site"))).toBe(false);
    expect(sameOrigin(req(preview,{"x-forwarded-host":"id-preview--abc.lovable.app"},"cross-site"))).toBe(false);
    expect(sameOrigin(req(null,{"x-forwarded-host":"id-preview--abc.lovable.app"}))).toBe(false);
    // Live domain: apex and www are the same site; other subdomains are not.
    expect(sameOrigin(req("https://www.forensicai.technology",{"x-forwarded-host":"forensicai.technology"},"same-site"))).toBe(true);
    expect(sameOrigin(req("https://forensicai.technology",{"x-forwarded-host":"www.forensicai.technology"},"same-site"))).toBe(true);
    expect(sameOrigin(req("https://forensicai.technology",{"x-forwarded-host":"forensicai.technology"}))).toBe(true);
    expect(sameOrigin(req("https://evil.forensicai.technology",{"x-forwarded-host":"forensicai.technology"},"same-site"))).toBe(false);
    expect(sameOrigin(req("not a url"))).toBe(false);
  });
});
