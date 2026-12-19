import { describe, it, expect } from "vitest";
import { legacyMindprintLocation, MINDPRINT_ORIGIN } from "./app-origin";
import { homepageShowcaseUrl } from "./homepage-showcase";
import { sharedReportUrl } from "./share-clipboard";
import { vaultAskReportUrl, paidAskReportUrl } from "./report-chat-context";

describe("current and historical Mindprint destinations",()=>{
  const origin="https://mindsteal.lovable.app";
  it("reuses saved tokens and report ids",()=>{
    expect(MINDPRINT_ORIGIN).toBe(origin);
    expect(homepageShowcaseUrl("owner.abc")).toBe(origin+"/shared-intel/owner.abc");
    expect(sharedReportUrl(MINDPRINT_ORIGIN,"owner.abc")).toBe(homepageShowcaseUrl("owner.abc"));
    expect(vaultAskReportUrl("rep_123")).toBe(origin+"/reports/rep_123?ask=1");
    expect(paidAskReportUrl("rep_123","a+b")).toBe(origin+"/ask-report?id=rep_123&token=a%2Bb");
  });
  it("preserves old routes and encoded parameters",()=>{
    for(const route of ["/","/reports/rep_123?ask=1","/shared-intel/owner.abc?view=quick","/mindprints/mp_1?view=brain","/ask-report?id=a&token=x%2By"]){
      expect(legacyMindprintLocation(new Request("https://forensicai.technology"+route))).toBe(origin+route);
      expect(legacyMindprintLocation(new Request(origin+route))).toBeNull();
    }
  });
  it("leaves auth, unrelated traffic and writes alone",()=>{
    for(const path of ["/login","/?code=test","/api/data","//example.org/reports","/assets/app.js"])
      expect(legacyMindprintLocation(new Request("https://forensicai.technology"+path))).toBeNull();
    expect(legacyMindprintLocation(new Request("https://forensicai.technology/reports",{method:"POST"}))).toBeNull();
  });
});
