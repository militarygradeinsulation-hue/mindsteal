import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeVault } from "./vault-transport";
vi.mock("../gate-client",()=>({readGateToken:()=>"signed-test-token"}));
vi.mock("./vault.functions",()=>({loadVault:vi.fn(),saveVault:vi.fn()}));
import { readCloudVault,writeCloudVault } from "./vault-sync-client";
const respond=(x:object,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json"}});
describe("cloud HTTP client",()=>{
  const fetcher=vi.fn();
  beforeEach(()=>{fetcher.mockReset();vi.stubGlobal("fetch",fetcher);});
  afterEach(()=>vi.unstubAllGlobals());
  it("reads the existing owner vault using the signed session and no cache",async()=>{
    fetcher.mockResolvedValueOnce(respond({ok:true,user:"owner",json:"{}",version:"v1"}));
    expect(await readCloudVault()).toEqual({user:"owner",json:"{}",version:"v1"});
    expect(fetcher.mock.calls[0][0]).toBe("/api/vault-sync");
    expect(fetcher.mock.calls[0][1].headers.get("x-mp-gate")).toBe("signed-test-token");
    expect(fetcher.mock.calls[0][1].cache).toBe("no-store");
  });
  it("does not send unchanged snapshots, and transports changed profile records only",async()=>{
    const baseline={mindprints:[{id:"a",text:"old"},{id:"b",text:"private other"}],reports:[]};
    expect(await writeCloudVault({owner:"owner",snapshot:baseline,baseline,version:"v1"})).toEqual({ok:true,version:"v1"});
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(respond({ok:true,version:"v2"}));
    const snapshot={...baseline,mindprints:[{id:"a",text:"new"},baseline.mindprints[1]]};
    expect(await writeCloudVault({owner:"owner",snapshot,baseline,version:"v1"})).toEqual({ok:true,version:"v2"});
    const data=JSON.parse(fetcher.mock.calls[0][1].body);
    expect(data.mode).toBe("delta");expect(data.owner).toBe("owner");
    expect(JSON.stringify(await decodeVault(data.payload))).not.toContain("private other");
  });
  it("never claims success on a rejected or interrupted request",async()=>{
    fetcher.mockResolvedValueOnce(respond({ok:false,reason:"session"},401));
    await expect(readCloudVault()).rejects.toThrow("session");
    fetcher.mockRejectedValueOnce(new Error("offline"));
    await expect(readCloudVault()).rejects.toThrow("transport");
  });
});
