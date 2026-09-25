import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getScan, startScan } from "@/lib/partner-scan.functions";

type Phase = "idle" | "starting" | "running" | "done" | "error";

export function ScanWidget() {
  const start = useServerFn(startScan);
  const poll = useServerFn(getScan);

  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [scanId, setScanId] = useState<string | null>(null);
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  useEffect(() => {
    if (phase !== "running" || !scanId) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await poll({ data: { id: scanId } });
        if (cancelled) return;
        if (typeof res.progress === "number") setProgress(res.progress);
        if (res.embed_url) setEmbedUrl(res.embed_url);
        if (res.report_url) setReportUrl(res.report_url);
        const status = res.status.toLowerCase();
        if (status === "complete" || status === "completed" || status === "done") {
          setProgress(100);
          setPhase("done");
          return;
        }
        if (status === "failed" || status === "error") {
          setPhase("error");
          setMessage("The scan could not be completed. Try again.");
          return;
        }
        timer.current = setTimeout(tick, 4000);
      } catch (err) {
        if (cancelled) return;
        setPhase("error");
        setMessage(err instanceof Error ? err.message : "Scan lookup failed.");
      }
    };

    timer.current = setTimeout(tick, 2500);
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [phase, scanId, poll]);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const url = String(form.get("url") ?? "").trim();
    if (!url) return;
    setPhase("starting");
    setMessage(null);
    setProgress(0);
    setEmbedUrl(null);
    setReportUrl(null);
    try {
      const res = await start({
        data: {
          url,
          company: String(form.get("company") ?? "").trim() || undefined,
          contact_name: String(form.get("contact_name") ?? "").trim() || undefined,
          contact_email: String(form.get("contact_email") ?? "").trim() || undefined,
        },
      });
      if (res.embed_url) setEmbedUrl(res.embed_url);
      if (res.report_url) setReportUrl(res.report_url);
      setScanId(res.scan_id);
      setPhase("running");
    } catch (err) {
      setPhase("error");
      setMessage(err instanceof Error ? err.message : "Could not start the scan.");
    }
  };

  const busy = phase === "starting" || phase === "running";

  return (
    <div className="scan-widget">
      <form className="scan-widget-form" onSubmit={onSubmit}>
        <label className="scan-field scan-field-wide">
          <span>Website URL</span>
          <input name="url" type="text" placeholder="yourbrain.technology" required />
        </label>
        <label className="scan-field">
          <span>Company</span>
          <input name="company" type="text" placeholder="Optional" />
        </label>
        <label className="scan-field">
          <span>Contact name</span>
          <input name="contact_name" type="text" placeholder="Optional" />
        </label>
        <label className="scan-field">
          <span>Contact email</span>
          <input name="contact_email" type="email" placeholder="Optional" />
        </label>
        <button className="btn btn-primary scan-widget-submit" type="submit" disabled={busy}>
          {busy ? "Scanning…" : "Run Golden Report"}
        </button>
      </form>

      {busy ? (
        <div className="scan-widget-status" role="status">
          <div className="scan-widget-track">
            <span className="scan-widget-fill" style={{ width: `${Math.max(progress, 4)}%` }} />
          </div>
          <span className="cmd-accent-label">
            {phase === "starting" ? "Initializing engine…" : `Analyzing — ${progress}%`}
          </span>
        </div>
      ) : null}

      {phase === "error" && message ? (
        <p className="scan-widget-error" role="alert">
          {message}
        </p>
      ) : null}

      {embedUrl && phase === "done" ? (
        <div className="scan-widget-embed">
          <iframe
            src={embedUrl}
            title="Golden Report"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      ) : null}

      {reportUrl && phase === "done" ? (
        <a className="cmd-panel-action" href={reportUrl} target="_blank" rel="noreferrer">
          Open full 14-chapter report →
        </a>
      ) : null}
    </div>
  );
}
