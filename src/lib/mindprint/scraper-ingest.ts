import { triagePublicSources } from "./auto-source-triage";
import { mergeDossierBackground, sameDossierSubject } from "./dossier-merge";
import { extractEvidence } from "./extract";
import { buildModel, snapshotOf } from "./model";
import { factualDossier } from "./professional-facts";
import { discoveryQueries, linkedInFootprintQueries, titleQueries } from "./professional-source-search.server";
import { validPublicPageText } from "./public-page-validation";
import { linkedInProfileSlug } from "./public-source-discovery";
import { reportResearchReadiness, type ReportReadiness } from "./report-research-readiness";
import { publicResearchUrl, type ResearchHit } from "./research-attribution";
import { researchDocumentKind } from "./research-source-kind";
import { SCORING } from "./scoring";
import { mergeResearchSources } from "./source-refresh";
import type {
  AppState,
  Depth,
  EvidenceRecord,
  Goal,
  Mindprint,
  ObservationType,
  SourceDocument,
  SourceType,
  Subject,
} from "./types";

export type ScrapedPageInput = {
  url: string;
  title?: string;
  description?: string;
  text: string;
  type?: SourceType;
  observationType?: ObservationType;
  capturedAt?: string;
};

export type ScraperSubjectInput = {
  id?: string;
  name: string;
  company?: string;
  role?: string;
  headline?: string;
  linkedinUrl?: string;
};

export type ScraperResearchPlan = {
  subject: {
    id: string | null;
    name: string;
    company: string;
    role: string;
    headline: string;
    linkedinUrl: string | null;
  };
  readiness: ReportReadiness | null;
  capturedUrls: string[];
  queries: {
    linkedinFootprint: string[];
    discovery: string[];
    titleFallback: string[];
    all: string[];
  };
};

function hashId(prefix: string, input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}_${(h >>> 0).toString(36)}`;
}

function mapKindToSourceType(kind: ReturnType<typeof researchDocumentKind>): SourceType {
  if (kind === "linkedin") return "linkedin_manual";
  return kind;
}

export function buildScraperResearchPlan(args: {
  name?: string;
  company?: string;
  role?: string;
  headline?: string;
  linkedinUrl?: string;
  existing?: Mindprint;
}): ScraperResearchPlan {
  const mp = args.existing;
  const name = (args.name ?? mp?.subject.name ?? "").trim();
  const company = (args.company ?? mp?.subject.company ?? "").trim();
  const role = (args.role ?? mp?.subject.role ?? "").trim();
  const headline = (args.headline ?? mp?.subject.headline ?? "").trim();
  const rawLinkedIn = (args.linkedinUrl ?? mp?.subject.linkedinUrl ?? "").trim();
  const slug = linkedInProfileSlug(rawLinkedIn);
  const linkedinUrl = slug ? `https://www.linkedin.com/in/${slug}` : null;

  const linkedinFootprint = slug ? linkedInFootprintQueries(slug) : [];
  const discovery = discoveryQueries(name, company);
  const titleFallback = titleQueries(name, company, role || headline);
  const all = [...new Set([...linkedinFootprint, ...discovery, ...titleFallback])];

  const capturedUrls = mp
    ? [...new Set(mp.sources.map((s) => s.url).filter((u): u is string => typeof u === "string" && u.length > 0))]
    : [];

  return {
    subject: {
      id: mp?.id ?? null,
      name,
      company,
      role,
      headline,
      linkedinUrl,
    },
    readiness: mp ? reportResearchReadiness(mp) : null,
    capturedUrls,
    queries: {
      linkedinFootprint,
      discovery,
      titleFallback,
      all,
    },
  };
}

