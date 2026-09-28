import { createFileRoute } from "@tanstack/react-router";
import { handleReplyDraft } from "@/lib/mindprint/reply.server";

export const Route = createFileRoute("/api/reply-draft")({ server: { handlers: { POST: ({ request }) => handleReplyDraft(request) } } });
