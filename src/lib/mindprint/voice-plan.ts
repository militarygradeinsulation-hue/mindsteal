import { isIdentityBoundSource, hasReportValue } from "./facts-only";
import { linkedInProfileSlug } from "./public-source-discovery";
import { usableCompany, usableProfessionalName } from "./research-attribution";
import { roleCompanyFromProfileText } from "./linkedin-headline";
import { personalityColor } from "./style-profile";
import type { Mindprint } from "./types";

export function fillProfessionalFields(mp: Mindprint) {
  const slug = linkedInProfileSlug(mp.subject.linkedinUrl ?? "");
  if (!slug || (usableCompany(mp.subject.company || "") && hasReportValue(mp.subject.role))) return mp;
  const src = mp.sources.find(s => linkedInProfileSlug(s.url ?? "") === slug &&
    isIdentityBoundSource(s,mp) && /\*\*(?:Company|Title)\*\*:/.test(s.text));
  if (!src) return mp;
  const facts = roleCompanyFromProfileText(src.text);
  const subject = {...mp.subject};
  if (/\*\*Company\*\*:/.test(src.text) && !usableCompany(subject.company || "") && usableCompany(facts.company))
    subject.company = facts.company;
  if (/\*\*Title\*\*:/.test(src.text) && !hasReportValue(subject.role) && hasReportValue(facts.role))
    subject.role = facts.role;
  return subject.company === mp.subject.company && subject.role === mp.subject.role ? mp : {...mp, subject};
}

export function publicVoiceTarget(mp: Mindprint) {
  const name = mp.subject.name?.trim() ?? "";
  const company = usableCompany(mp.subject.company || "") ? mp.subject.company.trim() : "";
  const slug = linkedInProfileSlug(mp.subject.linkedinUrl ?? "");
  if (mp.demo || (!slug && !company) || !usableProfessionalName(name) ||
      /[@\r\n]|https?:/i.test(name + company) || name.length > 140 || company.length > 120) return null;
  const color = personalityColor(mp);
  if (color && !color.tentative) return null;
  return { name, company, linkedinUrl: slug ? "https://www.linkedin.com/in/" + slug : "" };
}