export async function triageAndExtractScrapedPages(args: {
  subject: ScraperSubjectInput;
  pages: ScrapedPageInput[];
  requireCorroboration?: boolean;
  nowIso?: string;
}): Promise<{
  sources: SourceDocument[];
  evidence: EvidenceRecord[];
  dossier: Mindprint["dossier"] | null;
  rejectedUrls: string[];
  reviewUrls: string[];
}> {
  const nowIso = args.nowIso ?? new Date().toISOString();
  const datePart = nowIso.slice(0, 10);
  const requireCorroboration = args.requireCorroboration ?? true;
  const slug = linkedInProfileSlug(args.subject.linkedinUrl ?? "");
  const canonicalLinkedIn = slug ? `https://www.linkedin.com/in/${slug}` : "";

  const validHits: Array<{ hit: ResearchHit; input: ScrapedPageInput }> = [];
  const rejectedUrls: string[] = [];

  for (const page of args.pages) {
    const safeUrl = publicResearchUrl(page.url);
    const cleaned = (page.text ?? "").trim();
    if (!safeUrl || !validPublicPageText(cleaned, 40)) {
      rejectedUrls.push(page.url);
      continue;
    }
    validHits.push({
      input: { ...page, url: safeUrl, text: cleaned },
      hit: {
        url: safeUrl,
        title: page.title?.trim() || safeUrl,
        description: page.description?.trim() || "",
        markdown: cleaned,
      },
    });
  }

  const sources: SourceDocument[] = [];
  let reviewUrls: string[] = [];

  if (requireCorroboration) {
    const triage = await triagePublicSources({
      hits: validHits.map((v) => v.hit),
      linkedinUrl: canonicalLinkedIn,
      name: args.subject.name,
      company: args.subject.company ?? "",
      retrieve: async () => null,
      budget: 0,
    });
    reviewUrls = triage.review.map((r) => r.url);
    const acceptedUrls = new Set(triage.accepted.map((d) => d.url));
    for (const v of validHits) {
      if (!acceptedUrls.has(v.hit.url)) {
        if (!reviewUrls.includes(v.hit.url)) rejectedUrls.push(v.hit.url);
      }
    }
    for (const doc of triage.accepted) {
      const matchedInput = validHits.find((v) => v.hit.url === doc.url)?.input;
      const sourceType = matchedInput?.type ?? mapKindToSourceType(researchDocumentKind(doc));
      const isSearchExcerpt = doc.attribution === "search_excerpt";
      const observationType: ObservationType =
        matchedInput?.observationType ?? (isSearchExcerpt ? "user_provided" : "observed");
      const namePrefix = isSearchExcerpt ? "Search result corroboration: " : "";
      const name = (namePrefix + (doc.title || doc.url)).slice(0, 170);
      sources.push({
        id: hashId("src", `${doc.url}:${observationType}`),
        type: sourceType,
        name,
        url: doc.url,
        date: (matchedInput?.capturedAt ?? datePart).slice(0, 10),
        text: doc.text.slice(0, 24000),
        observationType,
        reliability: SCORING.sourceReliability[sourceType] ?? 0.75,
      });
    }
  } else {
    for (const { input } of validHits) {
      const sourceType: SourceType = input.type ?? "website";
      const observationType: ObservationType = input.observationType ?? "user_provided";
      sources.push({
        id: hashId("src", `${input.url}:${observationType}`),
        type: sourceType,
        name: (input.title?.trim() || input.url).slice(0, 170),
        url: input.url,
        date: (input.capturedAt ?? datePart).slice(0, 10),
        text: input.text.slice(0, 24000),
        observationType,
        reliability: SCORING.sourceReliability[sourceType] ?? 0.75,
      });
    }
  }

  const evidence = extractEvidence(sources);
  const dossier =
    factualDossier(
      sources.map((s) => ({ url: s.url ?? "", title: s.name, text: s.text })),
      nowIso,
    ) ?? null;

  return {
    sources,
    evidence,
    dossier,
    rejectedUrls,
    reviewUrls,
  };
}

