import { COUNCIL_ROLES, type CouncilRoleId } from "./council-roles";

/** Deterministic routing: no extra AI request for choosing experts. */
const cues: Record<CouncilRoleId, string[]> = {
  marketing: ["marketing", "market", "campaign", "ads", "advertising", "seo", "lead", "audience", "awareness", "positioning"],
  sales: ["sales", "sell", "selling", "close", "closing", "deal", "pipeline", "proposal", "price", "pricing", "conversion", "outreach"],
  psychology: ["psychology", "behavior", "motivation", "trust", "persuasion", "communication", "thinking", "decision", "personality", "relationship"],
  ceo: ["ceo", "founder", "company", "business", "operations", "strategy", "organization", "leadership", "scale", "priority", "team"],
  product: ["software", "saas", "app", "build", "platform", "feature", "developer", "api", "integration", "code", "ux", "product", "automate"],
  finance: ["finance", "financial", "cost", "budget", "margin", "roi", "revenue", "profit", "cash", "valuation", "unit economics"],
  growth: ["growth", "distribution", "partnership", "launch", "channel", "viral", "referral", "acquisition", "expand", "scale"],
  research: ["research", "evidence", "audit", "investigate", "diagnose", "forensic", "root cause", "leak", "friction", "analyze", "data"],
  brand: ["brand", "logo", "design", "story", "message", "copy", "visual", "identity", "creative", "tagline"],
  customer: ["customer", "onboarding", "retention", "support", "experience", "client", "feedback", "churn", "user journey"],
  security: ["security", "privacy", "risk", "compliance", "governance", "permission", "authentication", "rls", "safety"],
  investor: ["investor", "investment", "fundraising", "funding", "pitch", "venture", "capital", "valuation", "equity"],
};
const matches = (text: string, term: string): boolean => {
  const safe = term.split(" ").join("\\s+");
  return new RegExp("(^|[^a-z0-9])" + safe + "(?=$|[^a-z0-9])", "i").test(text);
};
export interface CouncilSpeaker {
  id: CouncilRoleId;
  title: string;
  specialty: string;
  relevance: number;
}
export function selectAutoCouncilSpeakers(question: string, max = 3): CouncilSpeaker[] {
  if (max <= 0) return [];
  const q = question.toLowerCase().slice(0, 2500);
  const ranking = COUNCIL_ROLES.map((role, order) => ({
    role, order,
    points: cues[role.id].reduce((n, term) => n + (matches(q, term) ? (term.includes(" ") ? 3 : 2) : 0), 0),
  })).sort((a, b) => b.points - a.points || a.order - b.order);
  const selected = ranking.filter(item => item.points > 0).slice(0, Math.min(5, Math.max(1, max)));
  if (!selected.length) {
    const baseline: CouncilRoleId[] = ["ceo", "research"];
    return baseline.slice(0, max).map(id => {
      const role = COUNCIL_ROLES.find(r => r.id === id)!;
      return { id, title: role.title, specialty: role.focus, relevance: 0 };
    });
  }
  return selected.map(item => ({ id: item.role.id, title: item.role.title, specialty: item.role.focus, relevance: item.points }));
}

/** Markdown headings are visible and persist as part of the saved chat transcript. */
export function autoCouncilPrompt(speakers: readonly CouncilSpeaker[]): string {
  return [
    "AUTO COUNCIL: Choose this specialist roster only for the current message, not previous turns.",
    "These are AI simulations of professional disciplines, not actual people or their private beliefs.",
    "Current speakers, in order: " + speakers.map(s => s.title + " (" + s.specialty + ")").join("; ") + ".",
    "Write a useful exchange in which each specialist contributes from their specialty and, when useful, builds on or challenges another speaker.",
    "Give each speaker a Markdown heading formatted exactly as: ### SPECIALIST TITLE · AI specialist. Use only the exact titles above, never invent professional identities, qualifications, or endorsements.",
    "Keep contributions concise and concrete. End with: ### Council synthesis · AI summary, giving an integrated recommendation and the next action.",
    "If the user changes subjects, the roster changes with the next question. Previous speakers are not automatically present.",
    "Never attribute made-up facts or ideas to saved real people; respect evidence constraints and cite sources for actual personal claims.",
  ].join("\n");
}
