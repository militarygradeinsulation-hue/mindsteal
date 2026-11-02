import { COUNCIL_ROLES, type CouncilRoleId } from "./council-roles";
import type { Mindprint } from "./types";

/** Explicit professional-topic vocabulary, not psychological/personality inference. */
const ROLE_TERMS: Record<CouncilRoleId, readonly string[]> = {
  marketing: ["marketing", "marketer", "marketers", "cmo", "demand generation", "campaign", "campaigns", "seo", "advertising", "growth marketing", "digital marketing", "go to market"],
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
const normalize = (value: string) => " " + value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " ";
const hasTerm = (haystack: string, term: string) => normalize(haystack).includes(normalize(term));
const ideaTerms = (idea: string) => [...new Set(idea.toLowerCase().match(/[a-z]{4,}/g) ?? [])]
  .filter(word => !["what", "that", "with", "from", "about", "would", "should", "could", "into", "people", "your", "them", "have", "this", "think"].includes(word))
  .slice(0, 8);

/** Topic relevance only: not a personality, compatibility or success prediction. */
export function rankSavedCouncilPeople(
  mindprints: readonly Mindprint[],
  roles: readonly CouncilRoleId[],
  idea = "",
  excludeId?: string,
): CouncilPersonMatch[] {
  const query = ideaTerms(idea);
  const roleIds = [...new Set(roles)].filter(id => Object.prototype.hasOwnProperty.call(ROLE_TERMS, id));
  const seenProfiles = new Set<string>();
  return mindprints.filter(mp => {
    if (!mp || typeof mp.id !== "string" || mp.demo || mp.id === excludeId ||
        !text(mp.subject?.name).trim() || seenProfiles.has(mp.id)) return false;
    seenProfiles.add(mp.id);
    return true;
  }).map(mp => {
    const roleText = [text(mp.subject.role), text(mp.subject.headline)].join(" ");
    const employerText = text(mp.subject.company);
    const seenEvidence = new Set<string>();
    const evidence = (Array.isArray(mp.evidence) ? mp.evidence : []).filter(ev => {
      if (!ev || ev.observationType === "inferred" || typeof ev.rawExcerpt !== "string" ||
          !ev.rawExcerpt.trim() || typeof ev.sourceName !== "string" || !ev.sourceName.trim()) return false;
      const key = text(ev.sourceId || ev.sourceUrl || ev.sourceName, 500) + ":" + ev.rawExcerpt.trim();
      if (seenEvidence.has(key)) return false;
      seenEvidence.add(key);
      return true;
    }).slice(0, 60);
    const matchedRoles: CouncilRoleId[] = [];
    const reasons: string[] = [];
    const citations = new Set<(typeof evidence)[number]>();
    let score = 0;
    for (const id of roleIds) {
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
          excerpts.forEach(ev => citations.add(ev));
          reasons.push(excerpts.length + " saved source excerpt(s) mention " + id + " topics");
        }
      }
    }
    const queryInTitle = query.filter(t => hasTerm(roleText, t)).length;
    const queryInEvidence = evidence.filter(ev => query.some(t => hasTerm(ev.rawExcerpt, t)));
    score += Math.min(12, queryInTitle * 4) + Math.min(12, queryInEvidence.length * 3);
    if (queryInTitle || queryInEvidence.length) reasons.push("Matches your brainstorm topic");
    queryInEvidence.forEach(ev => citations.add(ev));
    if (!reasons.length) reasons.push("No strong topical match found in available material; manual selection only");
    const first = [...citations][0];
    return {
      id: mp.id,
      name: text(mp.subject.name),
      role: text(mp.subject.role || mp.subject.headline),
      company: text(mp.subject.company),
      score: Math.min(100, score),
      matchedRoles,
      reasons: [...new Set(reasons)].slice(0, 4),
      evidenceCount: citations.size,
      source: first ? {
        name: text(first.sourceName), excerpt: text(first.rawExcerpt, 180),
        url: text(first.sourceUrl, 400) || undefined,
      } : undefined,
    };
  }).sort((a, b) => b.score - a.score || b.evidenceCount - a.evidenceCount || a.name.localeCompare(b.name));
}
