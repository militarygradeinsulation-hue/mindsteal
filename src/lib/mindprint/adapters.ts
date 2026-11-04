// Data source adapters. Each adapter declares whether it can actually retrieve
// content right now. MINDPRINT never fabricates data for an unavailable source.
import type { SourceDocument, SourceType, ObservationType } from "./types";
import { SCORING } from "./scoring";
import { uid } from "./store";

export interface AdapterResult { documents: SourceDocument[]; status: "retrieved" | "recorded_only" | "unavailable"; message: string; }

export interface SourceAdapter {
  id: string;
  name: string;
  kind: "connector" | "manual" | "enrichment" | "public_web" | "document";
  requiresIntegration?: string;
  ingest(input: { text?: string; url?: string; name?: string; date?: string; type?: SourceType; observationType?: ObservationType }, ctx: { connected: Set<string> }): AdapterResult;
}

function doc(type: SourceType, name: string, text: string, observationType: ObservationType, url?: string, date?: string): SourceDocument {
  return { id: uid("src"), type, name, text, url, date: date ?? new Date().toISOString().slice(0, 10), observationType, reliability: SCORING.sourceReliability[type] };
}

export const ADAPTERS: SourceAdapter[] = [
  {
    id: "linkedin_connector", name: "LinkedIn authorized connector", kind: "connector", requiresIntegration: "linkedin",
    ingest: ({ url }, { connected }) => connected.has("linkedin")
      ? { documents: [], status: "recorded_only", message: "Connector linked in demo mode — live retrieval requires an approved LinkedIn partnership. URL recorded; no content fabricated." }
      : { documents: [], status: url ? "recorded_only" : "unavailable", message: url ? "LinkedIn URL recorded as a reference. No authorized connector — content was not retrieved. Paste profile text or posts to analyze." : "No URL provided." },
  },
  { id: "linkedin_manual", name: "Manual LinkedIn content", kind: "manual", ingest: ({ text, url }) => text?.trim() ? { documents: [doc("linkedin_manual", "Pasted LinkedIn profile", text, "user_provided", url)], status: "retrieved", message: "Profile text ingested as user-provided." } : { documents: [], status: "unavailable", message: "" } },
  { id: "posts", name: "Pasted posts / comments", kind: "manual", ingest: ({ text }) => text?.trim() ? { documents: text.split(/\n{2,}/).filter((t) => t.trim().length > 20).map((t, i) => doc("linkedin_post", `Pasted post ${i + 1}`, t.trim(), "user_provided")), status: "retrieved", message: "Posts ingested as user-provided." } : { documents: [], status: "unavailable", message: "" } },
  { id: "document", name: "Document upload (PDF/TXT/CSV/JSON)", kind: "document", ingest: ({ text, name }) => text?.trim() ? { documents: [doc("profile_export", name ?? "Uploaded export", text, "user_provided")], status: "retrieved", message: `Parsed ${name}.` } : { documents: [], status: "unavailable", message: "" } },
  { id: "public_web", name: "Firecrawl / Lovable public web", kind: "public_web", requiresIntegration: "firecrawl", ingest: ({ url }, { connected }) => ({ documents: [], status: connected.has("firecrawl") ? "recorded_only" : "unavailable", message: connected.has("firecrawl") ? `Queued ${url} for compliant retrieval (demo). Paste the text to analyze now.` : "Public-web retrieval not connected. Paste the page text instead." }) },
  { id: "enrichment", name: "Apollo / Clay enrichment", kind: "enrichment", requiresIntegration: "apollo", ingest: (_i, { connected }) => ({ documents: [], status: connected.has("apollo") || connected.has("clay") ? "recorded_only" : "unavailable", message: "Enrichment adds firmographics only and is tagged as enrichment, never as behavioral observation." }) },
  { id: "expansion", name: "Public-source expansion (pasted or retrieved)", kind: "manual", ingest: ({ text, type, name, url, observationType }) => text?.trim() ? { documents: [doc(type ?? "article", name ?? "Public source", text, observationType ?? "user_provided", url)], status: "retrieved", message: `${name} ingested.` } : { documents: [], status: "unavailable", message: "" } },
];

export const EXPANSION_TYPES: { type: SourceType; label: string }[] = [
  { type: "company_bio", label: "Company bio" }, { type: "website", label: "Website page" }, { type: "podcast_transcript", label: "Podcast transcript" },
  { type: "article", label: "Article / interview" }, { type: "video_transcript", label: "YouTube transcript" }, { type: "x_post", label: "X posts" }, { type: "meeting_notes", label: "Meeting notes" },
];

export const SOURCE_LABEL: Record<SourceType, string> = {
  linkedin_connector: "LinkedIn (connector)", linkedin_manual: "LinkedIn (pasted)", linkedin_post: "LinkedIn post", profile_export: "Profile export",
  company_bio: "Company bio", website: "Website", podcast_transcript: "Podcast", article: "Article", video_transcript: "Video transcript",
  x_post: "X post", meeting_notes: "Meeting notes", meeting_transcript: "Meeting transcript", enrichment: "Enrichment",
};

export async function readUpload(file: File): Promise<string> {
  const text = await file.text();
  if (file.name.endsWith(".json")) {
    try { const j = JSON.parse(text); return JSON.stringify(j, null, 1).replace(/[{}"[\],]/g, " "); } catch { return text; }
  }
  if (file.name.endsWith(".pdf")) {
    // Lightweight extraction of literal text runs; full PDF parsing is a server adapter.
    const runs = text.match(/\(([^)]{3,})\)/g)?.map((r) => r.slice(1, -1)).join(" ") ?? "";
    return runs.length > 40 ? runs : "";
  }
  return text;
}
