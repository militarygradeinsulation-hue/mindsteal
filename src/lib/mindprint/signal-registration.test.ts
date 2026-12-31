import {beforeEach,describe,expect,it,vi} from "vitest";
import type {WebsiteBrainState} from "./public-brain-code";

const mock=vi.hoisted(()=>({
  user:{id:"account-A",email:"verified@example.com",email_confirmed_at:"2026-12-31",is_anonymous:false} as any,
  load:vi.fn(),save:vi.fn(),lead:vi.fn(),quota:vi.fn(),research:vi.fn(),consent:vi.fn(),
  called:0,existing:null as any,
}));
vi.mock("@/integrations/supabase/client.server",()=>({supabaseAdmin:{
  auth:{getUser:async()=>({data:{user:mock.user},error:null})},
  from:()=>({
    select:()=>({eq:()=>({gte:async()=>({count:0,error:null})})}),
    insert:async()=>({error:null}),
  }),
}}));
vi.mock("./brain-code-registry.server",()=>({
  websiteKey:()=>"0".repeat(32),loadWebsiteBrain:mock.load,saveWebsiteBrain:mock.save,
}));
vi.mock("./signal-capture.server",async(importOriginal)=>{
  const actual=await importOriginal<typeof import("./signal-capture.server")>();
  return {...actual,reserveVerifiedSignalQuota:mock.quota,recordVerifiedSignalLead:mock.lead,updateVerifiedSignalConsent:mock.consent};
});
vi.mock("./autofill.functions",()=>({runPublicSourceEnrichment:mock.research}));
vi.mock("./competitor-research.server",()=>({discoverCompetitiveLandscape:vi.fn(),unavailableCompetitiveLandscape:vi.fn()}));
import {publicBrainRegistration} from "./public-funnel.server";
import {issuePrivateMindCode} from "./signal-capture.server";

const key="0".repeat(32),url="https://www.linkedin.com/in/example-person",secret="test-fixture-only-not-an-application-secret";
const base=()=>({
  schema:"mindprint.website-brain/v2",
  key,published:false,
  report:{identity:{name:"Private person"},signature:{key,code:"HIF2[UN]:"+key},sources:[],scope:"Approved professional information"} as any,
}) as WebsiteBrainState;
const request=(body:Record<string,unknown>,auth=true)=>new Request("https://mindsteal.lovable.app/api/public/mindprint?action=brain-registration",{
  method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:"Bearer fixture-token"}:{})},body:JSON.stringify(body),
});
beforeEach(()=>{
  vi.stubEnv("SESSION_SECRET",secret);
  mock.user={id:"account-A",email:"verified@example.com",email_confirmed_at:"2026-12-31",is_anonymous:false};
  mock.load.mockReset().mockResolvedValue(null);
  mock.save.mockReset().mockResolvedValue(undefined);
  mock.lead.mockReset().mockImplementation(async lead=>({commandReceived:true,followUpConsent:lead.followUpConsent}));
  mock.quota.mockReset().mockResolvedValue(false);
  mock.research.mockReset();
  mock.consent.mockReset().mockResolvedValue(true);
});
describe("Mindprint verified Signal Capture registration",()=>{
  it("blocks unverified or anonymous accounts before research or lead tracking",async()=>{
    for(const user of [null,{...mock.user,email_confirmed_at:null},{...mock.user,is_anonymous:true}]){
      mock.user=user;
      const r=await publicBrainRegistration(request({action:"preview",url,consent:true,signalCapture:true}));
      expect(r.status).toBe(401);
    }
    expect(mock.lead).not.toHaveBeenCalled();expect(mock.research).not.toHaveBeenCalled();
  });
  it("requires actual self-profile consent and never trusts a body email",async()=>{
    const r=await publicBrainRegistration(request({action:"preview",url,consent:false,signalCapture:true,email:"imposter@example.com"}));
    expect(r.status).toBe(422);expect(mock.lead).not.toHaveBeenCalled();
    const limited=await publicBrainRegistration(request({action:"preview",url,consent:true,signalCapture:true,email:"imposter@example.com"}));
    expect(limited.status).toBe(429);
    expect(mock.lead.mock.calls[0][0]).toMatchObject({email:"verified@example.com",followUpConsent:false});
    expect(mock.lead.mock.calls.at(-1)?.[1]).toBe("limited");
    expect(mock.research).not.toHaveBeenCalled();
  });
  it("reuses a saved private report and issues a scoped code without a new paid scan",async()=>{
    mock.load.mockResolvedValue({state:base(),updatedAt:"2026-12-30"});
    const r=await publicBrainRegistration(request({action:"preview",url,consent:true,signalCapture:true,followUpConsent:true}));
    expect(r.status).toBe(200);const body=await r.json();
    expect(body.privateCode).toMatch(/^MIND1\./);expect(body.published).toBe(false);
    expect(body.code).toBe(null);expect(body.report.signature.code).not.toMatch(/^HIF2/);
    expect(mock.save.mock.calls[0][0].published).toBe(false);expect(mock.research).not.toHaveBeenCalled();
    expect(mock.lead.mock.calls.at(-1)?.[1]).toBe("completed");
  });
  it("allows private resolution solely to the verified owner and revokes code without publishing",async()=>{
    const {code,access}=issuePrivateMindCode(key,"account-A",secret);
    mock.load.mockResolvedValue({state:{...base(),privateAccess:access},updatedAt:"2026-12-30"});
    expect((await publicBrainRegistration(request({action:"resolve-private",privateCode:code},false))).status).toBe(401);
    const r=await publicBrainRegistration(request({action:"resolve-private",privateCode:code}));
    expect(r.status).toBe(200);expect((await r.json()).report.signature.code).not.toBe(code);
    mock.user.id="account-B";
    expect((await publicBrainRegistration(request({action:"resolve-private",privateCode:code}))).status).toBe(404);
    mock.user.id="account-A";
    const revoked=await publicBrainRegistration(request({action:"revoke-private",url}));
    expect(revoked.status).toBe(200);expect(mock.save.mock.calls.at(-1)?.[0].privateAccess).toBeUndefined();
    expect(mock.save.mock.calls.at(-1)?.[0].published).toBe(false);
  });
});