export async function ingestScrapedSourcesIntoState(
  state: AppState,
  args: {
    mindprintId?: string;
    subject: ScraperSubjectInput;
    goal?: Goal;
    depth?: Depth;
    pages: ScrapedPageInput[];
    requireCorroboration?: boolean;
    actor?: string;
    nowIso?: string;
  },
): Promise<{
  state: AppState;
  mindprint: Mindprint;
  addedSources: number;
  refreshedSources: number;
  rejectedUrls: string[];
  reviewUrls: string[];
  readiness: ReportReadiness;
}> {
  const nowIso = args.nowIso ?? new Date().toISOString();
  const extracted = await triageAndExtractScrapedPages({
    subject: args.subject,
    pages: args.pages,
    requireCorroboration: args.requireCorroboration,
    nowIso,
  });

  const slug = linkedInProfileSlug(args.subject.linkedinUrl ?? "");
  const canonicalLinkedIn = slug ? `https://www.linkedin.com/in/${slug}` : args.subject.linkedinUrl?.trim() || undefined;
  const incomingSubject: Subject = {
    name: args.subject.name.trim(),
    company: (args.subject.company ?? "").trim(),
    role: (args.subject.role ?? "").trim(),
    headline: (args.subject.headline ?? "").trim(),
    ...(canonicalLinkedIn ? { linkedinUrl: canonicalLinkedIn } : {}),
  };

  const existing = state.mindprints.find((m) => {
    if (m.demo) return false;
    if (args.mindprintId && m.id === args.mindprintId) return true;
    return sameDossierSubject(m.subject, incomingSubject);
  });

  const baseMindprint: Mindprint = existing ?? {
    id: args.mindprintId || hashId("mp", `${incomingSubject.name}:${incomingSubject.linkedinUrl ?? incomingSubject.company}`),
    subject: incomingSubject,
    goal: args.goal ?? "Understand",
    depth: args.depth ?? "Deep Scan",
    sources: [],
    evidence: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    demo: false,
    favorite: false,
    pinned: false,
    tags: ["scraped"],
    stakeholderRole: "Unassigned",
    snapshots: [],
    crmStatus: "not_synced",
  };

  const merged = mergeResearchSources(baseMindprint.sources, baseMindprint.evidence, extracted.sources);
  const mergedDossier = mergeDossierBackground(baseMindprint.dossier, extracted.dossier, {
    previousSubject: baseMindprint.subject,
    incomingSubject,
  });

  const updatedSubject: Subject = {
    ...baseMindprint.subject,
    name: incomingSubject.name || baseMindprint.subject.name,
    company: incomingSubject.company || baseMindprint.subject.company,
    role: incomingSubject.role || baseMindprint.subject.role,
    headline: incomingSubject.headline || baseMindprint.subject.headline,
    ...(canonicalLinkedIn ? { linkedinUrl: canonicalLinkedIn } : {}),
  };

  const updatedMindprint: Mindprint = {
    ...baseMindprint,
    subject: updatedSubject,
    ...(mergedDossier ? { dossier: mergedDossier } : {}),
    sources: merged.sources,
    evidence: merged.evidence,
    updatedAt: nowIso,
  };

  const rawSnap = snapshotOf(updatedMindprint, buildModel(updatedMindprint));
  const snap = {
    id: hashId("snap", `${updatedMindprint.id}:${nowIso}`),
    date: nowIso.slice(0, 10),
    ...rawSnap,
  };
  updatedMindprint.snapshots = [...(baseMindprint.snapshots ?? []).slice(-19), snap];

  const nextMindprints = existing
    ? state.mindprints.map((m) => (m.id === existing.id ? updatedMindprint : m))
    : [updatedMindprint, ...state.mindprints];

  const nextAudit = [
    {
      id: hashId("a", `${nowIso}:${updatedMindprint.id}`),
      at: nowIso,
      actor: args.actor ?? state.settings.userName ?? "OpenCode Scraper",
      action: `Ingested ${merged.added} new and ${merged.refreshed} refreshed scraped source(s)`,
      target: updatedMindprint.subject.name,
    },
    ...(state.audit ?? []),
  ].slice(0, 300);

  const nextState: AppState = {
    ...state,
    mindprints: nextMindprints,
    audit: nextAudit,
  };

  return {
    state: nextState,
    mindprint: updatedMindprint,
    addedSources: merged.added,
    refreshedSources: merged.refreshed,
    rejectedUrls: extracted.rejectedUrls,
    reviewUrls: extracted.reviewUrls,
    readiness: reportResearchReadiness(updatedMindprint),
  };
}
