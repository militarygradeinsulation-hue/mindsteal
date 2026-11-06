import { normalizeGoldenText, type GoldenDraft } from "./golden-report";

export const MAX_PDF_PAGES = 500;
const MAX_CHARS_PER_PAGE = 8_000;
const MAX_EXTRACTION_MS = 240_000;

/** Browser-side PDF text extraction only. No external conversion provider, OCR or AI charges. */
export async function readGoldenReportPdf(file: File, onProgress?: (read: number, total: number) => void): Promise<GoldenDraft> {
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
  }, MAX_EXTRACTION_MS);
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error("This PDF exceeds the 500-page limit. Upload a shorter Golden Report.");
    }
    const pages: string[] = [];
    onProgress?.(0, document.numPages);
    for (let number = 1; number <= document.numPages; number++) {
      if (timedOut) throw new Error("PDF extraction timed out. Try a smaller report.");
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
      pages.push(text.slice(0, MAX_CHARS_PER_PAGE));
      if (number % 5 === 0 || number === document.numPages) onProgress?.(number, document.numPages);
      // Yield regularly so large PDFs do not freeze the profile UI.
      if (number % 8 === 0) await new Promise<void>(resolve => setTimeout(resolve, 0));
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
  if (pages.length <= 40) {
    try {
      const parsed = normalizeGoldenText(raw);
      if (parsed.findings.length > 0 || parsed.leaks.length > 0) return parsed;
      // A parsed cover summary alone is not enough for connection analysis.
    } catch { /* PDF page layout may contain no recognizable Markdown structure. */ }
  }
  const substantive = pages.map((page, index) => ({
    index,
    text: page.replace(/\s+/g, " ").trim(),
  })).filter(page => page.text.length >= 60);
  if (!substantive.length) throw new Error("The PDF does not contain usable Golden Report text.");
  // The synchronized vault stores at most 40 findings per report. Rather than
  // silently losing pages 41–500, represent the whole file in up to 40
  // consecutive page groups. Each group's literal excerpt is bounded to 2k.
  const groupSize = Math.max(1, Math.ceil(pages.length / 40));
  const findings = [];
  for (let index = 0; index < pages.length; index += groupSize) {
    const group = pages.slice(index, index + groupSize);
    const endPage = Math.min(pages.length, index + groupSize);
    const budgetPerPage = Math.max(80, Math.floor(1900 / group.length));
    const excerpt = group.map((text, offset) => {
      const snippet = text.replace(/\s+/g, " ").trim().slice(0, budgetPerPage);
      return snippet ? "[Page " + (index + offset + 1) + "] " + snippet : "";
    }).filter(Boolean).join(" ").slice(0, 2000);
    if (!excerpt) continue;
    findings.push({
      title: index + 1 === endPage ? "Page " + endPage + " source excerpt"
        : "Pages " + (index + 1) + "–" + endPage + " source excerpts",
      summary: excerpt,
      verified: false,
      evidence: [],
      recommendations: [],
    });
  }
  return {
    title: "Golden Report (PDF)",
    executiveSummary: substantive[0].text.slice(0, 2000),
    findings,
    leaks: [],
  };
}
