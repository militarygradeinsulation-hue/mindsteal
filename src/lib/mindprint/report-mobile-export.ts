/**
 * Portable, selectable-text PDF for installed iOS/Android Mindprint PWAs.
 * Keeps headings, paragraphs and evidence boundaries instead of concatenating
 * the entire report's DOM text into a wall of text. No AI or network call.
 */
export type ReportBlockKind = "title" | "heading" | "subheading" | "body" | "bullet" | "caption";
export interface ReportBlock { kind: ReportBlockKind; text: string }

export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches === true;
}
export function reportPrintUrl(href: string): string {
  const u = new URL(href); u.searchParams.set("print", "1"); return u.toString();
}
const skip = (el: Element) => {
  const name = el.tagName.toLowerCase();
  return ["button", "nav", "script", "style", "svg", "canvas", "input", "textarea", "select"].includes(name)
    || el.matches(".no-print, .viz-no-print, [aria-hidden='true'], [hidden]");
};
const tidy = (text: string) => text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

/** Preserve semantic boundaries in DOM order; do not use flat textContent. */
export function reportBlocksFromElement(root: HTMLElement): ReportBlock[] {
  const blocks: ReportBlock[] = [];
  let buffer = "";
  const flush = (kind: ReportBlockKind = "body") => {
    const text = tidy(buffer); buffer = "";
    if (!text) return;
    // Ignore repeated adjacent identical labels from nested decorative wrappers.
    if (blocks.length && blocks[blocks.length - 1].text === text && blocks[blocks.length - 1].kind === kind) return;
    blocks.push({ kind, text });
  };
  const visit = (node: Node) => {
    if (node.nodeType === 3) { buffer += node.nodeValue ?? ""; return; }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (skip(el)) return;
    const tag = el.tagName.toLowerCase();
    const heading: ReportBlockKind | null =
      tag === "h1" ? "title" : tag === "h2" ? "heading" :
      ["h3", "h4"].includes(tag) ? "subheading" : null;
    const listItem = tag === "li";
    const caption = tag === "figcaption" || tag === "small";
    const startsBlock = heading || ["p","li","blockquote","pre","div","section","article","tr","td","th","summary","figcaption","small"].includes(tag);
    if (startsBlock) flush();
    if (listItem) buffer += "- ";
    for (const child of Array.from(el.childNodes)) visit(child);
    if (heading) flush(heading);
    else if (listItem) flush("bullet");
    else if (caption) flush("caption");
    else if (startsBlock) flush();
    else if (["span","a","strong","em","b","i"].includes(tag) && buffer && !/\s$/.test(buffer)) buffer += " ";
  };
  visit(root); flush();
  return blocks.filter(b => b.text.length > 0).slice(0, 3000);
}
export function reportTextFromElement(root: HTMLElement): string {
  return reportBlocksFromElement(root).map(b => b.text).join("\n\n");
}
export function pdfFileName(name: string): string {
  const safe = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";
  return "mindprint-" + safe + ".pdf";
}
function ascii(str: string) {
  return str.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2022/g, "*")
    .replace(/\u2026/g, "...").replace(/\u00b7/g, "-")
    .replace(/\u00ae/g, "(R)").replace(/\u00a9/g, "(C)")
    .replace(/[^\x20-\x7E]/g, "?");
}
const literal = (s: string) => "(" + ascii(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") + ")";
function lines(text: string, size: number, width = 516): string[] {
  const maxChars = Math.max(28, Math.floor(width / (size * 0.53)));
  const out: string[] = [];
  let current = "";
  for (const word of ascii(tidy(text)).split(/\s+/)) {
    if (!word) continue;
    if (word.length > maxChars) {
      if (current) { out.push(current); current = ""; }
      for (let i = 0; i < word.length; i += maxChars) out.push(word.slice(i, i + maxChars));
      continue;
    }
    if (current && current.length + word.length + 1 > maxChars) { out.push(current); current = ""; }
    current = current ? current + " " + word : word;
  }
  if (current) out.push(current);
  return out;
}

/** Native text PDF: readable, paginated, selectable, no raster screenshot. */
export function reportPdfBytes(input: string | ReportBlock[], subject: string): Uint8Array {
  const blocks = typeof input === "string"
    ? input.split(/\n\s*\n/).map(text => ({ kind: "body" as const, text }))
    : input;
  const pages: string[][] = [[]];
  let y = 707;
  const newPage = () => { pages.push([]); y = 707; };
  const add = (command: string) => pages[pages.length - 1].push(command);
  const textAt = (txt: string, x: number, pos: number, size: number, bold: boolean, color = "0.12 0.13 0.16") => {
    add(color + " rg BT /" + (bold ? "F2" : "F1") + " " + size +
      " Tf 1 0 0 1 " + x + " " + pos + " Tm " + literal(txt) + " Tj ET");
  };
  for (const block of blocks) {
    const kind = block.kind;
    const size = kind === "title" ? 18 : kind === "heading" ? 14 : kind === "subheading" ? 11.5 : kind === "caption" ? 9 : 10.5;
    const step = kind === "title" ? 25 : kind === "heading" ? 20 : kind === "subheading" ? 16 : 15;
    const gap = kind === "heading" ? 13 : kind === "subheading" ? 7 : kind === "title" ? 12 : 8;
    const wrapped = lines(block.text, size);
    if (!wrapped.length) continue;
    // Keep section headings together with at least two subsequent lines.
    if (y < 78 + step * Math.min(wrapped.length + (kind === "heading" ? 2 : 0), 4)) newPage();
    y -= kind === "heading" ? 12 : 0;
    for (const line of wrapped) {
      if (y < 66) newPage();
      textAt(line, 48, y, size, ["title","heading","subheading"].includes(kind),
        kind === "heading" || kind === "subheading" ? "0.43 0.25 0.12" : "0.12 0.13 0.16");
      y -= step;
    }
    y -= gap;
  }
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  const ids: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    const pageId = objects.length + 1, streamId = pageId + 1;
    ids.push(pageId);
    const header = "0.43 0.25 0.12 rg BT /F2 10 Tf 1 0 0 1 48 751 Tm " +
      literal("MINDPRINT  /  " + subject.slice(0, 65)) + " Tj ET\n" +
      "0.72 0.72 0.72 RG 0.6 w 48 741 m 564 741 l S\n";
    const footer = "0.45 0.45 0.45 rg BT /F1 9 Tf 1 0 0 1 48 39 Tm " +
      literal("MINDPRINT | " + subject + "    /    " + (i + 1) + " of " + pages.length) + " Tj ET\n";
    const stream = header + pages[i].join("\n") + "\n" + footer;
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + streamId + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream");
  }
  objects[1] = "<< /Type /Pages /Kids [" + ids.map(id => id + " 0 R").join(" ") + "] /Count " + ids.length + " >>";
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj,i) => {
    offsets.push(pdf.length);
    pdf += (i + 1) + " 0 obj\n" + obj + "\nendobj\n";
  });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  offsets.slice(1).forEach(offset => { pdf += String(offset).padStart(10,"0") + " 00000 n \n"; });
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return new TextEncoder().encode(pdf);
}
export function reportPdfFile(content: string | ReportBlock[], subject: string): File {
  const bytes = reportPdfBytes(content, subject);
  const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
  return new File([buffer], pdfFileName(subject), { type: "application/pdf" });
}
function triggerDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export async function saveReportPdf(content: string | ReportBlock[], subject: string): Promise<"shared" | "downloaded"> {
  const file = reportPdfFile(content, subject);
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: "MINDPRINT Report: " + subject });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
    }
  }
  triggerDownload(file);
  return "downloaded";
}
