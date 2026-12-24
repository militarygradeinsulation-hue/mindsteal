import { createFileRoute } from "@tanstack/react-router";
import { handleRoomScan } from "@/lib/mindprint/room-scan.server";

/** The owner's control room finishes a queued scan order here. See room-scan.server.ts. */
export const Route = createFileRoute("/api/public/room-scan")({
  server: { handlers: { POST: ({ request }) => handleRoomScan(request) } },
});
