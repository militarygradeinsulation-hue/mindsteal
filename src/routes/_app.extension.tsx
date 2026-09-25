import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/mp/kit";

export const Route = createFileRoute("/_app/extension")({
  head: () => ({
    meta: [
      { title: "Browser Extension — MINDPRINT" },
      { name: "description", content: "Chrome extension placeholder and import endpoint specification." },
      { property: "og:title", content: "MINDPRINT Browser Extension" },
      { property: "og:description", content: "Capture selected, user-visible professional content into MINDPRINT." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ext,
});

const SPEC = `POST /api/public/import
Content-Type: application/json

{
  "subject":  { "name": "Jane Doe", "profileUrl": "https://…", "company": "…", "role": "…" },
  "source":   { "type": "linkedin_post", "url": "https://…", "capturedAt": "2026-09-25T12:00:00Z" },
  "content":  "Text the user explicitly selected…",
  "userConsent": true
}

202 Accepted  → { status: "accepted", document: {…}, subject: {…} }
422           → { error: "Validation failed", issues: [...] }`;

function Ext() {
  return (
    <div>
      <PageHeader eyebrow="Upgrade · Placeholder" title="MINDPRINT for Chrome" description="Capture only content you can see and explicitly select. No background scraping, no automated profile crawling." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="How it will work">
          <ol className="space-y-3 text-sm">
            {["Highlight posts or profile text you can already view.", "Click 'Send to MINDPRINT' and confirm the subject.", "Content arrives as user-provided evidence — never labeled as observed by a connector.", "Rescan the Mindprint to update the model."].map((s, i) => <li key={s} className="flex gap-3"><span className="font-mono text-amber">{i + 1}</span>{s}</li>)}
          </ol>
          <div className="mt-5 rounded-sm border border-dashed border-line-strong p-3 text-xs text-fg-muted">Status: extension in design. The import endpoint is live and validates payloads.</div>
        </Panel>
        <Panel title="Import endpoint spec"><pre className="overflow-x-auto rounded-sm bg-panel-2 p-4 font-mono text-[11px] leading-relaxed text-fg-muted">{SPEC}</pre></Panel>
      </div>
    </div>
  );
}
