import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const canonicalUrl = "https://id-preview--1d7ba555-82ba-4d67-8404-e85a2a699dfb.lovable.app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ARCHIVED — MINDPRINT Duplicate" },
      { name: "description", content: "This version has been consolidated into the main MINDPRINT Intelligence system." },
      { property: "og:title", content: "ARCHIVED — MINDPRINT Duplicate" },
      { property: "og:description", content: "This version has been consolidated into the main MINDPRINT Intelligence system." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ArchivedNotice,
});

function ArchivedNotice() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-line px-6 py-5 sm:px-10">
        <span className="font-mono text-sm font-semibold text-amber">MINDPRINT <span className="font-normal text-fg-dim">/ AETHERIS</span></span>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center px-6 py-24 sm:px-10">
        <div className="mb-6 border-l-2 border-amber pl-3 font-mono text-xs uppercase text-amber">Archived project</div>
        <h1 className="font-display text-4xl leading-tight text-foreground sm:text-6xl">MINDPRINT — Archived Duplicate</h1>
        <p className="mt-7 max-w-xl text-lg leading-relaxed text-fg-muted">This version has been consolidated into the main MINDPRINT Intelligence system.</p>
        <Button asChild size="lg" className="mt-10 h-12 px-6">
          <a href={canonicalUrl}>Open the main MINDPRINT app <ArrowUpRight aria-hidden="true" /></a>
        </Button>
      </main>
      <footer className="border-t border-line px-6 py-5 font-mono text-xs text-fg-dim sm:px-10">AETHERIS TECHNOLOGY</footer>
    </div>
  );
}
