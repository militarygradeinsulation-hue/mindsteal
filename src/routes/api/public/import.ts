import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { isArchivedDuplicate } from "@/lib/mindprint/archive";

// Import endpoint for the MINDPRINT browser extension.
// Accepts only content the user explicitly selected on a page they can view.
// Validates and normalizes; persistence is handled by the workspace store once a backend is connected.
const Payload = z.object({
  subject: z.object({ name: z.string().min(1).max(200), profileUrl: z.string().url().max(500).optional(), company: z.string().max(200).optional(), role: z.string().max(200).optional() }),
  source: z.object({ type: z.enum(["linkedin_manual", "linkedin_post", "article", "website", "x_post"]), url: z.string().url().max(1000).optional(), capturedAt: z.string().datetime() }),
  content: z.string().min(20).max(50000),
  userConsent: z.literal(true),
});

export const Route = createFileRoute("/api/public/import")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Archived duplicate: preserve the implementation below for reference, but accept no imports.
        if (isArchivedDuplicate()) return Response.json({ error: "This MINDPRINT copy is archived. Use the main project." }, { status: 410 });
        let body: unknown;
        try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        const parsed = Payload.safeParse(body);
        if (!parsed.success) return Response.json({ error: "Validation failed", issues: parsed.error.issues.map((i) => i.path.join(".") + ": " + i.message) }, { status: 422 });
        const d = parsed.data;
        return Response.json({
          status: "accepted",
          persisted: false,
          note: "Normalized only. Connect a workspace backend to persist imports.",
          document: { type: d.source.type, url: d.source.url, date: d.source.capturedAt.slice(0, 10), observationType: "user_provided", length: d.content.length },
          subject: d.subject,
        }, { status: 202 });
      },
    },
  },
});
