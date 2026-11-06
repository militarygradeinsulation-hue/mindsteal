import { normalizeGoldenText, type GoldenDraft } from "./golden-report";

const MAX_PDF_PAGES = 60;
const MAX_TEXT_CHARS = 160_000;

/** Browser-side PDF text extraction only. No external conversion provider, OCR or AI charges. */
export async function readGoldenReportPdf(file: File): Promise<GoldenDraft> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const bytes = await file.arrayBuffer();
  if (!new TextDecoder().decode(bytes.slice(0, 16)).includes("%PDF-")) {
    throw new Error("This file is not a valid PDF.");
  }
  const task = pdfjs.getDocument({ data: bytes });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void task.destroy().catch(() => {});
  }, 45_000);
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error("This PDF exceeds the 60-page limit. Upload a shorter Golden Report.");
    }
    const pages: string[] = [];
    let used = 0;
    for (let number = 1; number <= document.numPages; number++) {
      if (timedOut) throw new Error("PDF extraction timed out. Try a smaller report.");
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
      used += text.length;
      if (used > MAX_TEXT_CHARS) throw new Error("This PDF contains too much text. Upload a shorter Golden Report.");
      pages.push(text);
    }
    if (pages.join("").trim().length < 80) {
      throw new Error("No selectable text was found in this PDF. Image-only/scanned PDFs need OCR before uploading.");
    }
    return normalizeGoldenPdfPages(pages);
  } finally {
    clearTimeout(timeout);
    await task.destroy().catch(() => {});
  }
}

/**
 * Keep source excerpts literal. Most exported Golden PDFs have page layout text
 * instead of Markdown headings, so the generic text parser needs a fallback.
 * Page extracts are research leads, never verified claims or dollar estimates.
 */
export function normalizeGoldenPdfPages(pages: string[]): GoldenDraft {
  const raw = pages.join("\n\n");
  try {
    const parsed = normalizeGoldenText(raw);
    if (parsed.findings.length > 0 || parsed.leaks.length > 0) return parsed;
    // A parsed cover summary alone is not enough for connection analysis.
  } catch { /* PDF page layout may contain no recognizable Markdown structure. */ }
  const substantive = pages.map((page, index) => ({
    index,
    text: page.replace(/\s+/g, " ").trim(),
  })).filter(page => page.text.length >= 60);
  if (!substantive.length) throw new Error("The PDF does not contain usable Golden Report text.");
  const findings = substantive.slice(0, 40).map(page => ({
    title: "Page " + (page.index + 1) + " source excerpt",
    summary: page.text.slice(0, 2000),
    verified: false,
    evidence: [],
    recommendations: [],
  }));
  return {
    title: "Golden Report (PDF)",
    executiveSummary: substantive[0].text.slice(0, 2000),
    findings,
    leaks: [],
  };
}
