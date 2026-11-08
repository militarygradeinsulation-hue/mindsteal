import { publicResearchUrl } from "./research-attribution";
import { z } from "zod";

const line = z.string().trim().min(1).max(500);
const citation = z.object({ url: z.string().url().max(1500).refine(u => !!publicResearchUrl(u) && u.startsWith("https://")), title: line, quote: z.string().trim().min(20).max(1200) });
export type CompetitionCitation = z.infer<typeof citation>;
const fact = z.object({ text: line, evidence: z.array(citation).min(1).max(3) });
const firm = z.object({
  name: z.string().trim().min(2).max(160), reason: line,
  relationship: z.enum(["direct", "similar"]),
  offering: fact, customers: fact, market: fact,
  competitionEvidence: z.array(citation).max(3),
});
export const landscapeSchema = z.object({
  version: z.literal(1), company: z.string().max(160), subjectKey: z.string().max(500),
  researchedAt: z.string().datetime(), status: z.enum(["complete", "insufficient_data", "ambiguous_company", "no_company", "unavailable"]),
  message: z.string().max(800), companyEvidence: z.array(citation).max(3),
  industry: z.string().max(160), competitors: z.array(firm).max(3), similarFirms: z.array(firm).max(3),
});
export type CompetitiveLandscape = z.infer<typeof landscapeSchema>;
export type CompetitionSubject = { name: string; company: string; role?: string };
export const companyKey = (s: string) => (typeof s === "string" ? s : "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const competitionSubjectKey = (s: CompetitionSubject) => [s.name, s.company, s.role || ""].map(companyKey).join("|");
export function hasCompany(value: string) {
  return !!companyKey(value) && !/^(unknown|unknown company|company not provided|not provided|n a|none|self employed|freelance|consultant|ceo|founder)$/.test(companyKey(value));
}
export function emptyLandscape(subject: CompetitionSubject, status: CompetitiveLandscape["status"], message: string): CompetitiveLandscape {
  return { version: 1, company: subject.company, subjectKey: competitionSubjectKey(subject), researchedAt: new Date().toISOString(),
    status, message, companyEvidence: [], industry: "", competitors: [], similarFirms: [] };
}
export function savedLandscape(value: unknown, subject: CompetitionSubject): CompetitiveLandscape | undefined {
  const parsed = landscapeSchema.safeParse(value);
  return parsed.success && parsed.data.subjectKey === competitionSubjectKey(subject) ? parsed.data : undefined;
}
export type CompetitionDocument = { url: string; title: string; text: string };
const rawCitation = z.object({ source: z.number().int().nonnegative(), quote: z.string().min(20).max(1200) });
const rawFact = z.object({ text: line, evidence: z.array(rawCitation).min(1).max(3) });
export const rawCompetitionSchema = z.object({
  companyConfirmed: z.boolean(), companyEvidence: z.array(rawCitation).max(3), industry: z.string().max(160),
  firms: z.array(z.object({ name: z.string().min(2).max(160), reason: line, relationship: z.enum(["direct", "similar"]),
    offering: rawFact, customers: rawFact, market: rawFact, competitionEvidence: z.array(rawCitation).max(3) })).max(8),
});
const passage = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const mentions = (text: string, name: string) => (" " + companyKey(text) + " ").includes(" " + companyKey(name) + " ");
/** Accept whole quotes only from the cited retrieved page. Search snippets cannot reach this boundary. */
export function validateCompetition(raw: unknown, docs: CompetitionDocument[], subject: CompetitionSubject): CompetitiveLandscape {
  const parsed = rawCompetitionSchema.safeParse(raw);
  if (!parsed.success) return emptyLandscape(subject, "insufficient_data", "The research response did not contain verifiable competitive evidence.");
  const x = parsed.data;
  const cites = (items: z.infer<typeof rawCitation>[]): CompetitionCitation[] => items.flatMap(c => {
    const doc = docs[c.source];
    return doc && passage(doc.text).includes(passage(c.quote))
      ? [{ url: doc.url, title: doc.title || new URL(doc.url).hostname, quote: c.quote }] : [];
  });
  const companyEvidence = cites(x.companyEvidence).filter(c => mentions(c.quote, subject.company));
  const identityText = companyEvidence.map(c => c.quote).join(" ");
  if (!x.companyConfirmed || !companyEvidence.length || !mentions(identityText, subject.name)) return emptyLandscape(subject, "ambiguous_company", "The detected company could not be resolved confidently from public pages. Confirm the employer and run research again.");
  const out = emptyLandscape(subject, "insufficient_data", "");
  out.companyEvidence = companyEvidence;
  out.industry = x.industry;
  const firmKey = (name: string) => companyKey(name).replace(/ (inc|llc|ltd|corp|corporation)$/g, "");
  const seen = new Set([firmKey(subject.company)]);
  for (const f of x.firms) {
    const key = firmKey(f.name);
    if (seen.has(key) || mentions(subject.company, f.name) || mentions(f.name, subject.company)) continue;
    const facts = { offering: { text: f.offering.text, evidence: cites(f.offering.evidence) },
      customers: { text: f.customers.text, evidence: cites(f.customers.evidence) },
      market: { text: f.market.text, evidence: cites(f.market.evidence) } };
    if (Object.values(facts).some(fact => {
      const text = fact.evidence.map(c => c.quote).join(" ");
      return !fact.evidence.length || !mentions(text, subject.company) || !mentions(text, f.name);
    })) continue;
    // Explicit rivalry must name both firms in one bounded quote. A generic "alternatives" directory is not proof.
    const competitionEvidence = cites(f.competitionEvidence).filter(c =>
      mentions(c.quote, subject.company) && mentions(c.quote, f.name) &&
      /\b(compet(?:e[sd]?|ing|itor[s]?|ition)|rival[s]?)\b/i.test(c.quote) &&
      !/\b(not competitors|does not compete|do not compete|no longer compet|former rival)\b/i.test(c.quote));
    const direct = f.relationship === "direct" && competitionEvidence.length > 0;
    const row = { name: f.name, reason: f.reason, ...facts, relationship: direct ? "direct" as const : "similar" as const, competitionEvidence: direct ? competitionEvidence : [] };
    seen.add(key);
    if (direct) { if (out.competitors.length < 3) out.competitors.push(row); }
    else if (out.similarFirms.length < 3) out.similarFirms.push(row);
  }
  out.status = out.competitors.length === 3 ? "complete" : "insufficient_data";
  out.message = out.competitors.length === 3
    ? "Three direct competitors supported by the retrieved public evidence. Ordered by evidence strength and market relevance, not market share."
    : `Only ${out.competitors.length} direct competitor(s) met the evidence requirements. We have not filled the remaining slots with similar firms.`;
  return out;
}
/** Deterministic draft: no response-rate, prior-demo, client or partnership claims. */
export function partnershipDM(subject: CompetitionSubject, result?: CompetitiveLandscape): string {
  const valid = savedLandscape(result, subject);
  const firms = valid?.competitors.map(c => c.name) || [];
  const greeting = subject.name.trim() ? `Hi ${subject.name.trim().split(/\s+/)[0]},\n\n` : "";
  const company = hasCompany(subject.company) ? ` at ${subject.company.trim()}` : "";
  const context = firms.length
    ? `I've been looking at ${subject.company}'s market, including ${firms.join(", ")}. `
    : "";
  return greeting + `I'm bringing a business intelligence system to market. In the meantime, I'm looking to partner with a few companies that want to use it.\n\n${context}I'm working through a list of companies that could benefit${company ? `, and I'd like to show you what it can uncover for your team${company}` : ""}. My approach is to select three competing companies in the same industry and show each team the intelligence tools.\n\nIf that's not you, that's fine. Would you be open to a short walkthrough to see whether it's useful for your company?`;
}
