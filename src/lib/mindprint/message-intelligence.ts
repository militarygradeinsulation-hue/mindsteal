import type { Mindprint } from "./types";
import type { SalesStrategy } from "./sell-to-them";

export type MessageAsset = { id: string; label: string; body: string; channel: string };
export type MessageIntelligence = {
  problem: string; systemicCause: string; failedSolutions: string; authority: string;
  positioning: string; evidenceStatus: string; validation: string[];
  channelAudit: { channel: string; audienceIntent: string; aiDiscovery: string; nextAction: string }[];
  assets: MessageAsset[];
};
const trim = (v: string, n=280) => v.replace(/\s+/g," ").trim().slice(0,n);
const industry = (mp:Mindprint) => {
  const text = [mp.subject.headline,mp.subject.company,...mp.evidence.slice(0,15).map(e=>e.rawExcerpt)].join(" ").toLowerCase();
  if (/manufactur|machin|fabricat|procure|supply.chain/.test(text)) return { audience:"manufacturing and supply chain leaders",process:"quoting, purchasing, production and billing" };
  if (/market|advertis|agency|sales|growth/.test(text)) return { audience:"sales and marketing leaders",process:"lead capture, qualification, follow-up and delivery" };
  if (/software|saas|engineer|technology/.test(text)) return { audience:"technology and product leaders",process:"product delivery, support and customer outcomes" };
  return { audience:"business operators and executives",process:"people, decisions and operational handoffs" };
};
/** Deterministic, evidence-labelled content architecture; no fabricated outcomes or psychological claims. */
export function buildMessageIntelligence(mp:Mindprint, strategy:SalesStrategy):MessageIntelligence {
  const segment=industry(mp);
  const finding=strategy.commercialFindings.find(f=>f.verified);
  const problem=finding
    ? `A linked Golden Report flags ${trim(finding.title,110)}. Its underlying evidence still needs review before external publication.`
    : `A working research hypothesis is friction across ${segment.process}. This is not a verified problem at ${mp.subject.company || "this company"}.`;
  const systemicCause="The visible symptom may be a marketing, software or staffing issue. The underlying failure can sit between decisions, ownership and handoffs. Investigate the chain before assigning blame.";
  const failedSolutions="More content, another tool or more activity can leave the underlying handoff unchanged. These are possible failure modes, not claims about what this organization has already tried.";
  const authority="Aetheris starts with the evidence: map the process, isolate the break, establish a baseline and verify whether a proposed fix changes the outcome.";
  const rivals = mp.competitiveLandscape?.company.toLowerCase() === mp.subject.company.toLowerCase()
    ? mp.competitiveLandscape.competitors : [];
  const rivalProof = rivals.length
    ? `Public comparison sources name ${rivals.map(r => r.name).join(", ")} as market competitors. This is a research shortlist, not proof of lost revenue or market share.`
    : "The three-company competitor shortlist has not been established from sufficient sources.";
  const qualification = "We are evaluating a small number of partners with decision authority and the ability to act on verified findings. We do not sell another demo. We prove the intelligence first.";
  const positioning=`Proof-first competitive intelligence and business friction diagnostics for ${segment.audience}. Qualify the operator, not just the opportunity.`;
  const core=`Most businesses think they know their competition. Few have actually mapped it.\n\n${rivalProof}\n\n${problem}\n\n${authority}\n\n${qualification}\n\nYou verify the work. If the evidence doesn't impress you, we stop. No pitch. Just proof.`;
  const direct=`Most companies can name their competition. Very few can show where an advantage is actually supported by evidence.\n\n${rivalProof}\n\n${problem}\n\nI will show you what the research supports. You verify it. If you're a decision-maker ready to act, we can discuss a limited partnership. Otherwise we stop right there.\n\nJoseph Toney | Aetheris`;
  const article=`# More content won't fix a broken decision chain\n\n${core}\n\n## What to verify\nMap the handoff. Identify who owns the next action. Establish the baseline. Look for repeated delays, rework or missed follow-through. Do not assign a dollar loss until the records support it.\n\n## What changes\nA specific operating problem, a named owner and a measurable next step beat another round of generic activity.\n\n${positioning}`;
  const script=`Opening: Most companies don't need another campaign. They need to understand why the last one didn't produce the outcome they expected.\n\nThe problem: ${problem}\n\nThe mistaken fix: ${failedSolutions}\n\nThe deeper issue: ${systemicCause}\n\nMy approach: ${authority}\n\nClose: We qualify partners, not demo requests. If the research withstands scrutiny and you can act, we discuss fit.`;
  return {
    problem,systemicCause,failedSolutions,authority,positioning,
    evidenceStatus:finding?"Linked report marks a finding verified; source review required before publishing.":"Research hypothesis only. No company-specific loss, intent or urgency has been established.",
    validation:[
      "Confirm the buyer's exact language from authorized conversations or attributable public statements.",
      "Verify which solutions were actually attempted before describing them as failed.",
      "Validate the claimed root cause with process records, not industry stereotypes.",
      "Use financial exposure only with documented baseline, assumptions and timeframe.",
      "Test positioning with qualified buyers; one enthusiastic reaction is not proof of product-market fit.",
      "Measure channel audience intent and referrals before removing distribution channels.",
      "Do not promise AI citations, platform indexing, or guaranteed first-hour algorithm amplification.",
    ],
    channelAudit:[
      {channel:"LinkedIn",audienceIntent:"Verify target decision-maker engagement",aiDiscovery:"Not guaranteed",nextAction:"Track qualified replies, conversations and referral traffic"},
      {channel:"YouTube",audienceIntent:"Test operational tutorial and interview searches",aiDiscovery:"Publish accurate captions and transcripts; indexing varies",nextAction:"Measure search-driven visits and substantive responses"},
      {channel:"Website / knowledge hub",audienceIntent:"Map high-intent operational questions",aiDiscovery:"Publish crawlable, sourced standalone answers",nextAction:"Track qualified organic visits and conversions"},
      {channel:"Relevant communities",audienceIntent:"Confirm actual buyer participation",aiDiscovery:"Community content may surface in search; not guaranteed",nextAction:"Contribute useful evidence without promotional spam"},
    ],
    assets:[
      {id:"linkedin",label:"LinkedIn post",channel:"Social",body:core},
      {id:"executive",label:"Executive note",channel:"Direct outreach",body:direct},
      {id:"article",label:"Standalone article",channel:"Website",body:article},
      {id:"podcast",label:"Podcast or video script",channel:"Video / audio",body:script},
    ],
  };
}
