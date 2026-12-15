import { resumeSections } from "./professional-facts";
import type { Mindprint, SourceDocument } from "./types";
import {
  hasReportValue,
  isIdentityBoundSource,
  isStructuredProfessionalRecord,
  normalizedText,
} from "./facts-only";
import { linkedInProfileSlug } from "./public-source-discovery";
import { splitSentences } from "./extract";
import { professionalRecords } from "./profile-outputs";

const join = (xs: string[]) => xs.filter(hasReportValue).join(" · ");
const safe = (s: string) =>
  hasReportValue(s) &&
  !/(?:@|https?:|[<>]|(?:\d[ ().-]*){10}|\b(?:religion|political|disability|marital|health status|birth|diagnosis|married|children|home address|private|salary|age|gender)\b)/i.test(
    s,
  );
const clean = (s: string) =>
  s
    .replace(/^\s*(?:[-*•]+|#+)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
const firstPerson = (doc: SourceDocument, mp: Mindprint) => {
  const slug = linkedInProfileSlug(doc.url || "");
  return (
    ["profile_export", "linkedin_manual", "linkedin_connector"].includes(
      doc.type,
    ) &&
    (slug
      ? slug === linkedInProfileSlug(mp.subject.linkedinUrl || "")
      : doc.observationType === "user_provided")
  );
};
export type Reference = { sourceName: string; url?: string; detail: string };
const link = (url?: string) =>
  /^https?:\/\//i.test(url ?? "") ? url : undefined;

export function buildResume(mp: Mindprint) {
  const records = professionalRecords(mp).filter((r) => safe(r.detail));
  const career = records
    .filter((r) => r.id.startsWith("career:"))
    .sort((a, b) => {
      const year = (v: string) =>
        /\b(present|current|now)\b/i.test(v)
          ? 9999
          : Number(v.match(/\b(?:19|20)\d{2}\b/g)?.at(-1) ?? 0);
      return year(b.dateLabel ?? "") - year(a.dateLabel ?? "");
    });
  const schools = records.filter((r) => r.id.startsWith("education:"));
  const aff = records.filter(
    (r) =>
      r.id.startsWith("affiliation:") &&
      !career.some(
        (c) =>
          normalizedText(c.terms[1]) === normalizedText(r.title) &&
          normalizedText(c.title) === normalizedText(r.terms[1]),
      ),
  );
  const docs = (mp.sources ?? []).filter(
    (d) =>
      !["meeting_notes", "meeting_transcript"].includes(d.type) &&
      d.id !== "src_owner_observations" &&
      isIdentityBoundSource(d, mp),
  );
  const refs: Reference[] = [...career, ...schools, ...aff];
  const name = clean(mp.subject.name || "");
  const present = (s: string) =>
    s &&
    safe(s) &&
    docs.some((d) => normalizedText(d.text).includes(normalizedText(s)))
      ? clean(s)
      : "";
  const role =
    career.some(
      (c) => normalizedText(c.title) === normalizedText(mp.subject.role),
    ) ||
    docs.some(
      (d) =>
        firstPerson(d, mp) &&
        normalizedText(d.text).includes(normalizedText(mp.subject.role)),
    )
      ? present(mp.subject.role)
      : "";
  const company = present(mp.subject.company);
  // Only join a title to an employer when both are documented together.
  const headline =
    role &&
    company &&
    career.some(
      (c) =>
        normalizedText(c.title) === normalizedText(role) &&
        normalizedText(c.terms[1]) === normalizedText(company),
    )
      ? join([role, company])
      : role;
  if (role && !career.some((c) => normalizedText(c.title) === normalizedText(role))) {
    const doc = docs.find(
      (d) =>
        firstPerson(d, mp) &&
        normalizedText(d.text).includes(normalizedText(role)),
    );
    if (doc) refs.push({ sourceName: doc.name, url: link(doc.url), detail: role });
  }
  const highlights: string[] = [],
    skills: string[] = [],
    training: string[] = [],
    positions: string[] = [],
    education = schools.map((r) => r.detail);
  const add = (
    list: string[],
    text: string,
    d: SourceDocument,
    original: string,
  ) => {
    if (
      !safe(text) ||
      list.some((v) => normalizedText(v) === normalizedText(text))
    )
      return;
    list.push(text);
    refs.push({ sourceName: d.name, url: link(d.url), detail: original });
  };
  for (const d of docs) {
    const own = firstPerson(d, mp);
    if (own || isStructuredProfessionalRecord(d)) {
      {
        const fields = resumeSections(d.text.slice(0, 50000));
        for (const job of fields.career) {
          if (
            !career.some(
              (c) =>
                normalizedText(c.title) === normalizedText(job.title) &&
                normalizedText(c.terms[1]) === normalizedText(job.organization),
            )
          ) {
            const line = join([job.title, job.organization, job.years]);
            if (hasReportValue(job.title) && hasReportValue(job.organization))
              add(positions, line, d, line);
          }
        }
        for (const school of fields.education) {
          const line = join([school.school, school.detail, school.years]);
          if (hasReportValue(school.school)) add(education, line, d, line);
        }
      }
      let section: string[] | null = null;
      for (const raw of d.text.split(/\r?\n/)) {
        const line = clean(raw).replace(/\*\*/g, "");
        const heading =
          /^(skills|core competencies|technical skills|professional skills|certifications|licenses (?:&|and) certifications)\s*(?::\s*(.*))?$/i.exec(
            line,
          );
        if (heading)
          section = /certifications/i.test(heading[1]) ? training : skills;
        else if (
          !line ||
          /^\s*#|^(?:experience|education|about|projects|recommendations|languages|contact|honors|people also viewed|activity|volunteering|interests|publications|show all|endorsements?)\b/i.test(
            raw.trim(),
          ) ||
          line.length > 110
        )
          section = null;
        if (!section) continue;
        const value = heading ? heading[2] : line;
        if (!value) continue;
        for (const v of value
          .split(section === skills ? /[,;|•·]/ : /[|•]/)
          .map(clean)) {
          if (
            section.length < 16 &&
            v.length > 1 &&
            v.length <= (section === skills ? 48 : 108) &&
            !/[!?]|\b(?:endorsements?|followers|connections|see more|issued|expires|credential id)\b/i.test(
              v,
            )
          )
            add(section, v, d, v);
        }
      }
    }
    for (const raw of splitSentences(d.text.replace(/\n/g, "\n\n"))) {
      const sentence = clean(raw);
      if (!safe(sentence) || sentence.length > 235) continue;
      const named =
        name.length >= 4 &&
        normalizedText(sentence).startsWith(normalizedText(name) + " ");
      if (!named && !(own && /^I /i.test(sentence))) continue;
      const verb = sentence.slice(named ? name.length : 1).trim().replace(/^also\s+/i, "");
      if (
        /^(?:served as|worked as|was appointed|joined|is (?:the |an? )?).{3,80}\b(?:at|for|as|of)\b/i.test(
          verb,
        ) &&
        /\b(?:officer|ceo|director|president|founder|manager|developer|engineer|leader|specialist|designer|analyst|executive|consultant|owner|partner|architect|coordinator|supervisor|technician)\b/i.test(
          verb,
        ) &&
        !career.some((c) =>
          c.terms.every((t) =>
            normalizedText(verb).includes(normalizedText(t)),
          ),
        ) &&
        positions.length < 24
      ) {
        add(positions, sentence, d, sentence);
      }
      if (
        highlights.length >= 12 ||
        !/^(?:led|built|managed|launched|created|delivered|implemented|designed|developed|reduced|increased|improved|grew|founded|coordinated|trained|directed|organized|established|oversaw|negotiated|supervised|mentored|published|automated|introduced|earned|completed)\b/i.test(
          verb,
        )
      )
        continue;
      add(highlights, verb[0].toUpperCase() + verb.slice(1), d, sentence);
    }
  }
  const jobs = career.map((c) =>
    join([
      c.title,
      c.terms[1],
      c.dateLabel?.replace(/^Recorded period: /, "") || "",
    ]),
  );
  const experience = [...jobs, ...positions].filter((value,i,all) =>
    all.findIndex(v=>normalizedText(v)===normalizedText(value))===i);
  const intro = career.slice(0, 2).map((c) => c.title + " at " + c.terms[1]);
  const summary =
    intro.length ? "Professional experience includes " + intro.join(" and ") + "." :
    highlights[0] || "";
  const accomplishments = intro.length ? highlights : highlights.slice(1);
  const sections = [
    ["Professional summary", summary],
    ["Skills", join(skills)],
    ["Professional experience", experience.join("\n\n")],
    [
      "Selected accomplishments",
      accomplishments
        .map((h) => "• " + h)
        .join("\n"),
    ],
    ["Education", education.join("\n")],
    ["Certifications", training.join("\n")],
    ["Professional affiliations", aff.map((r) => r.detail).join("\n")],
  ].filter(([, value]) => value);
  const text = [
    [name, headline].filter(Boolean).join("\n"),
    ...sections.map(([title, body]) => title.toUpperCase() + "\n" + body),
  ]
    .filter(Boolean)
    .join("\n\n");
  const review = [
    "Confirm the name and add the preferred contact details.",
    !experience.length
      ? "Add job titles and employers."
      : "Check roles and the order of employment.",
    !career.length || career.some((c) => !c.dateLabel) || positions.length
      ? "Confirm dates for each role."
      : "",
    !highlights.length ? "Ask for a project and a measurable result." : "",
    !education.length
      ? "Add education if applicable."
      : "Verify credentials and completion dates.",
  ].filter(Boolean);
  const uniqueRefs = refs.filter((r,i,all)=>all.findIndex(other=>other.sourceName===r.sourceName && other.url===r.url && normalizedText(other.detail)===normalizedText(r.detail))===i);
  return { text, refs: uniqueRefs, review, hasProfessionalContent: sections.length > 0 || !!headline, sectionCount: sections.length };
}
