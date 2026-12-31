import { createFileRoute } from "@tanstack/react-router";
import { researchScanPreflight, withResearchScanCors } from "@/lib/mindprint/public-scan-cors";
import {
  publicScan, publicBrainRegistration, startCheckout, handleStripeWebhook,
  purchaseStatus, getPaidReport, publicCheckoutConfiguration, signalCaptureConfiguration, failure,
} from "@/lib/mindprint/public-funnel.server";

/**
 * Public funnel dispatch:
 * POST /api/public/mindprint?action=scan
 * POST /api/public/mindprint?action=checkout
 * POST /api/public/mindprint?action=webhook (Stripe, signed)
 * GET  /api/public/mindprint?action=config
 * GET  /api/public/mindprint?action=status&session_id=...
 * GET  /api/public/mindprint?action=report&id=...&token=...
 */
export const Route = createFileRoute("/api/public/mindprint")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const action = new URL(request.url).searchParams.get("action");
        if (action === "config") return publicCheckoutConfiguration();
        if (action === "signal-config") return signalCaptureConfiguration();
        if (action === "status") return purchaseStatus(request);
        if (action === "report") return getPaidReport(request);
        return failure("Route not found.", 404);
      },
      OPTIONS: ({ request }) => researchScanPreflight(request),
      POST: async ({ request }) => {
        const action = new URL(request.url).searchParams.get("action");
        if (action === "scan") return withResearchScanCors(request, await publicScan(request));
        if (action === "brain-registration") return publicBrainRegistration(request);
        if (action === "checkout") return startCheckout(request);
        if (action === "webhook") return handleStripeWebhook(request);
        return failure("Route not found.", 404);
      },
    },
  },
});
