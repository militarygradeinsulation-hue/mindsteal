import { createFileRoute } from "@tanstack/react-router";
import { handleGoldenReportScan } from "@/lib/mindprint/golden-report-scan.server";

export const Route = createFileRoute("/api/golden-report")({
  server: { handlers: { POST: ({ request }) => handleGoldenReportScan(request) } },
});
