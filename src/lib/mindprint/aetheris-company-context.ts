/**
 * Compact Aetheris reference for the owner-only Mindprint Council.
 * Public source: https://aetheris.technology/ (reviewed 2026-11-02).
 * Project context is separately marked; neither is independent proof of revenue or results.
 * Keep factual statements sourced and avoid historical offer-price inconsistencies.
 */
export const AETHERIS_SOURCE = "https://aetheris.technology/" as const;
export const AETHERIS_REFERENCE_DATE = "2026-11-02" as const;

const core = [
  "Aetheris Technology, founded by Joseph Toney, is a business research, diagnostics, and implementation company. Public positioning: find what is costing a business money, prove causes, prioritize fixes, and measure recovery.",
  "Core customer: an established service business with steady inquiries, multi-person customer handoffs, leadership access, and capacity to implement changes. The focus is people, decisions, communication, processes, CRM/systems, lead flow, delivery, and operational/revenue friction—not just marketing or selling more software.",
  "Value proposition: inspect as one connected operating system; identify lost time, trust, opportunity, or revenue; show evidence; fix the highest-value root causes. Golden Report is the evidence-led investigation case file. Separate modeled exposure from measured, attributable recovery.",
  "Commercial model currently promoted on the main site: complimentary first meeting; standalone consulting $100/hour unless scoped into an engagement; investigations and implementation agreed in writing. Recovery-based economics require an agreed baseline, attribution, and terms. Do NOT promise recovery, fee-free implementation, or assume old price pages are current.",
];

const method = [
  "Method: Meet -> Investigate -> Fix -> Recover -> Earn the Partnership. Forensic categories: vocabulary friction, brand contradictions, conversion drop-offs, follow-up failures, system disconnects, operational waste, growth ceilings.",
  "Evidence handling: findings cite verifiable records, and recommendations include accountable owners, baseline measurements and practical implementation order. A hypothesis or modeled leak is not a verified financial result.",
  "Research lens: psychology and decisions matter because communication, handoffs and ownership determine whether processes and systems actually produce value.",
  "Founder-authored operator progression: Demonstrate -> Diagnose -> Arm -> Operate -> Investigate -> Sustain. This describes the forensic operating system; the shorter website journey Meet -> Investigate -> Fix -> Recover -> Earn the Partnership describes the commercial relationship. Do not confuse them.",
];

const portfolio = [
  "Aetheris owns an ecosystem of research and automation software, not just a single SaaS subscription. Publicly listed tools include Website Leak Scanner, Brand Contradictions, Friction Audit, Strategic Questions, Detective Mode, Forensic Scan, AI Readiness Checklist, Golden Report, and Head-to-Head Report.",
  "Related founder-built products discussed inside this Mindprint workspace include Mindprint (evidence-based professional perspectives and team intelligence), AskIntros (professional introductions and collaboration), Obsidian Vibe (natural-language tool creation), and Command Center-style operational intelligence. These are portfolio/project context, NOT a claim that all are offered as paid, integrated, mature SaaS products.",
  "When Joseph says 'my SaaS company', 'the software', 'our product', 'the platform', or 'Aetheris', infer the Aetheris product/business ecosystem by default, then clarify which product only if the distinction changes the answer. For go-to-market, ask who the buyer is, what recurring pain exists, activation, repeat usage, retention, margins, evidence of ROI, and the value of an operator-assisted vs self-serve offer.",
];

const business = [
  "Audience and strategy: CEOs, owners, operators, marketing and revenue leaders who need clear diagnoses rather than generic AI pitches. Founder voice is direct, practical, non-salesy, evidence first, problem before product, and skeptical of extra subscriptions without demonstrated ROI.",
  "Distinguish services (investigation and implementation), proprietary software/tools (diagnostics and workflows), and potential SaaS revenue models (recurring self-serve or enterprise licensing). Do not conflate user goals, internal prototypes, product capabilities, current customers, or verified revenue.",
  "Avoid automatically asserting prices from secondary or dated pages: Aetheris pages may contain legacy/conflicting offers. Treat current commercial details as subject to verification from the main offer or an agreed written scope.",
];

export type AetherisContextArea = "method" | "portfolio" | "business";
export function aetherisContextAreas(question: string): AetherisContextArea[] {
  const s = question.toLowerCase();
  const areas: AetherisContextArea[] = [];
  if (/saas|software|app|platform|product|build|feature|user|subscription|pricing model|mindprint|askintros|obsidian|command center|agent|api/.test(s)) areas.push("portfolio");
  if (/audit|golden report|leak|forensic|diagnos|customer|process|hand.?off|evidence|root cause/.test(s)) areas.push("method");
  if (/market|sell|launch|position|brand|growth|revenue|pric|customer|client|business|company|partner|sales|strategy|roi|profit/.test(s)) areas.push("business");
  return areas.length ? areas.slice(0, 2) : ["portfolio", "business"];
}

/** 700-1700 character brief instead of sending website pages every request. */
export function aetherisCompanyBrief(question: string, council: boolean): string {
  if (!council && !/aetheris|my saas|our saas|my company|our company|our platform|my software|mindprint|askintros|obsidian/i.test(question)) return "";
  const areas = aetherisContextAreas(question);
  const sections: Record<AetherisContextArea, string[]> = { method, portfolio, business };
  return "\n\nAETHERIS COMPANY KNOWLEDGE (curated business context, source reviewed " + AETHERIS_REFERENCE_DATE + "; source: " + AETHERIS_SOURCE + "):\n" +
    [...core, ...areas.flatMap(a => sections[a])].map((line, index) => (index + 1) + ". " + line).join("\n") +
    "\nWhen advising Joseph about SaaS, ground recommendations in this company and its distinct products. Prioritize practical evidence, customers, costs and next steps. Company facts are reference context, not permission to infer private customer results. Explicitly distinguish website-stated facts from internal project knowledge and new brainstorming hypotheses. If a specific price, current deployment, customer count or product integration is unknown, say so. Never treat the reference as a live website scan.";
}
