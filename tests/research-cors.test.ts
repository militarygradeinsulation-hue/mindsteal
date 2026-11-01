import { describe,expect,it } from "vitest";
import { researchScanCorsHeaders, researchScanPreflight, withResearchScanCors,RESEARCH_MINDPRINT_ORIGIN } from "../src/lib/mindprint/public-scan-cors";

const endpoint = "https://mindsteal.lovable.app/api/public/mindprint?action=scan";
function req(origin:string,action="scan",method="POST"){
  return new Request("https://mindsteal.lovable.app/api/public/mindprint?action="+action,{
    method:"OPTIONS",
    headers:{"Origin":origin,"Access-Control-Request-Method":method,"Access-Control-Request-Headers":"Content-Type"},
  });
}
describe("Research Company Mindprint API origin policy",()=>{
  it("allows the Research Company scanner only for the scan action",()=>{
    const r=researchScanPreflight(req(RESEARCH_MINDPRINT_ORIGIN));
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(RESEARCH_MINDPRINT_ORIGIN);
    expect(r.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");
    expect(r.headers.get("Access-Control-Allow-Credentials")).toBeNull();
  });
  it("does not permit arbitrary sites or commercial endpoints",()=>{
    for(const q of [req("https://evil.example"),req("https://aetheris-research.lovable.app.evil.example"),req(RESEARCH_MINDPRINT_ORIGIN,"checkout"),req(RESEARCH_MINDPRINT_ORIGIN,"report"),req(RESEARCH_MINDPRINT_ORIGIN,"scan","DELETE")]){
      expect(researchScanPreflight(q).status).toBe(403);
      if(q.headers.get("Access-Control-Request-Method")==="POST")expect(researchScanCorsHeaders(q)).toBeNull();
    }
  });
  it("applies origin headers to both scan success and quota errors",()=>{
    const request=new Request(endpoint,{method:"POST",headers:{"Origin":RESEARCH_MINDPRINT_ORIGIN}});
    for(const status of [200,422,429,503]){
      const response=withResearchScanCors(request,Response.json({status},{status}));
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe(RESEARCH_MINDPRINT_ORIGIN);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });
  it("does not expose responses to unapproved sites",()=>{
    const request=new Request(endpoint,{method:"POST",headers:{"Origin":"https://other.example"}});
    const r=withResearchScanCors(request,Response.json({ok:true}));
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
