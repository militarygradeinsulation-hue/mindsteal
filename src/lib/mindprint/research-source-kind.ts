import type { ResearchDocument } from "./research-attribution";
import type { AutofillSource } from "./autofill.functions";

/** Preserve the kind of material discovered, not merely which search
 * heuristic admitted it. Podcast directories are not transcripts, and a
 * social post is not a self-authored statement unless attribution allows it.
 */
export function researchDocumentKind(doc: ResearchDocument): AutofillSource["kind"] {
  if (doc.attribution === "exact_linkedin") return "linkedin";
  if (doc.attribution === "linkedin_post") return "linkedin_post";
  const url = doc.url.toLowerCase(), title = doc.title.toLowerCase();
  const transcript = /\b(transcript|full interview text|episode transcript)\b/i.test(
    (title + "\n" + doc.text.slice(0, 260))
  );
  if (transcript && /(?:podcast|episode|interview|mixergy|podchaser|spotify|apple\.com)/i.test(url + " " + title))
    return "podcast_transcript";
  if (transcript && /(?:youtube\.com|youtu\.be|video|vimeo)/i.test(url + " " + title))
    return "video_transcript";
  if (/(?:^|\.)x\.com\/|(?:^|\.)twitter\.com\//i.test(url) && /\/status\//.test(url))
    return "x_post";
  if (doc.attribution === "name_and_company" || /\b(biography|team|leadership|about us|speaker bio)\b/.test(title))
    return "company_bio";
  if (/\b(article|news|press|interview|essay|feature|story|published)\b/.test(title))
    return "article";
  // Podcast listings, streaming show pages and generic social URLs provide
  // context, but must NOT be presented as verbatim transcripts or posts.
  return "website";
}
