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
  const research = clear
    ? `A documented finding worth addressing is ${situation.findings[0]?.title || "operational friction"}.`
    : `My working hypothesis is that ${situation.opening.replace(/^(A useful research hypothesis is |The first step is to establish )/i, "")}`;
  const common = `I study where people, decisions and operating systems create unnecessary friction. ${research} I use Aetheris diagnostics to map the chain, separate assumptions from evidence, and determine what is actually worth fixing.`;
  const brief = `${firstName}, ${common}\n\nIf this is relevant to your current priorities, I'd propose a focused review of one workflow before discussing any implementation.\n\n${sender} | Aetheris Technology`;
  const direct = `${firstName}, ${situation.opening}\n\nAt Aetheris, I trace where the process breaks, what it costs if verified, and what needs to change. A short diagnostic of one workflow is the logical starting point.\n\n${sender}`;
  const outreach = `I've been studying the relationship between business structure and operational handoffs in organizations like ${company || "yours"}. ${situation.opening} My research is evidence-led, and I don't treat an assumption as a confirmed loss. I can share the workflow map and the proof needed to validate it.\n\n${sender} | Aetheris Technology`;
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
    offer: "Offer a limited Aetheris diagnostic of one process, with source-backed findings, a friction map, a proposed owner and measurable validation criteria. Do not promise a fixed recovery amount.",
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
