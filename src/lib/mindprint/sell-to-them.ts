import type { AppState, CompanyGoldenReport, CompanyWorkspace, EvidenceRecord, Mindprint } from "./types";
import type { Model } from "./model";
import { buildOrganizationalIntelligence } from "./organizational-intelligence";

export interface SalesStrategy {
  person: string;
  company: string;
  seller: string;
  fit: string;
  openingProblem: string;
  supportingEvidence: { excerpt: string; source: string; url?: string }[];
  commercialFindings: { title: string; summary: string; verified: boolean; source: string }[];
  personMemories: string[];
  communication: string;
  whyThisPerson: string;
  josephAdvantage: string[];
  discovery: string[];
  objections: { concern: string; response: string }[];
  offer: string;
  validation: string[];
  messages: { label: string; text: string }[];
  caveat: string;
}

const clean = (s?: string, n = 500) => (s || "").replace(/\s+/g, " ").trim().slice(0, n);
const unique = <T,>(items: T[], key: (item: T) => string) =>
  items.filter((item, index) => items.findIndex(x => key(x) === key(item)) === index);

function linkedReports(mp: Mindprint, workspace?: CompanyWorkspace): CompanyGoldenReport[] {
  if (!workspace) return [];
  return (workspace.goldenReports ?? []).filter(r =>
    !r.deletedAt && (r.matchedMindprintIds?.includes(mp.id) || mp.goldenReportIds?.includes(r.id))
  );
}

