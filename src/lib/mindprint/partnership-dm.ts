import type { CompetitiveLandscape } from "./types";

/**
 * Partnership DM for the owner's outreach, written in ASD-STE100 style (short
 * sentences, active voice, no contractions). It names only competitors that
 * the saved research supports, and it makes no claim about results, clients,
 * response rates or an existing partnership. Ported from PR #168.
 */
export function partnershipDM(subject: { name: string; company: string }, landscape?: CompetitiveLandscape): string {
  const first = subject.name.trim().split(/\s+/)[0] ?? "";
  const company = (landscape?.company || subject.company || "").trim();
  const known = !!company && !/not provided|unknown/i.test(company);
  const firms = (landscape?.competitors ?? []).map((c) => c.name.trim()).filter(Boolean).slice(0, 3);
  const lines = [
    first ? `Hi ${first},` : "Hello,",
    "",
    "I am bringing a business intelligence system to market. Before launch, I want to work with a small number of companies that can use it.",
    "",
    known && firms.length
      ? `I looked at the market for ${company}, including ${firms.length > 1 ? firms.slice(0, -1).join(", ") + " and " + firms[firms.length - 1] : firms[0]}. I select three companies that compete in the same industry, and I show each team what the system finds.`
      : "I select three companies that compete in the same industry, and I show each team what the system finds.",
    "",
    `If this is not for you, that is fine. Can I show you a short walkthrough, so that you can see if it is useful for ${known ? company : "your company"}?`,
  ];
  return lines.join("\n");
}
