import { createFileRoute } from "@tanstack/react-router";
import { Fingerprint } from "lucide-react";
import { PublicScanFunnel } from "@/components/mp/public-scan-funnel";

/**
 * Reuses the actual homepage self-scan. It is intentionally PUBLIC:
 * no unlock gate, access code, or separate private scanning UI.
 * Server-side evidence checks and intake protections remain in publicScan().
 */
export const Route = createFileRoute("/embed/mindprint")({
  head: () => ({
    meta: [
      { title: "Free LinkedIn Mindprint & Quick Mindmap — Aetheris" },
      { name: "description", content: "Scan a professional LinkedIn URL, view a quick evidence-based Mindprint and save it to Aetheris Mindprint." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: PublicHomepageEmbed,
});

function PublicHomepageEmbed() {
  return <main className="min-h-screen bg-[#080808] text-white">
    <div className="mx-auto max-w-[1240px]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#62422b] px-5 py-4">
        <div className="flex items-center gap-3">
          <Fingerprint size={25} className="text-[#e5ab7a]"/>
          <div>
            <div className="font-display text-xl font-bold uppercase tracking-tight">MINDPRINT</div>
            <div className="font-mono text-[9px] tracking-[.2em] text-[#dca47a]">BY AETHERIS TECHNOLOGY</div>
          </div>
        </div>
        <a href="https://mindsteal.lovable.app" target="_blank" rel="noopener noreferrer"
          className="font-mono text-[11px] uppercase tracking-wide text-[#dda47a] underline underline-offset-4">
          Explore full Mindprint
        </a>
      </header>
      <PublicScanFunnel />
      <footer className="border-t border-[#62422b] px-5 py-4 text-center font-mono text-[10px] text-white/60">
        Copyright © 2026 Mindprint Software. Owned by Aetheris Technology. All rights reserved.
      </footer>
    </div>
  </main>;
}
