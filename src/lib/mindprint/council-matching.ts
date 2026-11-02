import { COUNCIL_ROLES, type CouncilRoleId } from "./council-roles";
import type { Mindprint } from "./types";

/** Explicit professional-topic vocabulary, not psychological/personality inference. */
const ROLE_TERMS: Record<CouncilRoleId, readonly string[]> = {
  marketing: ["marketing", "demand generation", "campaign", "seo", "advertising", "growth marketing", "digital marketing", "go to market"],
  sales: ["sales", "revenue", "business development", "account executive", "pipeline", "selling", "commercial"],
  psychology: ["psychology", "behavioral", "organisational behavior", "organizational behavior", "communications", "coaching", "negotiation"],
  ceo: ["ceo", "chief executive", "founder", "business owner", "president", "operator", "operations", "general manager"],
  product: ["product", "software", "ai architect", "engineering", "developer", "ux", "design systems", "automation"],
  finance: ["cfo", "finance", "financial", "accounting", "controller", "cash flow", "profitability", "investment banking"],
  growth: ["growth", "distribution", "partnerships", "business development", "channel", "go to market", "affiliate"],
  research: ["research", "analyst", "forensics", "diagnostics", "process improvement", "operations research", "investigations"],
  brand: ["brand", "creative", "storytelling", "graphic design", "content strategy", "copywriting", "visual identity"],
  customer: ["customer", "client experience", "customer success", "support", "onboarding", "retention", "service design"],
  security: ["security", "privacy", "governance", "compliance", "risk management", "cybersecurity", "infosec"],
  investor: ["investor", "venture", "private equity", "capital", "fundraising", "portfolio", "valuation"],
};

export interface CouncilPersonMatch {
  id: string;
  name: string;
  role: string;
  company: string;
  score: number;
  matchedRoles: CouncilRoleId[];
  reasons: string[];
  evidenceCount: number;
  source?: { name: string; excerpt: string; url?: string };
}

const text = (value: unknown, limit = 150) => typeof value === "string" ? value.slice(0, limit) : "";
const hasTerm = (haystack: string, term: string) => {
  const escaped = term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^a-z0-9])" + escaped.replace(/\\ /g, "\\s+") + "($|[^a-z0-9])", "i").test(haystack);
};
const ideaTerms = (idea: string) => [...new Set(idea.toLowerCase().match(/[a-z]{4,}/g) ?? [])]
  .filter(word => !["what", "that", "with", "from", "about", "would", "should", "could", "into", "people", "your", "them", "have", "this", "think"].includes(word))
  .slice(0, 8);

/**
 * Ranks accessible saved professional profiles by topic overlap.
 * The score is a bounded relevance heuristic, NOT a behavioral prediction,
 * endorsement, agreement, or probability of success.
 */
export function rankSavedCouncilPeople(
  mindprints: readonly Mindprint[],
  roles: readonly CouncilRoleId[],
  idea = "",
  excludeId?: string,
): CouncilPersonMatch[] {
  const query = ideaTerms(idea);
  return mindprints.filter(mp => !mp.demo && mp.id !== excludeId && !!mp.subject?.name)
    .map(mp => {
      const roleText = [text(mp.subject.role), text(mp.subject.headline)].join(" ");
      const employerText = text(mp.subject.company);
      const evidence = (Array.isArray(mp.evidence) ? mp.evidence : [])
        .filter(ev => ev.observationType !== "inferred" && !!ev.rawExcerpt && !!ev.sourceName).slice(0, 60);
      const matchedRoles: CouncilRoleId[] = [];
      const reasons: string[] = [];
      const citations: typeof evidence = [];
      let score = 0;

      for (const id of roles) {
        const terms = ROLE_TERMS[id];
        const inTitle = terms.some(t => hasTerm(roleText, t));
        const inCompany = terms.some(t => hasTerm(employerText, t));
        const excerpts = evidence.filter(ev => terms.some(t => hasTerm(ev.rawExcerpt, t)));
        if (inTitle || inCompany || excerpts.length) {
          matchedRoles.push(id);
          if (inTitle) {
            score += 36;
            reasons.push("Role/headline aligns with " + COUNCIL_ROLES.find(r => r.id === id)?.title);
          } else if (inCompany) {
            score += 8;
            reasons.push("Company description shares " + id + " terminology (unverified expertise)");
          }
          if (excerpts.length) {
            score += Math.min(24, excerpts.length * 6);
            citations.push(...excerpts);
            reasons.push(excerpts.length + " saved source excerpt(s) mention " + id + " topics");
          }
        }
      }
      const queryInTitle = query.filter(t => hasTerm(roleText, t)).length;
      const queryInEvidence = evidence.filter(ev => query.some(t => hasTerm(ev.rawExcerpt, t)));
      score += Math.min(12, queryInTitle * 4) + Math.min(12, queryInEvidence.length * 3);
      if (queryInTitle || queryInEvidence.length) reasons.push("Matches your brainstorm topic");
      if (!citations.length && queryInEvidence.length) citations.push(...queryInEvidence);
      if (!reasons.length) reasons.push("No strong topical match found in available material; manual selection only");
      const first = citations[0];
      return {
        id: mp.id,
        name: text(mp.subject.name),
        role: text(mp.subject.role || mp.subject.headline),
        company: text(mp.subject.company),
        score: Math.min(100, score),
        matchedRoles,
        reasons: [...new Set(reasons)].slice(0, 4),
        evidenceCount: citations.length,
        source: first ? {
          name: text(first.sourceName),
          excerpt: text(first.rawExcerpt, 180),
          url: text(first.sourceUrl, 400) || undefined,
        } : undefined,
      };
    })
    .sort((a, b) => b.score - a.score || b.evidenceCount - a.evidenceCount || a.name.localeCompare(b.name));
}
