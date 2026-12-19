import { createFileRoute } from "@tanstack/react-router";
import { handleTrack } from "@/lib/mindprint/site-events.server";

export const Route = createFileRoute("/api/public/track")({
  server: { handlers: { POST: ({ request }) => handleTrack(request) } },
});
