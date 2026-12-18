import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { publicPageHead } from "@/lib/mindprint/public-seo";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Download, ExternalLink, FileText, Search } from "lucide-react";
import dry1 from "@/data/golden-stay-dry-roofing-1.json";
import dry2 from "@/data/golden-stay-dry-roofing-2.json";
import dry3 from "@/data/golden-stay-dry-roofing-3.json";
import dry4 from "@/data/golden-stay-dry-roofing-4.json";
import dry5 from "@/data/golden-stay-dry-roofing-5.json";
import degrandis from "@/data/golden-joe-degrandis.json";
import ciuni from "@/data/golden-joe-ciuni.json";
import hamida1 from "@/data/golden-hamida-architects-1.json";
import hamida2 from "@/data/golden-hamida-architects-2.json";
import hamida3 from "@/data/golden-hamida-architects-3.json";
import hamida4 from "@/data/golden-hamida-architects-4.json";
import hamida5 from "@/data/golden-hamida-architects-5.json";

type Page = { number: number; text: string };
type Example = { name: string; sector: string; annualExposure: string; pages: Page[] };
const examples: Record<string, Example> = {
  "stay-dry-roofing": {
    name: "Stay Dry Roofing", sector: "Roofing / Home Services", annualExposure: "$865,835–$1,862,291",
    pages: [...dry1.pages, ...dry2.pages].slice(0, 21),
  },
  "joe-degrandis": {
    name: "Degrandis Consulting", sector: "Professional Services", annualExposure: "$378,065–$469,306",
    pages: degrandis.pages,
  },
  "joe-ciuni": {
    name: "GPD Group", sector: "Architecture / Engineering", annualExposure: "$333,101–$437,080",
    pages: ciuni.pages,
  },
  "hamida-architects": {
    name: "Hamida Architects", sector: "Architecture / Design", annualExposure: "$217,651–$353,599",
    pages: [...hamida1.pages, ...hamida2.pages, ...hamida3.pages, ...hamida4.pages, ...hamida5.pages],
  },
};
export const Route = createFileRoute("/golden-preview/$slug")({
  loader: ({ params }) => {
    if (!Object.prototype.hasOwnProperty.call(examples, params.slug)) throw notFound();
  },
  head: ({ params }) => {
    if (!Object.prototype.hasOwnProperty.call(examples, params.slug)) {
      return { meta: [{ title: "Report example not found | Mindprint" }, { name: "robots", content: "noindex, nofollow" }] };
    }
    const report = examples[params.slug];
    return publicPageHead(
      "/golden-preview/" + params.slug,
      report.name + " | Golden Report Business Forensics Example",
      "Explore the Aetheris Golden Report example for " + report.name + " (" + report.sector + "). Public-site business research; modeled exposure is not a verified loss.",
      { type: "article", image: "/golden-reports/" + params.slug + "-cover.jpg", imageAlt: "Golden Report cover for " + report.name },
    );
  },
  component: GoldenPreview,
});
function GoldenPreview() {
  const { slug } = Route.useParams();
  const report = examples[slug];
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [pdfAvailable, setPdfAvailable] = useState(false);
  const [mode, setMode] = useState<"pdf" | "text">("pdf");
  const originalPdfUrl = report ? "/golden-reports/" + slug + ".pdf" : "";
  useEffect(() => {
    let cancelled = false;
    setPdfAvailable(false);
    setMode("pdf");
    if (!report) return;
    // SPA hosts may answer missing assets with index.html and HTTP 200.
    // Verify the actual PDF content type before presenting the original.
    fetch(originalPdfUrl, { method: "HEAD" })
      .then(response => {
        if (cancelled) return;
        const isPdf = response.ok && (response.headers.get("content-type") || "").toLowerCase().includes("application/pdf");
        setPdfAvailable(isPdf);
        if (!isPdf) setMode("text");
      })
      .catch(() => { if (!cancelled) setMode("text"); });
    return () => { cancelled = true; };
  }, [slug, originalPdfUrl, report]);
  if (!report) {
    return <main className="min-h-screen bg-[#080a10] p-6 text-white">
      <h1 className="text-2xl font-semibold">Report example not found</h1>
      <Link to="/" className="mt-4 inline-block text-[#e6ad86] underline">Back to Mindprint examples</Link>
    </main>;
  }
  const currentPage = Math.max(1, Math.min(report.pages.length, page));
  const current = report.pages[currentPage - 1];
  const matches = search.trim().length >= 3
    ? report.pages.filter(p => p.text.toLowerCase().includes(search.toLowerCase().trim())) : [];
  const go = (number: number) => {
    setPage(Math.max(1, Math.min(report.pages.length, number)));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return <div className="min-h-screen bg-[#080a10] text-white">
    <header className="sticky top-0 z-30 border-b border-[#d39266]/40 bg-[#0c1018]/95 px-4 py-3 backdrop-blur-md sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <Link to="/" hash="public-examples-heading" className="inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-[#e6ad86] underline underline-offset-4"><ArrowLeft size={16} /> All examples</Link>
        <div className="font-mono text-[10px] uppercase tracking-[.14em] text-white/60">Aetheris / Golden Report</div>
        <span className="rounded-full border border-[#d39266]/50 px-3 py-1 font-mono text-xs text-[#e6ad86]">{mode === "pdf" && pdfAvailable ? "ORIGINAL PDF" : "TEXT PREVIEW"}</span>
      </div>
    </header>
    <main className="mx-auto max-w-5xl px-4 pb-14 pt-8 sm:px-6">
      <div className="mb-7 border-b border-white/15 pb-7">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[.13em] text-[#e6ad86]"><BookOpen size={17}/> Business Forensics / Report Example</div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{report.name}</h1>
        <p className="mt-3 text-sm text-white/70">{report.sector} · {slug === "stay-dry-roofing" ? 21 : report.pages.length} original PDF pages</p>
        <p className="mt-4 text-sm font-semibold text-[#e6ad86]">Report's modeled annual exposure: {report.annualExposure}</p>
        <p className="mt-2 max-w-3xl text-xs leading-6 text-white/60">Original PDF files retain all pages, design, graphics and charts once the source asset is hosted. If the original is unavailable, the existing extracted-text preview remains accessible. Financial exposure is modeled, not verified.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {pdfAvailable && <a href={originalPdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#d39266] px-4 text-sm font-bold text-black"><ExternalLink size={16}/> Open original PDF</a>}
          {pdfAvailable && <a href={originalPdfUrl} download={slug + ".pdf"} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#d39266]/50 px-4 text-sm font-semibold"><Download size={16}/> Download PDF</a>}
          {pdfAvailable && <button type="button" onClick={() => setMode(mode === "pdf" ? "text" : "pdf")} className="min-h-11 rounded-lg border border-[#d39266]/50 px-4 text-sm font-semibold">{mode === "pdf" ? "Text-only view" : "Original PDF view"}</button>}
        </div>
        {!pdfAvailable && <p role="status" className="mt-3 text-xs text-[#e6ad86]">Original PDF is not hosted at this address yet. Showing the extracted-text preview rather than a broken PDF link.</p>}
      </div>
      {mode === "pdf" && pdfAvailable ? <div className="overflow-hidden rounded-xl border border-[#d39266]/40 bg-[#101319]">
        <iframe src={originalPdfUrl + "#toolbar=1"} title={report.name + " original Golden Report PDF"} className="h-[78vh] min-h-[560px] w-full bg-white" />
        <p className="p-3 text-xs text-white/60">If the embedded PDF is not supported on your device, use “Open original PDF” above.</p>
      </div> : <>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-white/70 sm:max-w-sm">
          Find text in the report
          <span className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#121720] px-3"><Search size={16} className="text-[#e6ad86]"/><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search terms or findings" className="min-h-11 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/40"/></span>
        </label>
        <label className="flex flex-col gap-1 text-xs text-white/70">
          Jump to page
          <select className="min-h-11 max-w-[160px] rounded-lg border border-white/25 bg-[#121720] px-3 text-sm text-white" value={currentPage} onChange={e => go(Number(e.target.value))}>
            {report.pages.map(p => <option key={p.number} value={p.number}>Page {p.number}</option>)}
          </select>
        </label>
      </div>
      {search.trim().length >= 3 && <div className="mb-5 rounded-xl border border-[#d39266]/35 bg-[#d39266]/5 p-4" aria-live="polite">
        <p className="text-xs font-semibold text-white/85">{matches.length} page{matches.length === 1 ? "" : "s"} containing “{search.trim()}”</p>
        <div className="mt-3 flex max-h-44 flex-wrap gap-2 overflow-auto">
          {matches.map(match => <button type="button" key={match.number} onClick={() => go(match.number)} className="min-h-10 rounded-lg border border-[#d39266]/50 px-3 py-2 text-xs text-[#e6ad86] hover:bg-[#d39266]/15">Page {match.number}</button>)}
        </div>
      </div>}
      <article aria-label={"Golden Report page " + currentPage} className="min-w-0 overflow-hidden rounded-xl border border-[#d39266]/35 bg-[#11151e] shadow-[0_18px_50px_rgba(0,0,0,.4)]">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-7">
          <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#e6ad86]"><FileText size={15}/> Source page {currentPage}</span>
          <span className="text-xs text-white/50">Extracted text</span>
        </div>
        <div className="px-4 py-6 sm:px-8 sm:py-10">
          <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-white/85 sm:text-base sm:leading-8">{current?.text || "No readable text was extracted from this page."}</pre>
        </div>
      </article>
      <nav aria-label="Report page navigation" className="mt-6 flex items-center justify-between gap-3">
        <button type="button" disabled={currentPage === 1} onClick={() => go(currentPage - 1)} className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d39266]/50 px-4 text-sm text-white disabled:opacity-30"><ArrowLeft size={16}/> Previous</button>
        <span className="font-mono text-xs text-white/65">{currentPage} / {report.pages.length}</span>
        <button type="button" disabled={currentPage === report.pages.length} onClick={() => go(currentPage + 1)} className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d39266]/50 px-4 text-sm text-white disabled:opacity-30">Next <ArrowRight size={16}/></button>
      </nav>
      </>}
    </main>
  </div>;
}
