import {
  COUNCIL_CONTEXT_LIMITS as LIMITS, contextFileName, contextFormat,
  validateCouncilContext, type CouncilContextFile,
} from "./council-context";

/** Lazy browser-only PDF import; no raw file upload or remote URL retrieval. */
async function readPdf(file: File, signal?: AbortSignal) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  if (signal?.aborted) throw new Error("Context upload cancelled.");
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const data = await file.arrayBuffer();
  if (signal?.aborted) throw new Error("Context upload cancelled.");
  if (!new TextDecoder().decode(data.slice(0, 1024)).includes("%PDF-")) throw new Error("This file is not a valid PDF.");
  // Text extraction only; do not initialize a viewer, scripting manager or PDF actions.
  const task = pdfjs.getDocument({ data });
  let interrupted = false;
  const cancel = () => { interrupted = true; void task.destroy().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 45_000);
  try {
    const document = await task.promise;
    const pageLimit = Math.min(document.numPages, LIMITS.pdfPages);
    let text = "";
    let pagesRead = 0;
    let emptyPages = 0;
    let characterLimit = false;
    for (let number = 1; number <= pageLimit; number++) {
      if (interrupted) throw new Error("PDF reading was cancelled or timed out. Try a smaller PDF.");
      const marker = `\n\n[Page ${number}]\n`;
      if (text.length + marker.length >= LIMITS.fileCharacters) { characterLimit = true; break; }
      const page = await document.getPage(number);
      const stream = page.streamTextContent().getReader();
      let pageText = "";
      let streamDone = false;
      try {
        while (true) {
          const chunk = await stream.read();
          if (chunk.done) { streamDone = true; break; }
          for (const item of chunk.value.items) {
            if (!("str" in item)) continue;
            const piece = item.str + (item.hasEOL ? "\n" : " ");
            const remaining = LIMITS.fileCharacters - text.length - marker.length - pageText.length;
            if (piece.length > remaining) {
              pageText += piece.slice(0, remaining);
              characterLimit = true;
              break;
            }
            pageText += piece;
          }
          if (characterLimit) break;
        }
      } finally {
        if (!streamDone) await stream.cancel().catch(() => {});
        stream.releaseLock();
        page.cleanup();
      }
      pagesRead = number;
      if (pageText.trim()) text += marker + pageText;
      else emptyPages++;
      if (characterLimit) break;
    }
    if (!text.trim()) throw new Error("No readable text found. This may be an image-only PDF. Export a text PDF or upload pasted text as TXT.");
    const partial = characterLimit || pagesRead < document.numPages || emptyPages > 0;
    const note = [
      `Text extracted from ${pagesRead} of ${document.numPages} pages. Images and visual layout are not analyzed.`,
      characterLimit ? "Only the first 24,000 characters are included." : "",
      emptyPages ? `${emptyPages} page(s) had no extractable text.` : "",
      pagesRead < document.numPages ? "Later pages are omitted." : "",
    ].filter(Boolean).join(" ");
    return { text: text.trim(), partial, note };
  } catch (error) {
    if (interrupted) throw new Error("PDF reading was cancelled or timed out. Try a smaller PDF.");
    if (error instanceof Error && error.name === "PasswordException") throw new Error("This PDF is password protected. Upload an unlocked copy.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    await task.destroy().catch(() => {});
  }
}

export async function readCouncilContextFile(file: File, signal?: AbortSignal): Promise<CouncilContextFile> {
  const format = contextFormat(file.name);
  if (!format) throw new Error("Unsupported file. Use PDF, TXT, MD, CSV or JSON. Export Word documents or spreadsheets to PDF, TXT or CSV first.");
  if (!file.size) throw new Error("This file is empty.");
  if (file.size > LIMITS.fileBytes) throw new Error("This file exceeds 10 MB. Upload a smaller file.");
  if (signal?.aborted) throw new Error("Context upload cancelled.");
  let extracted: { text: string; partial: boolean; note: string };
  if (format === "pdf") extracted = await readPdf(file, signal);
  else {
    const data = new Uint8Array(await file.arrayBuffer());
    const encoding = data[0] === 255 && data[1] === 254 ? "utf-16le" : data[0] === 254 && data[1] === 255 ? "utf-16be" : "utf-8";
    let text: string;
    try { text = new TextDecoder(encoding, { fatal: true }).decode(data).replace(/\r\n?/g, "\n").trim(); }
    catch { throw new Error("The file is not readable text. Export it as UTF-8 TXT or CSV."); }
    if (!text || /\u0000/.test(text)) throw new Error("The file has no readable text or contains binary data.");
    const partial = text.length > LIMITS.fileCharacters;
    extracted = {
      text: text.slice(0, LIMITS.fileCharacters), partial,
      note: partial ? "Only the first 24,000 characters are included. Use a smaller excerpt for the remaining content." : "Text supplied by the user; not independently verified.",
    };
  }
  if (signal?.aborted) throw new Error("Context upload cancelled.");
  const result: CouncilContextFile = {
    id: "ctx_" + crypto.randomUUID(), name: contextFileName(file.name), format, size: file.size, ...extracted,
  };
  return validateCouncilContext([result])[0];
}
