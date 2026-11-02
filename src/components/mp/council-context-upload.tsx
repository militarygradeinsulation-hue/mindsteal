import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { COUNCIL_CONTEXT_ACCEPT, COUNCIL_CONTEXT_LIMITS as LIMITS, validateCouncilContext, type CouncilContextFile } from "@/lib/mindprint/council-context";
import { readCouncilContextFile } from "@/lib/mindprint/council-context-reader";

/** Room-local only. Raw files and extracted text are not persisted in the profile/vault. */
export function useCouncilContextFiles() {
  const [files, setFiles] = useState<CouncilContextFile[]>([]);
  const [reading, setReading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const filesRef = useRef<CouncilContextFile[]>([]);
  const readingRef = useRef(false);
  const active = useRef(true);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; controller.current?.abort(); };
  }, []);
  const replace = (next: CouncilContextFile[]) => { filesRef.current = next; setFiles(next); };
  const add = async (incoming: File[]) => {
    if (!incoming.length || readingRef.current) return;
    readingRef.current = true;
    setReading(true);
    setErrors([]);
    const abort = new AbortController();
    controller.current = abort;
    const accepted = [...filesRef.current];
    const failures: string[] = [];
    try {
      for (const file of incoming) {
        if (abort.signal.aborted) break;
        if (accepted.length >= LIMITS.files) { failures.push("Five files are already attached. Remove one before adding another."); break; }
        try {
          const parsed = await readCouncilContextFile(file, abort.signal);
          if (accepted.some(existing => existing.name === parsed.name && existing.size === parsed.size && existing.text === parsed.text)) {
            failures.push(`${parsed.name} is already attached.`);
            continue;
          }
          validateCouncilContext([...accepted, parsed]);
          accepted.push(parsed);
        } catch (error) {
          if (!abort.signal.aborted) failures.push(`${file.name.slice(0, 180)}: ${error instanceof Error ? error.message : "Could not read this file."}`);
        }
      }
      if (active.current && !abort.signal.aborted) {
        replace(accepted);
        setErrors(failures);
      }
    } finally {
      readingRef.current = false;
      if (active.current) setReading(false);
      if (controller.current === abort) controller.current = null;
    }
  };
  return {
    files, filesRef, reading, readingRef, errors, add,
    remove: (id: string) => { if (!readingRef.current) replace(filesRef.current.filter(file => file.id !== id)); },
    clear: () => { if (!readingRef.current) replace([]); },
    dismissErrors: () => setErrors([]),
    cancel: () => controller.current?.abort(),
  };
}

type ContextState = ReturnType<typeof useCouncilContextFiles>;

export function CouncilContextUpload({ context, disabled = false }: { context: ContextState; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const locked = disabled || context.reading;
  const preview = context.files.find(file => file.id === previewId);
  return <section className="min-w-0 space-y-1.5 pb-2" aria-label="Council context attachments" data-testid="council-context-upload">
    <input ref={input} type="file" accept={COUNCIL_CONTEXT_ACCEPT} multiple tabIndex={-1}
      disabled={locked} aria-label="Choose context files" className="sr-only"
      onChange={event => {
        const selected = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        setPreviewId(null);
        void context.add(selected);
      }} />
    <div className="flex min-w-0 items-center justify-between gap-2">
      <button type="button" disabled={locked || context.files.length >= LIMITS.files}
        onClick={() => input.current?.click()}
        className="flex min-h-10 shrink-0 items-center gap-2 border border-amber/40 px-3 text-xs text-amber hover:bg-amber/10 disabled:opacity-50">
        {context.reading ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
        {context.reading ? "Reading files..." : "Upload context"}
      </button>
      <span className="text-right text-[10px] leading-4 text-fg-muted" role="status" aria-live="polite">
        {context.files.length ? `${context.files.length}/5 files active for this chat` : "PDF, TXT, MD, CSV, JSON"}
      </span>
      {context.reading && <button type="button" onClick={context.cancel} className="min-h-10 text-xs text-amber">Cancel</button>}
    </div>
    {context.files.length > 0 && <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1" aria-label="Attached context files">
      {context.files.map(file => <div key={file.id} className="flex max-w-[240px] shrink-0 items-center border border-line bg-panel-2 text-xs">
        <button type="button" aria-expanded={previewId === file.id} onClick={() => setPreviewId(current => current === file.id ? null : file.id)}
          className="flex min-h-10 min-w-0 items-center gap-1.5 px-2 text-left text-fg-muted hover:text-amber" title={file.name}>
          <FileText className="size-3.5 shrink-0" /><span className="truncate">{file.name}</span>{file.partial && <span className="shrink-0 text-[10px] text-amber">Partial</span>}
        </button>
        <button type="button" disabled={locked} onClick={() => context.remove(file.id)} aria-label={`Remove context file ${file.name}`}
          className="flex size-10 shrink-0 items-center justify-center text-fg-muted hover:text-danger disabled:opacity-50"><X className="size-3.5" /></button>
      </div>)}
    </div>}
    {preview && <div className="max-h-[22dvh] space-y-2 overflow-y-auto overscroll-contain border border-line p-2 text-xs" aria-label={`Extracted context preview for ${preview.name}`}>
      <div className="flex items-start justify-between gap-2"><strong className="min-w-0 break-words text-foreground">{preview.name}</strong><button type="button" onClick={() => setPreviewId(null)} aria-label="Close context preview" className="shrink-0 p-1 text-amber"><X className="size-4" /></button></div>
      <p className="text-fg-muted">{preview.text.length.toLocaleString()} extracted characters. {preview.note}</p>
      <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-5 text-fg-muted">{preview.text.slice(0, 3000)}{preview.text.length > 3000 ? "\n[Preview shortened. All extracted characters are sent.]" : ""}</pre>
    </div>}
    {context.errors.length > 0 && <div role="alert" className="max-h-24 overflow-y-auto border border-danger/40 p-2 text-xs text-danger">
      <button type="button" onClick={context.dismissErrors} className="float-right p-1" aria-label="Dismiss upload errors"><X className="size-3.5" /></button>
      {context.errors.map((error, index) => <p key={index} className="pr-5">{error}</p>)}
    </div>}
    <details className="text-[10px] leading-4 text-fg-dim">
      <summary className="cursor-pointer">Upload limits & privacy{context.files.length ? " / Clear files" : ""}</summary>
      <div className="max-h-24 space-y-1 overflow-y-auto pt-1">
        <p>Up to 5 files, 10 MB each; 24,000 extracted characters per file and 60,000 total. PDFs include text only, from up to 80 pages. Partial extraction is marked.</p>
        <p>Extracted text is sent to the AI with each message while attached. Originals are not stored. Reattach after closing or reloading this chat. Removing a file stops future document context; earlier replies remain in normal chat history.</p>
        {context.files.length > 0 && <button type="button" disabled={locked} onClick={() => { context.clear(); setPreviewId(null); }} className="min-h-9 text-xs text-amber disabled:opacity-50">Clear all context files</button>}
      </div>
    </details>
  </section>;
}
