import { RESUME_STUDIO_LIMITS as LIMITS } from "./resume-studio";

export interface ResumeReadResult { name: string; text: string; pageCount: number; images: string[]; warning: string; }
const supported = /\.(pdf|docx|txt|md)$/i;

/** Only client-side extraction. No raw documents are uploaded to a public bucket. */
export async function readResumeFile(file: File, renderImages = false): Promise<ResumeReadResult> {
  if (!supported.test(file.name)) throw new Error("Use PDF, Word (.docx), TXT or Markdown.");
  if (!file.size || file.size > LIMITS.maxFileBytes) throw new Error("Document must be smaller than 10 MB.");
  if (/\.pdf$/i.test(file.name)) return readPdfResume(file, renderImages);
  if (/\.docx$/i.test(file.name)) {
    const text = await readDocx(file);
    return { name: file.name, text: text.slice(0, LIMITS.maxCharacters), pageCount: 1, images: [],
      warning: text.length > LIMITS.maxCharacters ? "Only the first 24,000 characters were imported." : "" };
  }
  const text = (await file.text()).replace(/\r\n?/g, "\n").trim();
  if (!text) throw new Error("This file has no text.");
  return { name: file.name, text: text.slice(0, LIMITS.maxCharacters), pageCount: 1, images: [],
    warning: text.length > LIMITS.maxCharacters ? "Only the first 24,000 characters were imported." : "" };
}

async function readPdfResume(file: File, renderImages: boolean): Promise<ResumeReadResult> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  try {
    const doc = await task.promise;
    const images: string[] = [];
    let text = "";
    const n = Math.min(doc.numPages, LIMITS.maxPages);
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const items = (await page.getTextContent()).items;
      const pageText = items.map(item => "str" in item ? item.str : "").join(" ").trim();
      if (pageText) text += "\n[Page " + i + "]\n" + pageText;
      if (renderImages || !pageText) {
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(1.9, 1300 / Math.max(base.width, base.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("PDF rendering is unsupported on this device.");
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        images.push(canvas.toDataURL("image/jpeg", 0.76));
        canvas.width = canvas.height = 0;
      } else images.push("");
      page.cleanup();
    }
    const warning = doc.numPages > n ? "Only the first 12 pages were imported." : "";
    return { name: file.name, text: text.slice(0, LIMITS.maxCharacters), pageCount: n, images, warning };
  } finally {
    await task.destroy();
  }
}

/** Minimal OOXML text reader. Rejects encrypted, malformed, or unsupported ZIP entries.
 * No executable macros, networking, external XML entities or dependencies. */
async function readDocx(file: File): Promise<string> {
  const data = new DataView(await file.arrayBuffer());
  const bytes = new Uint8Array(data.buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (data.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Invalid Word file.");
  const count = data.getUint16(eocd + 10, true);
  const offset = data.getUint32(eocd + 16, true);
  let p = offset;
  for (let i = 0; i < count && i < 3000; i++) {
    if (p + 46 > bytes.length || data.getUint32(p, true) !== 0x02014b50) break;
    const method = data.getUint16(p + 10, true);
    const flags = data.getUint16(p + 8, true);
    const compressed = data.getUint32(p + 20, true);
    const uncompressed = data.getUint32(p + 24, true);
    const nameLength = data.getUint16(p + 28, true);
    const extraLength = data.getUint16(p + 30, true);
    const commentLength = data.getUint16(p + 32, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    if (name === "word/document.xml") {
      if ((flags & 1) || uncompressed > 3_000_000 || compressed > 3_000_000) throw new Error("Word file is encrypted or too complex.");
      const local = data.getUint32(p + 42, true);
      if (local + 30 > bytes.length || data.getUint32(local, true) !== 0x04034b50) throw new Error("Invalid Word archive.");
      const start = local + 30 + data.getUint16(local + 26, true) + data.getUint16(local + 28, true);
      if (start + compressed > bytes.length) throw new Error("Truncated Word archive.");
      let xml: Uint8Array;
      if (method === 0) xml = bytes.slice(start, start + compressed);
      else if (method === 8) {
        const ds = new DecompressionStream("deflate-raw");
        const stream = new Blob([bytes.slice(start, start + compressed)]).stream().pipeThrough(ds);
        xml = new Uint8Array(await new Response(stream).arrayBuffer());
      } else throw new Error("Unsupported Word compression. Export to PDF.");
      if (xml.length > 3_000_000) throw new Error("Word document is too large.");
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(xml), "application/xml");
      if (doc.getElementsByTagName("parsererror").length) throw new Error("Malformed Word XML.");
      const out: string[] = [];
      const elements = doc.getElementsByTagName("*");
      for (let j = 0; j < elements.length; j++) {
        const el = elements[j];
        if (el.localName !== "p") continue;
        const text = [...el.getElementsByTagName("*")].filter(node => node.localName === "t").map(node => node.textContent ?? "").join("");
        if (text.trim()) out.push(text.trim());
      }
      const result = out.join("\n");
      if (!result) throw new Error("The Word document contains no extractable text.");
      return result;
    }
    p += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error("Word document.xml not found.");
}
