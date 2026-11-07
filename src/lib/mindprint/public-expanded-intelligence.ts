/**
 * Public, evidence-limited expansion of the existing Quick Mindprint engine.
 * This is not the paid/private report: no authenticated workspace, internal
 * relationships, protected notes or inferred personality diagnoses are exposed.
 * Every interpreted signal is backed by the actual supplied/public text.
 */
import type { AutofillResult } from "./autofill.functions";
import { fromEnrichment } from "./public-report";
import { buildModel, type Claim } from "./model";

type Citation = { excerpt:string; source:string; sourceUrl?:string };
type Insight = { label:string; finding:string; evidenceCount:number; citations:Citation[]; confidence:string };
type Spectrum = Insight & { left:string; right:string; position:number; contraryCount:number };
const cap=(s:string,n=250)=>s.slice(0,n);
const cite=(c:Claim):Citation[]=>c.evidence.slice(0,2).map(e=>({
  excerpt:cap(e.rawExcerpt,340),source:cap(e.sourceName,120),
  ...(e.sourceUrl?.startsWith("https://")?{sourceUrl:cap(e.sourceUrl,500)}:{})
}));
const insight=(label:string,finding:string,c:Claim):Insight=>({
  label,finding,evidenceCount:c.evidence.length,citations:cite(c),
  confidence:c.evidence.length?c.confidence.label:"Not established",
});
const supported=(items:Insight[],limit=8)=>items.filter(x=>x.evidenceCount>0).slice(0,limit);

export type PublicExpandedMindprint = ReturnType<typeof expandPublicMindprint>;

export function expandPublicMindprint(url:string,data:AutofillResult,createdAt:string) {
  const mp=fromEnrichment(url,data,createdAt);
  const m=buildModel(mp);
  // Source-free profiles have no behavioral findings. In particular, a URL
  // alone does not imply that public LinkedIn content has been retrieved.
  const hasEvidence=m.evidenceCount>0;
  const spectrum:Spectrum[]=m.spectrum.filter(x=>x.claim.evidence.length+x.claim.contradicting.length>0)
    .map(x=>({
      ...insight(x.left+" / "+x.right,x.claim.statement,x.claim),
      left:x.left,right:x.right,position:x.position,contraryCount:x.claim.contradicting.length,
    }));
  const rank=(dims:typeof m.thinking)=>supported(dims.map(x=>
    insight(x.label,x.claim.statement,x.claim)),8);
  const thinking=rank(m.thinking);
  const trust=rank(m.trust);
  const proof=rank(m.proof);
  const leadership=rank(m.leadership);
  const priorities=supported(m.priorities.map(x=>insight(x.label,x.statement,x)),5);
  const decisions=supported(m.decisionTraits.map(x=>insight(x.label,x.value,x.claim)),6);
  const decisionFlow=m.decisionFlow.filter(x=>x.claim?.evidence.length).map(x=>({
    step:x.step, evidenceCount:x.claim!.evidence.length,citations:cite(x.claim!)
  }));
  const friction=m.friction.filter(x=>x.claim.evidence.length).slice(0,8).map(x=>({
    label:x.label,why:x.why,example:x.example,alternative:x.alternative,
    evidenceCount:x.claim.evidence.length,citations:cite(x.claim),
  }));
  const contradictions=m.contradictions.filter(x=>x.claim.evidence.length).slice(0,5).map(x=>({
    stated:x.stated,observed:x.observed,interpretation:x.interpretation,
    evidenceCount:x.claim.evidence.length,citations:cite(x.claim),
  }));
  const categories=m.coverage.filter(x=>x.total>0).map(x=>({category:x.category,count:x.total})).slice(0,14);
  const recurringWords=hasEvidence?m.language.recurringWords.slice(0,12):[];
  const summary=hasEvidence ? [
    ...(spectrum.slice(0,2).map(x=>x.finding)),
    ...(thinking.slice(0,2).map(x=>"Thinking signal: "+x.label+". "+x.evidenceCount+" supporting excerpt(s).")),
    ...(priorities.slice(0,1).map(x=>"Priority mentioned: "+x.label+".")),
  ] : [];
  // Professional background is separate from inferred behavioral patterns.
  // Display it only when a concrete document URL supports the claimed role
  // or school. Missing sources remain missing instead of being invented.
  const background = {
    career: (mp.dossier?.career ?? []).filter(x => x.sourceUrl?.startsWith("https://")).slice(0, 12)
      .map(x => ({ title: x.title, organization: x.organization, years: x.years, sourceUrl: x.sourceUrl })),
    education: (mp.dossier?.education ?? []).filter(x => x.sourceUrl?.startsWith("https://")).slice(0, 10)
      .map(x => ({ school: x.school, detail: x.detail, years: x.years, sourceUrl: x.sourceUrl })),
    businesses: (mp.dossier?.businesses ?? []).filter(x => x.sourceUrl?.startsWith("https://")).slice(0, 8)
      .map(x => ({ name: x.name, relationship: x.relationship, sourceUrl: x.sourceUrl })),
  };
  const questions=[
    ...friction.slice(0,3).map(x=>"Would "+x.alternative.toLowerCase()+" work better than "+x.example.toLowerCase()+"?"),
    ...decisions.slice(0,2).map(x=>"When does "+x.label.toLowerCase()+" matter most in your work?"),
    ...priorities.slice(0,2).map(x=>"Can you share an example of "+x.label.toLowerCase()+" shaping a recent decision?"),
  ].slice(0,6);
  const observedSamples=hasEvidence ? Array.from(new Map(
    [...m.thinking,...m.trust,...m.proof,...m.leadership].flatMap(x=>x.claim.evidence)
      .filter(x=>x.rawExcerpt.trim().length>20)
      .map(e=>[e.sourceId+":"+e.rawExcerpt.trim(),e])
  ).values()).slice(0,15).map(e=>({
    category:e.category,excerpt:cap(e.rawExcerpt,340),source:cap(e.sourceName,120),
    ...(e.sourceUrl?.startsWith("https://")?{sourceUrl:cap(e.sourceUrl,500)}:{})
  })) : [];
  return {
    version:1 as const,
    evidence:{signals:m.evidenceCount,sourceCount:mp.sources.length,sourceTypes:m.sourceTypes,
      categories,confidence:hasEvidence?m.overall.label:"Not established",
      // This percentage is evidence-model confidence, not probability that
      // someone will behave a certain way.
      modelConfidenceScore:hasEvidence?m.overall.score:null},
    summary,background,spectrum,thinking,trust,proof,leadership,priorities,decisions,decisionFlow,
    friction,contradictions,questions,
    language:hasEvidence?{
      averageSentenceWords:m.language.avgSentenceLength,readingComplexity:m.language.readingComplexity,
      firstPersonRate:m.language.firstPersonRate,teamRate:m.language.teamRate,
      numbersRate:m.language.numbersRate,questionRate:m.language.questionRate,
      framing:m.language.framing,recurringWords,
    }:null,
    observedSamples,
    blindSpots:m.blindSpots.slice(0,7),
    improveEvidence:m.increaseConfidence.slice(0,6),
    caveat:"Language-pattern research from sampled professional material, not a diagnosis, verified personality profile or prediction of behavior. Source-backed observations are tentative. No private communications, real-world collaboration or employee performance was observed.",
  };
}
