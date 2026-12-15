/**
 * Pure parser for the role/employer part of a LinkedIn search-result title,
 * e.g. "CEO at Acme", "Founder of North Pinellas Neighbors",
 * "CEO ~ Aetheris is a research & forensics ...". Never guesses: a tail that
 * names no recognisable role/employer pair yields only a role.
 */
const ROLE = "(?:co-?)?founder|owner|publisher|president|vice president|vp|ceo|cto|coo|cfo|cmo|cro|chief [a-z]+ officer|director|partner|principal|managing director|head of [a-z ]+|manager|consultant|advisor|engineer";
const stopAt = (value: string) => value
  .split(/\s+(?:is|are|helps?|helping|where|who|which|that)\s+|\s[-–|~•·]\s|[,;:(]|\.{2,}|…/i)[0]!
  .replace(/[.\s]+$/, "").trim();
const plausibleCompany = (value: string) =>
  value.length >= 2 && value.length <= 60 && value.split(/\s+/).length <= 6 && /[A-Za-z]/.test(value) &&
  !/^(?:the|a|an|my|our|your|i|we)$/i.test(value);

export function parseHeadlineRoleCompany(tail: string): { role: string; company: string } {
  const text = tail.replace(/\s+/g, " ").trim();
  if (!text) return { role: "", company: "" };
  const at = /^(.*?)\s+(?:@|at)\s+(.+)$/i.exec(text);
  if (at) {
    const company = stopAt(at[2]!);
    if (plausibleCompany(company)) return { role: at[1]!.trim(), company };
  }
  const roleThen = new RegExp("^(" + ROLE + ")\\s*(?:of|for|,|~|\\||•|·|:|-|–)\\s*(.+)$", "i").exec(text);
  if (roleThen) {
    const company = stopAt(roleThen[2]!);
    if (plausibleCompany(company)) return { role: roleThen[1]!.trim(), company };
  }
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(text)) return { role: "", company: text };
  return { role: text, company: "" };
}

/**
 * Employer and title from a retrieved profile body (provider record or page text).
 * "- **Company**: [Emboss Design](…)", "- **Title**: Owner/CEO", or a headline line
 * "Owner, CEO, Architect @ Emboss Design | …". Used as the identity anchor before discovery.
 */
export function roleCompanyFromProfileText(text: string): { role: string; company: string } {
  const head = (text || "").slice(0, 4000);
  const clean = (v = "") => v.replace(/[*_[\]]/g, "").replace(/\(https?:[^)]*\)/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  let company = clean(/\*\*Company\*\*:\s*\[?([^\]\n(]{2,100})/i.exec(head)?.[1]);
  let role = clean(/\*\*Title\*\*:\s*([^\n]{2,120})/i.exec(head)?.[1]);
  const line = /^\s*\**\s*([^\n*@]{2,100}?)\s+(?:@|at)\s+([^|\n*]{2,80})/m.exec(head.replace(/^#.*$/gm, ""));
  if (line) {
    if (!role) role = clean(line[1]);
    if (!company) company = clean(line[2]);
  }
  if (/^(?:linkedin|company|n\/a|none|self[- ]employed)$/i.test(company)) company = "";
  return { role, company };
}
