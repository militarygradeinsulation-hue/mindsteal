import { createFileRoute } from "@tanstack/react-router";
import { handleResumeStudio } from "@/lib/mindprint/resume-studio.server";

export const Route = createFileRoute("/api/resume-studio")({
  server: { handlers: { POST: ({ request }) => handleResumeStudio(request) } },
});
