import { isIdentityBoundSource, isStructuredProfessionalRecord, isSubstantivePassage } from "./facts-only";
import { linkedInPostBelongsToProfile, linkedInProfileSlug } from "./public-source-discovery";
import type { BankQuote } from "./omni-coverage";
import type { Mindprint, SourceDocument } from "./types";

const escapeRE = (s:string) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
const firstPerson = /^(?:i|my|we|our)\b/i;
const footer = /(?:^|\n)\s*#*\s*(?:related (?:posts|articles)|comments|leave a reply|about the author|share this|more from|recommended articles|subscribe|copyright|privacy policy|contact details)\b/i;
const boilerplate = /https?:|[\w.+-]+@[\w.-]+|\b(?:cookie|subscribe|sign in|log in|follow us|connect with me|book a demo|ytBootstrapConfig|webpackChunk|__NEXT_DATA__)\b|©/i;

// A professional record can contain an authored About section surrounded by
// provider metadata. Never treat the entire record, an interviewer or a
// colleague's endorsement as the person's speech.
function segments(src: SourceDocument, mp: Mindprint, name: string): string[] {
  const body = src.text.slice(0, 100000).replace(/\r/g, "");
  const slug = linkedInProfileSlug(mp.subject.linkedinUrl ?? "");
  const exact = !!slug && slug === linkedInProfileSlug(src.url ?? "");
  const profile = exact || (!src.url && ["linkedin_manual","profile_export"].includes(src.type));
  const about = body.match(/(?:^|\n)[ \t]*(?:#{1,4}[ \t]+|\*\*)?about(?: me)?(?:\*\*)?[ \t]*:?[ \t]*\n([\s\S]*?)(?=\n[ \t]*(?:#{1,4}\s|\*\*[^*\n]+\*\*|(?:experience|employment history|activity|education|skills|contact details|recommendations|featured)\s*(?:\n|$))|$)/i);
  if (isStructuredProfessionalRecord(src) || src.type === "enrichment")
    return exact && about ? [about[1]] : [];
  if (profile && about) return [about[1]];
  if (src.type === "linkedin_post" && linkedInPostBelongsToProfile(src.url ?? "", mp.subject.linkedinUrl ?? ""))
    return [body];
  if (!name) return [];
  const out:string[] = [];
  const author = new RegExp("(?:^|\\n)[ \\t#*]*(?:(?:published|written|posted)\\s+by|by|author:)\\s+" + name + "[ \\t*]*(?=\\n|$|[|·]|\\s+on\\s+\\w+\\s+\\d)", "i");
  const by = author.exec(body.slice(0, 850));
  if (by && !/transcript|interview|podcast/i.test(src.type + " " + src.name)) {
    const article = body.slice(by.index + by[0].length).split(footer)[0];
    // Exclude quotations inside an article, which often belong to other speakers.
    out.push(article.replace(/[“"][^”"]{1,3000}[”"]/g, "\n"));
  }
  const speaker = new RegExp("^[ \\t>*#]*(?:\\[?[0-9:]{4,8}\\]?\\s*)?" + name + "\\s*[*]*:\\s*[*]*\\s*(.+)$","gim");
  for (const match of body.matchAll(speaker)) out.push(match[1].split(/\s+[A-Z][\p{L}.-]+(?: [A-Z][\p{L}.-]+)?:\s/u)[0]);
  const verb = "(?:said|says|wrote|writes|explains|explained|added|noted|replied)";
  const before = new RegExp("(?:^|\\s)" + name + "\\s+" + verb + "[,:]?\\s*[“\"]([^”\"\\n]{20,1200})[”\"]","gi");
  const after = new RegExp("[“\"]([^”\"\\n]{20,1200})[”\"][, ]*\\s*(?:" + verb + "\\s+" + name + "(?![\\w-])|" + name + "\\s+" + verb + "\\b)", "gi");
  for (const re of [before,after]) for (const m of body.matchAll(re)) out.push(m[1]);
  if ((profile || (src.observationType === "user_provided" && !/notes|transcript|company_bio/.test(src.type))) && !out.length) out.push(...body.split(/\n+/).filter(line => firstPerson.test(line.trim())));
  return out;
}

export function attributedPassages(mp:Mindprint, maxWords = 40000): BankQuote[] {
  const parts = mp.subject.name.trim().split(/\s+/);
  const name = parts.length > 1 ? parts.map(escapeRE).join("[ \\t]+") : "";
  const out:BankQuote[] = [], seen = new Set<string>();
  let total = 0;
  for (const src of mp.sources ?? []) {
    if (src.id === "src_owner_observations" || !isIdentityBoundSource(src, mp)) continue;
    let host = src.name || "Saved source", url: string | undefined;
    try {
      const u = new URL(src.url && linkedInProfileSlug(src.url) && !/^https?:/i.test(src.url) ? "https://" + src.url : src.url ?? "");
      if (/^https?:$/.test(u.protocol) && !u.username && !u.password) {
        host = u.hostname.replace(/^www\./,"");
        url = u.href;
      }
    } catch { /* offline source */ }
    for (const block of segments(src, mp, name)) {
      for (const raw of block.split(footer)[0].split(/(?<=[.!?])\s+|\n+/)) {
        const text = raw.trim().replace(/\s+/g, " ");
        const n = text.split(" ").length;
        if (n < 4 || n > 90 || boilerplate.test(text) || !isSubstantivePassage(text)) continue;
        const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push({ id: src.id + ":" + out.length, text, sourceId: src.id, host, url, name:src.name, voice:true, signals:[] });
        total += n;
        if (total >= maxWords) return out;
      }
    }
  }
  return out;
}
