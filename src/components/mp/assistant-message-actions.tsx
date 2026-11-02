import { useState } from "react";
import { Check, Copy, Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { downloadAssistantPdf, downloadAssistantTxt } from "@/lib/mindprint/assistant-message-export";

/** Compact actions for a single complete or in-progress assistant reply. */
export function AssistantMessageActions({ text, messageId, label, disabled = false }: {
  text: string; messageId: string; label: string; disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  if (!text.trim()) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Response copied");
    } catch {
      toast.error("Could not copy automatically. Select and copy the response text.");
    }
  };
  const download = (kind: "txt" | "pdf") => {
    try {
      if (kind === "txt") downloadAssistantTxt(text, label, messageId);
      else downloadAssistantPdf(text, label, messageId);
      toast.success(kind === "pdf" ? "PDF download started" : "TXT download started");
    } catch {
      toast.error("Download failed. Try copying the response instead.");
    }
  };
  return <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2 text-[11px]"
    data-testid="assistant-response-actions" aria-label="Save this assistant response">
    <button type="button" disabled={disabled} onClick={() => { void copy(); }}
      className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line px-2.5 py-1.5 text-fg-muted hover:border-amber hover:text-amber disabled:opacity-50"
      aria-label="Copy this response">
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}
    </button>
    <button type="button" disabled={disabled} onClick={() => download("txt")}
      className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line px-2.5 py-1.5 text-fg-muted hover:border-amber hover:text-amber disabled:opacity-50"
      aria-label="Download this response as TXT">
      <Download className="size-3.5" />TXT
    </button>
    <button type="button" disabled={disabled} onClick={() => download("pdf")}
      className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line px-2.5 py-1.5 text-fg-muted hover:border-amber hover:text-amber disabled:opacity-50"
      aria-label="Download this response as PDF">
      <FileText className="size-3.5" />PDF
    </button>
  </div>;
}