function chooseBusinessProblem(mp: Mindprint, workspace?: CompanyWorkspace) {
  const reports = linkedReports(mp, workspace);
  const findings = reports.flatMap(r => r.findings.map(f => ({
    title: clean(f.title, 160), summary: clean(f.summary, 260),
    verified: Boolean(f.verified), source: clean(r.fileName, 120),
    evidenceCount: f.evidence.length,
  })));
  const verified = findings.find(f => f.verified && f.evidenceCount > 0);
  const tentative = verified || findings.find(f => f.title && f.summary);
  if (tentative) return {
    opening: tentative.verified
      ? `The attached Golden Report documents a finding concerning ${tentative.title.toLowerCase()}.`
      : `An attached Golden Report raises a hypothesis about ${tentative.title.toLowerCase()}.`,
    findings: findings.slice(0, 6),
    source: tentative.source,
    verified: tentative.verified,
  };
  const cases = (workspace?.actions ?? []).filter(a => a.note?.trim() || a.metric?.trim());
  if (cases.length) return {
    opening: `A company workspace records an operational initiative: ${clean(cases[0].title, 120)}. Its current impact has not been established.`,
    findings: [], source: "Owner-entered company workspace", verified: false,
  };
  const text = [mp.subject.headline, ...mp.evidence.filter(e => e.observationType !== "inferred").slice(0, 30).map(e => e.rawExcerpt)].join(" ").toLowerCase();
  if (/manufactur|machin|fabricat|industrial|supply chain|procurement/.test(text))
    return { opening: "A useful research hypothesis is friction between quoting, procurement, production handoffs and billing. No company-specific loss is confirmed.", findings: [], source: "Industry research hypothesis", verified: false };
  if (/agency|marketing|sales|growth|brand|advertis/.test(text))
    return { opening: "A useful research hypothesis is value lost between lead generation, qualification, handoff and follow-up. No company-specific loss is confirmed.", findings: [], source: "Industry research hypothesis", verified: false };
  if (/software|saas|technology|cloud|developer|engineer/.test(text))
    return { opening: "A useful research hypothesis is friction between product delivery, support, technical dependencies and customer outcomes. No company-specific loss is confirmed.", findings: [], source: "Industry research hypothesis", verified: false };
  return { opening: "The first step is to establish where handoffs, decisions or disconnected information create measurable operating friction. There is not yet a verified company-specific finding.", findings: [], source: "Unverified diagnostic hypothesis", verified: false };
}
const position = (m: Model, key: string) => m.spectrum.find(s => s.key === key);
function communicationAdvice(model: Model) {
  const len = position(model, "length");
  const mode = position(model, "mode");
  const detail = len && len.claim.evidence.length >= 2 ? (len.position < 40 ? "Use a short opening and move details into supporting material." : len.position > 60 ? "Provide context and a written breakdown before asking for a decision." : "") : "";
  const proof = mode && mode.claim.evidence.length >= 2 ? (mode.position > 60 ? "Use documented numbers where real figures exist; do not fabricate an ROI." : mode.position < 40 ? "Lead with one grounded operating example, then document what changed." : "") : "";
  return [detail, proof].filter(Boolean).join(" ") ||
    "Use a concise, respectful, specific message. Available samples do not establish a stable preferred communication style.";
}
export function buildSellToThem(mp: Mindprint, model: Model, state: Pick<AppState, "settings" | "memories" | "companyWorkspaces">): SalesStrategy {
  const person = clean(mp.subject.name, 120) || "this person";
  const company = clean(mp.subject.company, 140);
  const workspace = state.companyWorkspaces.find(w =>
    !w.deletedAt && ((company && w.name.toLowerCase() === company.toLowerCase()) ||
    w.members.some(m => m.mindprintId === mp.id && m.consentStatus === "authorized")));
  const situation = chooseBusinessProblem(mp, workspace);
  const evidence = unique(mp.evidence.filter(e => e.observationType !== "inferred" &&
    e.rawExcerpt.trim().length > 12 && mp.sources.some(s => s.id === e.sourceId && s.observationType !== "inferred")),
    e => e.sourceId + "|" + e.rawExcerpt).slice(0, 5).map((e: EvidenceRecord) => ({
      excerpt: clean(e.rawExcerpt, 280), source: clean(e.sourceName, 100), url: e.sourceUrl,
    }));
  const memories = (state.memories ?? []).filter(m => m.mindprintId === mp.id)
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5).map(m => clean(m.learned, 220)).filter(Boolean);
  const ownerText = clean([state.settings.aboutMe, mp.aboutMe].filter(Boolean).join(" "), 700);
  const sender = state.settings.userName?.toLowerCase().includes("joseph") || state.settings.userName?.toLowerCase().includes("joe") || !state.settings.userName?.trim()
    ? "Joseph Toney" : clean(state.settings.userName, 70);
  const organizational = buildOrganizationalIntelligence(mp, workspace);
  const clear = situation.verified;
  const firstName = person.split(/\s+/)[0];
  // Joseph's direct voice: problem first, no manufactured familiarity or generic compliments.
  const angle = situation.verified
    ? `The report flags ${situation.findings[0]?.title || "an operating issue"}. That's worth testing against the actual workflow.`
    : `I have a working assumption about ${company || "your operation"}. ${situation.opening} I'm not treating that as a proven problem.`;
  const supportedRivals = mp.competitiveLandscape?.company.toLowerCase() === company.toLowerCase()
    ? mp.competitiveLandscape.competitors : [];
  const rivalLine = supportedRivals.length
    ? `The initial research names ${supportedRivals.map(r => r.name).join(", ")} in public company comparisons. Those references are worth checking, not proof of a business leak.`
    : "Your competitor list still needs credible source validation. I will not pretend otherwise.";
  const qualification = "I am evaluating a small group of companies with a decision-maker who can act on verified findings. If the intelligence holds up and there is an opportunity worth addressing, then we discuss a partnership.";
  const brief = `${firstName}, most companies think they know their competition. Very few have mapped where they actually lose their advantage.

${angle}

${rivalLine}

I'll show you the evidence. You check it. If it's not useful, we stop.

${qualification}

We're qualifying partners, not chasing demo appointments.

${sender}`;
  const direct = `${firstName}, I am not asking you to buy another intelligence tool.

Most companies can name their rivals. Fewer can show a sourced comparison and decide what to change.

${angle}

I show the work. You verify it. If you're a decision-maker prepared to act on a real finding, I'll consider whether a limited partnership makes sense.

${sender}`;
  const outreach = `Most businesses think they know their competition. Few have actually mapped the evidence.

${rivalLine}

At Aetheris, I am evaluating serious operators for a proof-first intelligence partnership. We verify the person, the company and publicly supported competitor matches before claiming an advantage.

No pitch. First, prove the intelligence is worth your attention. Then, if you can move on it, we discuss fit.

${sender}`;
  return {
    person, company, seller: sender,
    fit: `This is a research-based opportunity to investigate an operational problem, not evidence that ${person} intends to buy.`,
    openingProblem: situation.opening,
    supportingEvidence: evidence,
    commercialFindings: situation.findings,
    personMemories: memories,
    communication: communicationAdvice(model),
    whyThisPerson: evidence.length ? `${evidence.length} attributable excerpt(s) are available to tailor the discussion. Confirm whether these topics are current priorities before outreach.` : "There are no attributable excerpts for person-specific outreach. Research this person before claiming relevance.",
    josephAdvantage: [
      "Lead as Joseph, an operator and business investigator, not as a vendor selling generic AI or marketing.",
      "Connect Mindprint's communication and decision evidence with Aetheris Golden Report business diagnostics.",
      "Use the Aetheris process: demonstrate, diagnose, arm, operate, investigate and sustain. Only promise work actually available.",
      "Use Joseph's stated experience in operating businesses and building workflows when relevant, without turning self-reported outcomes into verified case studies.",
      ...(ownerText ? [`Owner-supplied context to consider (not independently verified): ${ownerText}`] : []),
    ],
    discovery: [
      "Which workflow currently costs the organization the most time, rework or missed opportunity?",
      "Where does information change hands, and who is accountable for the next action?",
      "Which operational metric and baseline would establish whether the issue is real?",
      "Who owns this decision and what would make a limited diagnostic useful?",
    ],
    objections: [
      { concern: "We already have software for this.", response: "The investigation is about decisions and handoffs across tools, not selling another dashboard." },
      { concern: "Show me ROI.", response: "We should measure a verified baseline first. Any financial scenario before that is an assumption, not recovered cash." },
      { concern: "This is not a priority.", response: "Then a sale is premature. Establish whether a single workflow creates enough measurable cost to warrant attention." },
    ],
    offer: "Offer a limited proof-first intelligence review. Confirm the decision-maker, show the source-backed competitor shortlist and one measurable operating hypothesis, then qualify implementation readiness before proposing a partnership. Do not promise a fixed recovery amount.",
    validation: [
      "Confirm the person's current title, company and decision authority.",
      "Check the company's actual process records or ask for an authorized operational sample.",
      "Validate any Golden Report finding, its age and its supporting source before describing it as confirmed.",
      "Do not infer motive, private personality, purchasing intent or access to budget from a LinkedIn profile.",
      ...(organizational.findings.filter(f => f.status === "insufficient_evidence").map(f => `Missing evidence: ${f.label}`)),
    ],
    messages: [{ label: "Recommended first message", text: brief }, { label: "Direct executive note", text: direct }, { label: "Research-first note", text: outreach }],
    caveat: `Source: ${situation.source}. ${clear ? "A linked report marks the finding verified; independently inspect its underlying evidence before using externally." : "Unverified hypothesis only."} Personal memory is owner-entered context, not evidence about the subject. This feature does not send messages.`,
  };
}
