/**
 * Browser-only, per-response exports. No server calls and no new dependencies.
 * TXT preserves the original Unicode response. PDF uses standard Helvetica and
 * replaces glyphs not representable in that built-in PDF font.
 */
export function assistantMessageText(parts: readonly { type: string; text?: string }[]) {
  return parts.filter(p => p.type === "text" && typeof p.text === "string")
    .map(p => p.text ?? "").join("").trim();
}

export function exportFileName(label: string, messageId: string, format: "txt" | "pdf") {
  const slug = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "mindprint";
  const id = messageId.replace(/[^a-zA-Z0-9_-]/g, "").slice(-14) || "response";
  return `mindprint-${slug}-${id}.${format}`;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Release the URL after the browser has had time to begin the download.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadAssistantTxt(text: string, label: string, id: string) {
  saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), exportFileName(label, id, "txt"));
}

function pdfSafeLine(line: string): string {
  return line
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2022/g, "*")
    .replace(/\u2026/g, "...").replace(/\t/g, "    ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function wrapPdfLines(text: string, max = 94): string[] {
  const result: string[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = pdfSafeLine(raw);
    if (!line) { result.push(""); continue; }
    while (line.length > max) {
      let cut = line.lastIndexOf(" ", max);
      if (cut < max / 3) cut = max;
      result.push(line.slice(0, cut));
      line = line.slice(cut).trimStart();
    }
    result.push(line);
  }
  return result;
}

const pdfLiteral = (value: string) => "(" + value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") + ")";

/** Generate a straightforward, paginated, downloadable PDF without external services. */
export function assistantPdfBytes(text: string, label: string): Uint8Array {
  const lines = wrapPdfLines(text);
  const pageLines = 53;
  const chunks: string[][] = [];
  for (let i = 0; i < lines.length; i += pageLines) chunks.push(lines.slice(i, i + pageLines));
  if (!chunks.length) chunks.push([]);
  const objects: string[] = ["", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const pageObjects: number[] = [];
  const title = pdfSafeLine("MINDPRINT | " + label).slice(0, 80);
  for (let i = 0; i < chunks.length; i++) {
    const pageId = objects.length + 1;
    const streamId = pageId + 1;
    pageObjects.push(pageId);
    const body: string[] = [
      "BT", "/F1 10 Tf", "13 TL", "48 748 Td",
      pdfLiteral(title) + " Tj", "0 -24 Td",
    ];
    for (const line of chunks[i]) body.push(pdfLiteral(line || " ") + " Tj", "T*");
    body.push("0 -12 Td", pdfLiteral(`Page ${i + 1} of ${chunks.length}`) + " Tj", "ET");
    const stream = body.join("\n") + "\n";
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`);
    objects.push(`<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}endstream`);
  }
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjects.map(id => id + " 0 R").join(" ")}] /Count ${pageObjects.length} >>`;
  let data = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(new TextEncoder().encode(data).length);
    data += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = new TextEncoder().encode(data).length;
  data += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) data += String(offset).padStart(10, "0") + " 00000 n \n";
  data += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(data);
}

export function downloadAssistantPdf(text: string, label: string, id: string) {
  const bytes = assistantPdfBytes(text, label);
  // Convert to a fresh ArrayBuffer for broad TypeScript DOM/Blob compatibility.
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  saveBlob(new Blob([buffer], { type: "application/pdf" }), exportFileName(label, id, "pdf"));
}
