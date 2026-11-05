import { createFileRoute } from "@tanstack/react-router";
import { handleDetectiveEngage } from "@/lib/mindprint/detective-engage.server";
export const Route = createFileRoute("/api/detective-engage")({ server: { handlers: { POST: ({ request }) => handleDetectiveEngage(request) } } });
