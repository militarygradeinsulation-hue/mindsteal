import { normalizeLinkedIn } from "./public-report";

/** Lightweight identity fields from an authorized copied professional contact card.
 * A title is not evidence for decision-making or personality conclusions. */
export type ContactPaste = {
  linkedinUrl: string | null;
  name: string | null;
  role: string | null;
  company: string | null;
  valid: boolean;
};

export function parseContactPaste(input: string): ContactPaste {
  const text = input.trim().slice(0, 10000);
  const match = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-z0-9._-]{3,101}(?:\/|\?[^\s]*)?/i);
  const linkedinUrl = match ? normalizeLinkedIn(match[0]) : null;
  const lines = text.split(/\r?\n/).map(l => l.replace(/^[•*#\s]+/, "").trim()).filter(Boolean);
  const getLabel = (label: string) => {
    const line = lines.find(l => new RegExp("^" + label + "\\s*:", "i").test(l));
    return line?.split(/:\s*/).slice(1).join(":").trim().slice(0, 120) || null;
  };
  const noLink = lines.filter(l => !/linkedin\.com\/in\//i.test(l));
  const first = noLink.find(l => !/^(?:name|title|role|company|location|email|phone|contact|headline|about|experience|connections?)\s*:/i.test(l) &&
      !/^(?:contact info|linkedin profile|view profile|message|connect)$/i.test(l) &&
      l.length >= 3 && l.length <= 95);
  const name = getLabel("name") || (first && !/\b(?:at|works at|@)\b/i.test(first) ? first : null);
  const unlabeled = noLink.filter(l => l !== first &&
    !/^(?:name|title|role|company|location|email|phone|contact|headline|about|experience)\s*:/i.test(l));
  // Plain LinkedIn contact exports often contain just three lines:
  // name / job title / company, without any field labels.
  const headline = getLabel("headline") || getLabel("title") || getLabel("role") ||
    noLink.find(l => l !== first && /\b(?:at|@)\b/i.test(l)) ||
    unlabeled[0] || null;
  const at = headline?.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  const role = (at ? at[1] : headline)?.slice(0, 120) || null;
  const company = getLabel("company") || at?.[2]?.slice(0, 120) ||
    (unlabeled.length > 1 ? unlabeled[1]?.slice(0, 120) : null) || null;
  const valid = text.length >= 24 && (Boolean(name) || Boolean(headline) || Boolean(company));
  return { linkedinUrl, name: name?.slice(0, 120) || null, role, company, valid };
}
