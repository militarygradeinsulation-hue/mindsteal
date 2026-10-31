import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, FileText, LockKeyhole } from "lucide-react";
import { ReportChatPanel } from "@/components/mp/report-assistant";

type Metadata = { subject: string; sourceCount: number; evidenceCount: number };
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern = /^[a-f0-9]{64}$/i;

export const Route = createFileRoute("/ask-report")({
  validateSearch: (query: Record<string, unknown>) => ({
    id: typeof query.id === "string" && idPattern.test(query.id) ? query.id : "",
    token: typeof query.token === "string" && tokenPattern.test(query.token) ? query.token : "",
  }),
  head: () => ({
    meta: [
      { title: "Ask This Report — Mindprint by Aetheris" },
      { name: "description", content: "Private, report-grounded questions and conditional scenario planning." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: PaidReportChat,
});

function PaidReportChat() {
  const { id, token } = Route.useSearch();
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setMetadata(null);
    setError("");
    if (!id || !token) {
      setLoading(false);
      setError("This report link is incomplete. Open Ask This Report from your original delivery email.");
      return;
    }
    setLoading(true);
    const params = new URLSearchParams({ scope: "paid", id, token });
    void fetch("/api/report-chat?" + params.toString(), { cache: "no-store", referrerPolicy: "no-referrer" })
      .then(async res => {
        const data = await res.json() as Metadata & { error?: string };
        if (!res.ok) throw new Error(data.error || "This report is not available.");
        if (active) setMetadata(data);
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "This report is not available."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, token]);
  const reportUrl = "/api/public/mindprint?action=report&id=" + encodeURIComponent(id) + "&token=" + encodeURIComponent(token);
  return <main className="min-h-screen bg-black px-3 py-5 text-white sm:px-6 sm:py-8">
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#71482e] pb-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#e2a277]">MINDPRINT SOFTWARE / AETHERIS</div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl">Ask This Report</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {metadata && <a href={reportUrl} rel="noreferrer" className="inline-flex items-center gap-2 border border-[#a16b47] px-3 py-2 font-mono text-xs uppercase text-[#f0c5a5] hover:bg-[#26180e]"><FileText size={14} />Open full report</a>}
          <a href="/" className="inline-flex items-center gap-2 border border-[#4c372a] px-3 py-2 font-mono text-xs uppercase text-white/80 hover:bg-[#20150e]"><ArrowLeft size={14} />Mindprint home</a>
        </div>
      </header>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="h-[min(760px,calc(100dvh-175px))] min-h-[480px] overflow-hidden border border-[#845436]">
          {loading ? <div className="p-6 text-sm text-white/70">Verifying your private report link…</div>
            : error ? <div className="space-y-3 p-6" role="alert">
              <h2 className="text-lg font-semibold text-[#e2a277]">Report access unavailable</h2>
              <p className="text-sm leading-6 text-white/80">{error}</p>
              <p className="text-xs text-white/60">Your report link is private and expires after the delivery period. If you purchased the report, use the link in your delivery email.</p>
            </div>
              : metadata && <ReportChatPanel scope="paid" reportId={id} token={token} subject={metadata.subject} />}
        </div>
        <aside className="h-fit space-y-4 border border-[#49352a] bg-[#100d0b] p-5">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#e2a277]"><LockKeyhole size={15} />Private report context</div>
          <p className="text-sm leading-6 text-white/80">This assistant answers from the purchased Mindprint report, not from unrelated profiles or other people's workspaces.</p>
          {metadata && <div className="grid grid-cols-2 gap-3 border-y border-[#483227] py-4 font-mono text-xs">
            <div><div className="text-white/60">Sources</div><div className="mt-1 text-lg text-white">{metadata.sourceCount}</div></div>
            <div><div className="text-white/60">Evidence signals</div><div className="mt-1 text-lg text-white">{metadata.evidenceCount}</div></div>
          </div>}
          <p className="text-xs leading-6 text-white/60">Business and life forecasting uses conditional scenarios, assumptions, and leading indicators. Professional profile data cannot predict personal events or diagnose psychology.</p>
          <p className="text-[10px] leading-5 text-white/50">Owned by Aetheris Technology. Do not share your private report link.</p>
        </aside>
      </div>
    </div>
  </main>;
}
