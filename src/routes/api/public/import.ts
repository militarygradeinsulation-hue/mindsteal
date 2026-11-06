import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getGateUser } from "@/lib/gate.server";
import { preserveServerViews } from "@/lib/mindprint/report-view-events";
import { asState, shares } from "@/lib/mindprint/report-share-policy";
import { ingestScrapedSourcesIntoState } from "@/lib/mindprint/scraper-ingest";
import { hydrateSavedState } from "@/lib/mindprint/state-persistence";

// Import endpoint for the MINDPRINT browser extension and authorized OpenCode scrapers.
// Accepts only content the user explicitly selected or corroborated public sources.
// When called with a valid site-gate session (mp-gate cookie or x-mp-gate header),
// merges the sources directly into the caller's mindprint_vault row.
const SourceTypes = z.enum([
  "linkedin_manual",
  "linkedin_post",
  "company_bio",
  "article",
  "website",
  "podcast_transcript",
  "video_transcript",
  "x_post",
]);

const SinglePayload = z.object({
  mindprintId: z.string().max(200).optional(),
  subject: z.object({
    name: z.string().min(1).max(200),
    profileUrl: z.string().url().max(500).optional(),
    company: z.string().max(200).optional(),
    role: z.string().max(200).optional(),
    headline: z.string().max(300).optional(),
  }),
  source: z.object({
    type: SourceTypes,
    url: z.string().url().max(1000).optional(),
    title: z.string().max(200).optional(),
    capturedAt: z.string().datetime(),
  }),
  content: z.string().min(20).max(50000),
  requireCorroboration: z.boolean().optional(),
  userConsent: z.literal(true),
});

const BatchPayload = z.object({
  mindprintId: z.string().max(200).optional(),
  subject: z.object({
    name: z.string().min(1).max(200),
    profileUrl: z.string().url().max(500).optional(),
    company: z.string().max(200).optional(),
    role: z.string().max(200).optional(),
    headline: z.string().max(300).optional(),
  }),
  pages: z
    .array(
      z.object({
        url: z.string().url().max(1000),
        title: z.string().max(200).optional(),
        description: z.string().max(1200).optional(),
        text: z.string().min(40).max(50000),
        type: SourceTypes.optional(),
        observationType: z.enum(["observed", "user_provided"]).optional(),
        capturedAt: z.string().datetime().optional(),
      }),
    )
    .min(1)
    .max(25),
  requireCorroboration: z.boolean().optional(),
  userConsent: z.literal(true),
});

const Payload = z.union([SinglePayload, BatchPayload]);

export const Route = createFileRoute("/api/public/import")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400 });
        }
        const parsed = Payload.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            {
              error: "Validation failed",
              issues: parsed.error.issues.map((i) => i.path.join(".") + ": " + i.message),
            },
            { status: 422 },
          );
        }
        const d = parsed.data;
        const user = await getGateUser();

        if (!user) {
          if ("source" in d) {
            return Response.json(
              {
                status: "accepted",
                persisted: false,
                note: "Normalized only. Provide a valid x-mp-gate token or session to persist imports to your vault.",
                document: {
                  type: d.source.type,
                  url: d.source.url,
                  date: d.source.capturedAt.slice(0, 10),
                  observationType: "user_provided",
                  length: d.content.length,
                },
                subject: d.subject,
              },
              { status: 202 },
            );
          }
          return Response.json(
            {
              status: "accepted",
              persisted: false,
              note: "Normalized only. Provide a valid x-mp-gate token or session to persist batch imports to your vault.",
              pagesCount: d.pages.length,
              subject: d.subject,
            },
            { status: 202 },
          );
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: remote, error: loadErr } = await supabaseAdmin
          .from("mindprint_vault")
          .select("state")
          .eq("id", user)
          .maybeSingle();
        if (loadErr) {
          return Response.json({ error: "Could not load vault." }, { status: 500 });
        }

        const currentState = hydrateSavedState(remote?.state ?? null);
        const pages =
          "pages" in d
            ? d.pages
            : [
                {
                  url: d.source.url ?? "https://www.linkedin.com",
                  title: d.source.title ?? d.subject.name,
                  text: d.content,
                  type: d.source.type,
                  observationType: "user_provided" as const,
                  capturedAt: d.source.capturedAt,
                },
              ];

        const ingested = await ingestScrapedSourcesIntoState(currentState, {
          mindprintId: d.mindprintId,
          subject: {
            name: d.subject.name,
            company: d.subject.company,
            role: d.subject.role,
            headline: d.subject.headline,
            linkedinUrl: d.subject.profileUrl,
          },
          pages,
          requireCorroboration: d.requireCorroboration ?? ("pages" in d),
        });

        const currentRaw = asState(remote?.state);
        const incomingRaw = asState(ingested.state);
        const safeState =
          currentRaw && incomingRaw
            ? { ...incomingRaw, shares: preserveServerViews(shares(incomingRaw), shares(currentRaw)) }
            : ingested.state;

        const { error: saveErr } = await supabaseAdmin.from("mindprint_vault").upsert({
          id: user,
          state: safeState as never,
          updated_at: new Date().toISOString(),
        });
        if (saveErr) {
          return Response.json({ error: "Could not persist to vault." }, { status: 500 });
        }

        return Response.json(
          {
            status: "accepted",
            persisted: true,
            mindprintId: ingested.mindprint.id,
            addedSources: ingested.addedSources,
            refreshedSources: ingested.refreshedSources,
            rejectedUrls: ingested.rejectedUrls,
            reviewUrls: ingested.reviewUrls,
            evidenceCount: ingested.mindprint.evidence.length,
            readiness: ingested.readiness,
            subject: ingested.mindprint.subject,
          },
          { status: 202 },
        );
      },
    },
  },
});
