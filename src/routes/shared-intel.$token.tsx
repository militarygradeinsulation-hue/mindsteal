import { createFileRoute } from "@tanstack/react-router";
import { readSharedIntelReport } from "@/lib/mindprint/report-share.functions";
import { SharedIntelReport } from "./reports.$id";

/**
 * A standalone capability URL. Never mount the AppShell or run the unlock
 * flow. Resolve ONLY the Intel Report approved by its owner and return a
 * neutral missing/expired state on every authorization failure.
 */
export const Route = createFileRoute("/shared-intel/$token")({
  loader: async ({ params }) => {
    try { return await readSharedIntelReport({ data: { token: params.token } }); }
    catch { return null; }
  },
  head: () => ({
    meta: [
      { title: "Shared Intel Report | MINDPRINT" },
      { name: "robots", content: "noindex, nofollow, noarchive, nosnippet" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Shared MINDPRINT Intel Report" },
      { property: "og:description", content: "Private, read-only professional intelligence report." },
    ],
  }),
  component: Shared,
});

function Shared() {
  const data = Route.useLoaderData();
  if (!data) return <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
    <div className="max-w-md border border-[#8b5026] p-8 text-center">
      <h1 className="text-2xl font-semibold">Report unavailable</h1>
      <p className="mt-3 text-sm text-white/70">This link has expired, was revoked, or is invalid. Request a new Intel Report link from the sender.</p>
    </div>
  </main>;
  return <div referrerPolicy="no-referrer" className="ms-shared-intel"><SharedIntelReport report={data.report} mp={data.mp} /></div>;
}
