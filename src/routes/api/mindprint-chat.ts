import { createFileRoute } from "@tanstack/react-router";
import { handleMindprintChat } from "@/lib/mindprint/chat.server";

export const Route = createFileRoute("/api/mindprint-chat")({ server: { handlers: { POST: ({ request }) => handleMindprintChat(request) } } });