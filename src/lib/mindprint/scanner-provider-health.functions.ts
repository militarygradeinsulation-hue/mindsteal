import { createServerFn } from "@tanstack/react-start";

/** Owner only; the run may use one Firecrawl credit and one Scrape.do request. */
export const scannerProviderHealth = createServerFn({ method: "POST" })
  .handler(async () => {
    const { getGateUser } = await import("../gate.server");
    if (await getGateUser() !== "owner") return { authorized: false as const };
    const { checkScannerConnections } = await import("./scanner-provider-health.server");
    return { authorized: true as const, ...(await checkScannerConnections()) };
  });
