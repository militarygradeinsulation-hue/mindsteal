import { assistantPdfBytes } from "./assistant-message-export";

/**
 * iOS installed PWAs often ignore window.print().
 * Generate a real PDF in memory with no server call or AI credits, and invoke
 * the system share sheet where supported (Save to Files / AirPrint).
 * This fallback is text-first. Browser printing remains the visual PDF option.
 */
export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches === true;
}

export function reportPrintUrl(href: string): string {
  const u = new URL(href);
  u.searchParams.set("print", "1");
  return u.toString();
}

export function reportTextFromElement(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("button, nav, script, style, svg, canvas, .no-print, .viz-no-print, [aria-hidden='true']").forEach(el => el.remove());
  const text = copy.innerText || copy.textContent || "";
  return text.replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
}

export function pdfFileName(name: string): string {
  const safe = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";
  return "mindprint-" + safe + ".pdf";
}

export function reportPdfFile(content: string, subject: string): File {
  const bytes = assistantPdfBytes(content, subject);
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], pdfFileName(subject), { type: "application/pdf" });
}

function triggerDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Return explicit outcome; do not report success before user chooses where to save. */
export async function saveReportPdf(content: string, subject: string): Promise<"shared" | "downloaded"> {
  const file = reportPdfFile(content, subject);
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: "MINDPRINT Report: " + subject });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      // Some installed iOS webviews expose share but fail for files. Fall back.
    }
  }
  triggerDownload(file);
  return "downloaded";
}
