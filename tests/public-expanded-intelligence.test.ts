import { describe,expect,it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { AutofillResult } from "../src/lib/mindprint/autofill.functions";
import { expandPublicMindprint } from "../src/lib/mindprint/public-expanded-intelligence";
import { DeepMindprintReport } from "../src/components/mp/public-expanded-report";

const sampleText=[
  "We use data and customer feedback to analyze operational performance and identify patterns across our sales processes.",
  "Our team works collaboratively to review business decisions, confirm evidence, and evaluate implementation risks before launch.",
  "I lead cross-functional teams and coach colleagues to improve accountability through better systems, communication and transparent reporting.",
  "I prioritize measurable outcomes and track customer service goals by examining evidence and adjusting strategy when needed.",
  "When we compare alternatives I ask for proof, the customer impact and the practical steps to deliver the change.",
  "I share examples of what worked, document project learnings and help teams decide on the next experiment.",
].join("\n");
const base:AutofillResult={
  ok:true,name:"Research Subject",role:"Operations Lead",company:"Sample Organization",
  headline:"Operations researcher",about:"",posts:[],searched:0,dossier:null,photoUrl:null,
  sources:[{kind:"linkedin",url:"https://www.linkedin.com/in/sample-research",title:"User-provided writing sample",
    excerpts:[sampleText]}],
};
describe("expanded public Mindprint intelligence",()=>{
  it("never fabricates findings from a bare profile URL",()=>{
    const data=expandPublicMindprint("https://www.linkedin.com/in/sample-research",{...base,sources:[]},"2026-11-01T12:00:00Z");
    expect(data.evidence.signals).toBe(0);
    expect(data.summary).toHaveLength(0);
    expect(data.spectrum).toHaveLength(0);
    expect(data.thinking).toHaveLength(0);
    expect(data.decisions).toHaveLength(0);
    expect(data.language).toBeNull();
    expect(data.questions).toHaveLength(0);
  });
  it("returns meaningful dimensions and every citation is a literal excerpt from supplied text",()=>{
    const data=expandPublicMindprint("https://www.linkedin.com/in/sample-research",base,"2026-11-01T12:00:00Z");
    expect(data.version).toBe(1);
    expect(data.evidence.signals).toBeGreaterThan(0);
    expect(data.evidence.sourceCount).toBe(1);
    expect(data.thinking.length).toBeGreaterThan(0);
    expect(data.language).not.toBeNull();
    expect(data.improveEvidence.length).toBeGreaterThan(0);
    for(const item of [...data.spectrum,...data.thinking,...data.trust,...data.proof,...data.leadership,...data.priorities,...data.decisions]){
      expect(item.evidenceCount).toBeGreaterThan(0);
      for(const c of item.citations)expect(sampleText).toContain(c.excerpt);
    }
    for(const c of data.observedSamples)expect(sampleText).toContain(c.excerpt);
  });
  it("has usable visual sections and preserves transparency rather than personality labels",()=>{
    const data=expandPublicMindprint("https://www.linkedin.com/in/sample-research",base,"2026-11-01T12:00:00Z");
    const html=renderToStaticMarkup(createElement(DeepMindprintReport,{data}));
    expect(html).toContain("Beyond the profile. Into the patterns.");
    expect(html).toContain("Six-lens intelligence map");
    expect(html).toContain("Decision making");
    expect(html).toContain("Working together");
    expect(html).toContain("Evidence");
    expect(html).not.toContain("Your MBTI type");
  });
});
