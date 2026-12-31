import {describe,expect,it,vi} from "vitest";
import {
  parsePrivateMindCode,signalHandoff,signalLeadNotes,signalConsentFromNotes,DAILY_SIGNAL_LOOKUPS,
  DAILY_SIGNAL_TEXT_PREVIEWS,
} from "./signal-capture";
import {issuePrivateMindCode,authorizePrivateMindCode,quotaCandidateKeys,claimSignalQuota,stableSignalLeadId} from "./signal-capture.server";

const secret="test-fixture-only-not-an-application-secret";
const key="0".repeat(32),nonce="1".repeat(64);
const now=Date.parse("2026-12-31T16:00:00Z");
describe("Signal Capture private Mind Code",()=>{
  it("requires the same verified account, the current code, and an unexpired grant",()=>{
    const {code,access}=issuePrivateMindCode(key,"user-a",secret,now,nonce);
    expect(parsePrivateMindCode(code)).toEqual({key,nonce});
    expect(access).not.toHaveProperty("code");
    expect(JSON.stringify(access)).not.toContain(nonce);
    expect(authorizePrivateMindCode(code,"user-a",access,secret,now+1000)).toBe(true);
    expect(authorizePrivateMindCode(code,"user-b",access,secret,now+1000)).toBe(false);
    expect(authorizePrivateMindCode("MIND1."+key+"."+"2".repeat(64),"user-a",access,secret,now)).toBe(false);
    expect(authorizePrivateMindCode(code,"user-a",undefined,secret,now)).toBe(false);
    expect(authorizePrivateMindCode(code,"user-a",access,secret,Date.parse(access.expiresAt))).toBe(false);
  });
  it("invalidates previous codes on rotation without changing the report",()=>{
    const a=issuePrivateMindCode(key,"owner",secret,now,nonce);
    const b=issuePrivateMindCode(key,"owner",secret,now+10,"2".repeat(64));
    expect(authorizePrivateMindCode(a.code,"owner",b.access,secret,now+1000)).toBe(false);
    expect(authorizePrivateMindCode(b.code,"owner",b.access,secret,now+1000)).toBe(true);
    expect(()=>issuePrivateMindCode(key,"owner","too-short",now,nonce)).toThrow();
  });
  it("only accepts canonical public LinkedIn profile handoffs and discards extras",()=>{
    expect(signalHandoff("#brain-code-registration&profile="+encodeURIComponent("https://linkedin.com/in/example-person/?trk=x"))).toBe("https://www.linkedin.com/in/example-person");
    expect(signalHandoff("#brain-code-registration&profile="+encodeURIComponent("https://linkedin.com.evil.example/in/example-person"))).toBeNull();
    expect(signalHandoff("#brain-code-registration&profile="+encodeURIComponent("https://not-an-email@example.org"))).toBeNull();
    expect(signalHandoff("#brain-code-registration&profile=%bad")).toBeNull();
    expect(signalHandoff("#brain-code-registration")).toBeNull();
  });
});
describe("Signal Capture hard daily quotas",()=>{
  it("uses independent opaque account and mailbox keys plus fixed slots",()=>{
    const a=quotaCandidateKeys("user-a","person@example.com","public_lookup",now,secret);
    const b=quotaCandidateKeys("user-b","PERSON@example.com","public_lookup",now,secret);
    expect(a).toHaveLength(DAILY_SIGNAL_LOOKUPS);
    expect(a.every(x=>x.length===3)).toBe(true);
    expect(a[0][0]).not.toEqual(b[0][0]);
    expect(a[0][1]).toEqual(b[0][1]);
    expect(a[0][2]).toEqual(b[0][2]);
    expect(a.flat().join(" ")).not.toMatch(/user-a|person@example/);
    expect(quotaCandidateKeys("user-a","person@example.com","provided_text",now,secret)).toHaveLength(DAILY_SIGNAL_TEXT_PREVIEWS);
    expect(quotaCandidateKeys("user-a","person@example.com","public_lookup",now+86400_000,secret)[0]).not.toEqual(a[0]);
  });
  it("never exceeds globally fixed slots even for parallel requests",async()=>{
    const unique=new Set<string>();
    const atomic=async(ids:string[])=>{
      // Simulate one database statement: all PKs commit or none commit.
      if(ids.some(id=>unique.has(id)))return false;
      ids.forEach(id=>unique.add(id));return true;
    };
    const reqs=Array.from({length:20},(_,i)=>
      claimSignalQuota(quotaCandidateKeys("user-"+i,`person${i}@example.com`,"public_lookup",now,secret),atomic));
    expect((await Promise.all(reqs)).filter(Boolean)).toHaveLength(DAILY_SIGNAL_LOOKUPS);
    const replay=quotaCandidateKeys("user-0","person0@example.com","public_lookup",now,secret);
    expect(await claimSignalQuota(replay,atomic)).toBe(false);
    expect(unique.size).toBe(DAILY_SIGNAL_LOOKUPS*3);
    const text=quotaCandidateKeys("user-0","person0@example.com","provided_text",now,secret);
    expect(await claimSignalQuota(text,atomic)).toBe(true);
    expect(await claimSignalQuota(text,atomic)).toBe(false);
  });
  it("stops if the quota datastore fails",async()=>{
    const claim=vi.fn(async()=>{throw new Error("DB unavailable");});
    await expect(claimSignalQuota(quotaCandidateKeys("user","u@example.com","public_lookup",now,secret),claim)).rejects.toThrow();
    expect(claim).toHaveBeenCalledTimes(1);
  });
  it("keeps the lead ID stable and marketing consent explicit",()=>{
    const id=stableSignalLeadId("user-a",secret);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id).toBe(stableSignalLeadId("user-a",secret));
    expect(id).not.toBe(stableSignalLeadId("user-b",secret));
    expect(signalConsentFromNotes(signalLeadNotes(false))).toBe(false);
    expect(signalConsentFromNotes(signalLeadNotes(true))).toBe(true);
    expect(signalConsentFromNotes("ordinary lead")).toBeNull();
  });
});
