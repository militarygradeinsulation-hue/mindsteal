import { createFileRoute } from "@tanstack/react-router";
import { handleSimulate } from "@/lib/mindprint/simulate.server";

export const Route = createFileRoute("/api/simulate")({ server: { handlers: { POST: ({ request }) => handleSimulate(request) } } });
