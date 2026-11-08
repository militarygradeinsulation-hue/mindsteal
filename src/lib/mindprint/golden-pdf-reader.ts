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
  // Native Aetheris PDFs use CHAPTER headings rather than Markdown. Extract
  // the actual named findings instead of turning every page into an anonymous
  // "Page 1 source excerpt". Do not interpret estimates as verified losses.
  const chapterText = pages.join("\n");
  const chapterMarker = /\\bCHAPTER\\s+0?([1-9]|1[0-9]|2[0-9])\\s*\\n/gi;
  const markers = [...chapterText.matchAll(chapterMarker)];
  const chapters = markers.slice(0, 40).flatMap((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < markers.length ? markers[index + 1].index! : chapterText.length;
    const raw = chapterText.slice(start, end).replace(/\\s+/g, " ").trim();
    const boundary = raw.search(/\\b(?:Chapter annual allocation|Category:|VERDICT|WHAT WE FOUND|WHY IT.S LEAKING|WHAT TO DO)\\b/i);
    const title = (boundary >= 0 ? raw.slice(0, boundary) : raw.slice(0, 100)).trim().slice(0, 100);
    const detail = raw.slice(Math.max(0, boundary)).trim();
    if (!title || title.length < 5 || !detail || /^(?:index|appendix|page\\s+\\d+)$/i.test(title)) return [];
    const foundAt = detail.search(/\\bWHAT WE FOUND\\b/i);
    const endFound = foundAt >= 0 ? detail.slice(foundAt + "WHAT WE FOUND".length).search(/\\b(?:WHY IT.S LEAKING|WHAT IT.S COSTING|WHAT TO DO|EVIDENCE|CHAPTER)\\b/i) : -1;
    const whatFound = foundAt >= 0
      ? detail.slice(foundAt + "WHAT WE FOUND".length, endFound < 0 ? undefined : foundAt + "WHAT WE FOUND".length + endFound)
      : "";
    const verdictMatch = detail.match(/\\bVERDICT\\s+([\\s\\S]*?)(?=\\bWHAT WE FOUND\\b|\\bWHY IT.S LEAKING\\b|$)/i);
    const summary = [verdictMatch?.[1] || "", whatFound].filter(Boolean).join(" ").replace(/\\s+/g, " ").trim().slice(0, 1900);
    const evidenceMatch = detail.match(/\\bEVIDENCE\\s+([\\s\\S]*?)(?=\\bCHAPTER\\b|$)/i);
    const evidence = evidenceMatch?.[1]
      ? [evidenceMatch[1].replace(/\\s+/g, " ").trim().slice(0, 230)].filter(Boolean)
      : [];
    return summary.length >= 35 ? [{
      title: title.replace(/^\\d+\\.\\s*/, "").trim(),
      summary,
      verified: false,
      evidence,
      recommendations: [],
    }] : [];
  });
  if (chapters.length >= 3) {
    return {
      title: "Golden Report (PDF)",
      executiveSummary: pages.slice(0, 6).join(" ").replace(/\\s+/g, " ").slice(0, 2000),
      findings: chapters,
      leaks: [],
    };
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
