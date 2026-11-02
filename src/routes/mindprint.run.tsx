import { createFileRoute } from "@tanstack/react-router";
import { PublicMindprintEmbed } from "@/components/mp/public-mindprint-embed";

/**
 * Dedicated embeddable Mindprint runner. Reuses the existing public scan API,
 * quota rules and evidence-linked Quick Report, but omits site navigation,
 * marketing panels and outbound sales CTAs in the embedded experience.
 *
 * This is NOT a private saved Mindprint report ID resolver: that requires the
 * owner's authenticated workspace or a properly permissioned share link.
 */
export const Route = createFileRoute("/mindprint/run")({
  validateSearch: (search: Record<string, unknown>): { embed?: boolean; mode?: "url"; url?: string } => ({
    ...([true, "true", 1, "1"].includes(search["embed"] as never) ? { embed: true } : {}),
    ...(search["mode"] === "url" ? { mode: "url" as const } : {}),
    ...(typeof search["url"] === "string" && search["url"].length <= 500 ? { url: search["url"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Mindprint — Dedicated Quick Report Runner" },
      { name: "description", content: "Run a source-backed professional Mindprint Quick Report in a clean, embeddable view." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: MindprintRun,
});

function MindprintRun() {
  const { embed, mode, url } = Route.useSearch();
  // Prefilled profile links never start a scan without explicit visitor permission.
  return <PublicMindprintEmbed standalone={Boolean(embed)} initialMode={mode === "url" || url ? "url" : "paste"} initialUrl={url || ""} />;
}
