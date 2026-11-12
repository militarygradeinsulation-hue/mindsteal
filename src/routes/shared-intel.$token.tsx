import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { registerSharedReportView, suppressSharedReportOwnView } from "@/lib/mindprint/report-view-notifications.functions";
import type { ReportFormat } from "@/lib/mindprint/reports";
import { readSharedIntelReport } from "@/lib/mindprint/report-share.functions";
import { permanentHomepageExampleSlug } from "@/lib/mindprint/homepage-showcase";
import { SharedIntelReport } from "./reports.$id";

/**
 * A standalone capability URL. Never mount the AppShell or run the unlock
 * flow. Resolve ONLY the Intel Report approved by its owner and return a
 * neutral missing/expired state on every authorization failure.
 */
export const Route = createFileRoute("/shared-intel/$token")({
  loader: async ({ params }) => {
    // Preserve the actual owner-approved report while it exists. Never restore
    // a revoked/deleted private report from public data or bypass vault checks.
    try {
      const original = await readSharedIntelReport({ data: { token: params.token } });
      if (original) return original;
    } catch { /* Missing vault, provider failure, or invalid share. */ }
    // Only the four explicitly featured historical links have a public
    // canonical example. Everything else retains the unavailable state.
    const publicSlug = permanentHomepageExampleSlug(params.token);
    if (publicSlug) {
      throw redirect({ to: "/examples/$slug", params: { slug: publicSlug }, replace: true });
    }
    return null;
  },
  head: () => ({
    meta: [
      { title: "Shared Intel Report | MINDPRINT" },
      { name: "description", content: "Read an approved shared MINDPRINT report in Quick, Full and Intel views without a workspace login." },
      { name: "robots", content: "noindex, nofollow, noarchive, nosnippet" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Shared MINDPRINT Intel Report" },
      { property: "og:description", content: "Private, read-only professional intelligence report." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Shared,
});

function Shared() {
  const data = Route.useLoaderData();
  const [format, setFormat] = useState<ReportFormat>("intel");
  const { token } = Route.useParams();
  const isFeaturedPublicExample = Boolean(permanentHomepageExampleSlug(token));
  const businessLeaksHome = "https://every-business-leaks.lovable.app/";
  const [ownerMarked, setOwnerMarked] = useState(false);
  const ownerMarkedRef = useRef(false);
  const tapState = useRef({ count: 0, last: 0 });
  const viewSession = () => {
    const storageKey = "mindprint:report-view:" + token.slice(-20);
    let visitorSession = "";
    try {
      visitorSession = window.sessionStorage.getItem(storageKey) ?? "";
      if (!visitorSession) {
        visitorSession = window.crypto.randomUUID().replace(/-/g, "");
        window.sessionStorage.setItem(storageKey, visitorSession);
      }
    } catch { visitorSession = window.crypto.randomUUID().replace(/-/g, ""); }
    return visitorSession;
  };
  const markOwnView = () => {
    const now = Date.now();
    const old = tapState.current;
    tapState.current = { count: now - old.last <= 2500 ? old.count + 1 : 1, last: now };
    if (tapState.current.count < 3 || ownerMarkedRef.current) return;
    ownerMarkedRef.current = true;
    setOwnerMarked(true);
    try { window.sessionStorage.setItem("mindprint:own-view:" + token.slice(-20), "1"); } catch { /* Browser storage can be unavailable. */ }
    // Retract only the current anonymous browser session, never another person's view.
    void suppressSharedReportOwnView({ data: { token, visitorSession: viewSession() } }).catch(() => {});
  };
  useEffect(() => {
    if (!data || typeof window === "undefined") return;
    const markKey = "mindprint:own-view:" + token.slice(-20);
    try {
      if (window.sessionStorage.getItem(markKey) === "1") {
        ownerMarkedRef.current = true;
        setOwnerMarked(true);
      }
    } catch { /* Session storage is optional. */ }
    // Give the sender a chance to mark their own visit before recording it.
    // Authenticated owner views are excluded independently on the server.
    const timer = window.setTimeout(() => {
      if (ownerMarkedRef.current) return;
      try { if (window.sessionStorage.getItem(markKey) === "1") return; } catch { /* Continue. */ }
      void registerSharedReportView({ data: { token, visitorSession: viewSession() } }).catch(() => {});
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [data, token]);

  if (!data) return <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
    <div className="max-w-md border border-[#8b5026] p-8 text-center">
      <h1 className="text-2xl font-semibold">Report unavailable</h1>
      <p className="mt-3 text-sm text-white/70">This link has expired, was revoked, or is invalid. Request a new Intel Report link from the sender.</p>
    </div>
  </main>;
  return <div className="ms-shared-intel min-h-screen bg-black text-white">
    <div className="no-print border-b border-[#8b5026] bg-[#16100c] px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">Aetheris Technology · Business Forensics</div>
          <p className="mt-1 text-sm font-semibold text-white">What is your company losing through its people, processes, and systems?</p>
          <p className="mt-1 text-xs leading-relaxed text-white/70">I study how your company operates as one connected system, identify where value slips away, and show you how I would help recover it.</p>
        </div>
        <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer"
          aria-label="Discover how Aetheris Technology can help your company"
          className="inline-flex min-h-11 shrink-0 items-center justify-center border border-[#e1a16f] bg-[#e1a16f] px-4 py-3 text-center font-mono text-xs font-bold uppercase tracking-wide text-black hover:bg-[#f3be8e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          See how I can help your company ↗
        </a>
      </div>
    </div>
    <nav className="no-print sticky top-0 z-[70] flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#e1a16f] bg-[#111] px-3 py-3 shadow-lg sm:px-6" aria-label="Shared report views">
      <Button asChild variant="ghost" className="min-h-11 shrink-0 text-foreground">
        <Link to="/" preload={false}><ArrowLeft aria-hidden="true" />Back to homepage</Link>
      </Button>
      {isFeaturedPublicExample && (
        <a href={businessLeaksHome} aria-label="Back to Business Leaks website home" className="inline-flex min-h-11 items-center gap-2 border border-[#e1a16f] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#e1a16f] hover:bg-[#23180f]">
          <ArrowLeft size={16} aria-hidden="true" /> Back to Business Leaks Home
        </a>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Choose Quick, Full or Intel report">
        {(["quick", "full", "intel"] as const).map(view => <button key={view} type="button"
          aria-pressed={format === view} onClick={() => { setFormat(view); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          className={"min-h-10 border px-3 py-2 font-mono text-xs uppercase tracking-wider " +
            (format === view ? "border-[#e1a16f] bg-[#e1a16f] font-semibold text-black" : "border-[#8b5026] text-white")}>
          {view === "quick" ? "Quick Report" : view === "full" ? "Full Report" : "Intel Report"}
        </button>)}
      </div>
    </nav>
    <div className="no-print border-b border-[#5b3d29] px-4 py-2 text-xs text-white/65">
      Report-only access · Anonymous link openings are counted and shown to the sender · No Mindprint login required · This link includes the approved report only, never the owner's private questions or conversations
    </div>
    <SharedIntelReport report={data.report} mp={data.mp} format={format} onBrandTap={markOwnView} ownerMarked={ownerMarked} />

  </div>;
}
