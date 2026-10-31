import { createFileRoute } from "@tanstack/react-router";
import { PublicMindprintEmbed } from "@/components/mp/public-mindprint-embed";

/**
 * Public, embeddable Quick Mindprint Report for external websites.
 * Reuses the same rate-limited public /api/public/mindprint scan as the main
 * storefront, never the owner's access-code gate or private vault functions.
 */
export const Route = createFileRoute("/embed/mindprint")({
  head: () => ({
    meta: [
      { title: "Quick Mindprint Report — Mindprint by Aetheris" },
      { name: "description", content: "Explore source-backed communication, thinking, decision-making, trust, priorities and leadership patterns. No workspace access code needed." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: PublicMindprintEmbed,
});
