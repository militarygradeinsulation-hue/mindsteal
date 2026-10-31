import { createFileRoute } from "@tanstack/react-router";
import { getReportChatMetadata, handleReportChat } from "@/lib/mindprint/report-chat.server";

/**
 * POST /api/report-chat - streaming Q&A, scoped to one vault or paid report.
 * GET /api/report-chat?scope=paid&id=...&token=... - private link validation.
 */
export const Route = createFileRoute("/api/report-chat")({
  server: {
    handlers: {
      GET: ({ request }) => getReportChatMetadata(request),
      POST: ({ request }) => handleReportChat(request),
    },
  },
});
