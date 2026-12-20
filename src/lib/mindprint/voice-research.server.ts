import { freeDiscovery } from "./free-search-lanes.server";
import { readWithAetherisInternal, eligibleDirectPage } from "./aetheris-internal-reader.server";
import { cachedPublicPage, savePublicPage } from "./research-cache.server";
import { usableCompany, usableProfessionalName, classifyResearchHit } from "./research-attribution";
import { triagePublicSources } from "./auto-source-triage";
import { linkedInProfileSlug } from "./public-source-discovery";
import { memorialPage, personDataBrokerUrl } from "./identity-resolution";
import { researchDocumentKind } from "./research-source-kind";

export async function researchVoice(owner:string, target:{ name:string; company:string; linkedinUrl:string }) {
  const {name} = target;
  const slug = linkedInProfileSlug(target.linkedinUrl);
  const linkedinUrl = slug ? "https://www.linkedin.com/in/" + slug : "";
  const company = usableCompany(target.company) ? target.company : "";
  if (!usableProfessionalName(name) || (!company && !slug) || /[@\n\r]|https?:/i.test(name + company)) return null;
  const results = await freeDiscovery(name,company);
  // Ignore summaries and original search titles for the final identity check.
  const hits = results.filter(h => eligibleDirectPage(h.url) && !personDataBrokerUrl(h.url))
    .map(({url,title,description}) => ({url,title,description}));
  const triage = await triagePublicSources({
    hits, name, company, linkedinUrl, budget:4, concurrency:4, maxDocs:4,
    retrieve: async url => {
      const cached = await cachedPublicPage(owner,url);
      if (cached && !/ytBootstrapConfig|webpackChunk|__NEXT_DATA__/.test(cached)) return cached;
      const page = await readWithAetherisInternal(url);
      if (!page) return null;
      await savePublicPage(owner,url,page.text);
      return page.text;
    },
  });
  return triage.accepted.flatMap(doc => {
    if (doc.evidenceClass === "search_excerpt" || memorialPage(doc.url,doc.text) ||
        /ytBootstrapConfig|webpackChunk|__NEXT_DATA__/.test(doc.text)) return [];
    const match = classifyResearchHit({url:doc.url,markdown:doc.text},linkedinUrl,name,company);
    if (!match || !["name_and_company","links_exact_linkedin"].includes(match.attribution)) return [];
    return [{ url:doc.url, title:doc.title, kind:researchDocumentKind(doc), text:doc.text.slice(0,16000) }];
  }).slice(0,3);
}
