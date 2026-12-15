import { useEffect, useRef, useState } from "react";
import {
  introsCandidate,
  verifiedReviewRows,
  runReview,
  type Finding,
} from "@/lib/mindprint/review-run";
import {
  closeTrial,
  hypothesisKey,
  openTrial,
  trialScore,
} from "@/lib/mindprint/learning";
import type { Mindprint, EvidenceRecord } from "@/lib/mindprint/types";
import type { Inference } from "@/lib/mindprint/dossier";

export function InvestigationRun({ mp }: { mp: Mindprint }) {
  const [objective, setObjective] = useState("");
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [rows, setRows] = useState<EvidenceRecord[]>([]),
    [findings, setFindings] = useState<Finding[]>([]);
  const current = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      current.current?.abort();
      current.current = null;
    },
    [],
  );
  const preview = busy ? rows : verifiedReviewRows(mp, objective);
  async function start() {
    if (current.current || !objective.trim() || !preview.length) return;
    const c = new AbortController();
    current.current = c;
    setRows(preview);
    setFindings([]);
    setBusy(true);
    try {
      const results = await runReview(
        objective,
        preview,
        c.signal,
        async (input, signal) => {
          const response = await fetch("/api/mindprint-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mindprintId: mp.id, stagedReview: input }),
            signal,
          });
          if (!response.ok)
            throw Error(
              response.status === 401
                ? "Unlock the workspace and try again."
                : response.status === 409
                  ? "Save and synchronize this Mindprint before running the investigation. The selected passages must match the saved sources."
                  : "The AI service could not complete this stage. Previous findings remain below.",
            );
          return response.text();
        },
        (stage, items) => {
          setStatus(stage + " · " + items.length + " cited findings");
          setFindings(items);
        },
      );
      setStatus(
        "Review complete · " +
          results.length +
          " findings with matching quotes. " +
          (results.some((r) => r.stage === "Skeptic")
            ? ""
            : "No cited counterexample returned."),
      );
    } catch (error) {
      if (current.current === c)
        setStatus(
          c.signal.aborted
            ? "Review stopped."
            : error instanceof Error
              ? error.message
              : "Review interrupted.",
        );
    } finally {
      if (current.current === c) {
        current.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <details>
      <summary>Run a three stage investigation</summary>
      <p>
        Analyst → Skeptic → Strategist. Each step can use AI credits. Up to
        three requests. The service receives your question, the passages below
        and prior findings. Results stay on this page.
      </p>
      <textarea
        aria-label="Investigation question"
        maxLength={480}
        disabled={busy}
        value={objective}
        placeholder="What might delay the pilot and how could I test that?"
        onChange={(e) => {
          setObjective(e.target.value);
          setFindings([]);
          setStatus("");
        }}
      />
      <details>
        <summary>Review {preview.length} selected passages</summary>
        {preview.map((e, i) => (
          <blockquote key={i}>
            {e.rawExcerpt.slice(0, 650)}
            <footer>{e.sourceName}</footer>
          </blockquote>
        ))}
      </details>
      {busy ? (
        <button onClick={() => current.current?.abort()}>Stop review</button>
      ) : (
        <button disabled={!objective.trim() || !preview.length} onClick={start}>
          Run investigation
        </button>
      )}
      <p role="status">{status}</p>
      {!!findings.length && (
        <p>
          AI interpretations need review. A matching quote confirms the wording
          only.
        </p>
      )}
      {findings.map((f, i) => (
        <article key={i}>
          <small>{f.stage}</small>
          <p>{f.statement}</p>
          <blockquote>
            {f.quote}
            <footer>
              {rows[f.index].sourceName} · {rows[f.index].date?.slice(0, 10)}
            </footer>
          </blockquote>
          <b>{f.question}</b>
        </article>
      ))}
    </details>
  );
}

export function IntrosHandoff({ mp }: { mp: Mindprint }) {
  const [status, setStatus] = useState("");
  const candidate = introsCandidate(mp);
  if (!candidate) return null;
  const value = JSON.stringify([candidate], null, 2);
  return (
    <details>
      <summary>Ask Intros · Professional profile</summary>
      <p>
        Review these fields, then paste the block into the professional lookup
        for the matching CRM contact in Ask Intros. Confirm the match there
        before applying changes.
      </p>
      <textarea
        readOnly
        rows={8}
        aria-label="Ask Intros candidate"
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus("Copied. Nothing was sent.");
          } catch {
            setStatus("Select the text above and copy it manually.");
          }
        }}
      >
        Copy for Ask Intros
      </button>
      <p role="status">{status}</p>
    </details>
  );
}

export function ForecastPanel({
  mp,
  f,
  update,
}: {
  mp: Mindprint;
  f?: Inference;
  update: (fn: (m: Mindprint) => Mindprint) => void;
}) {
  const trials = mp.forecastTrials ?? [];
  const score = trialScore([mp]);
  const pending = trials.filter((t) => !t.closed);
  if (!trials.length && !f?.prediction?.trim()) return null;
  return (
    <article className="mp-trials">
      <small>PROSPECTIVE CHECKS</small>
      <p>
        Save the prediction before the meeting. Afterward, record what happened.
        These checks are scored separately from retrospective feedback.
      </p>
      {f?.prediction?.trim() &&
        Number.isFinite(f.probability) &&
        !pending.some((t) => t.key === hypothesisKey(f)) && (
          <button onClick={() => update((m) => openTrial(m, f))}>
            Lock selected prediction
          </button>
        )}
      {pending.map((t) => (
        <blockquote key={t.key}>
          <small>OPEN · {t.opened.slice(0, 10)}</small>
          {t.test}
          <nav>
            {(["confirmed", "refuted", "unclear"] as const).map((result) => (
              <button
                key={result}
                onClick={() =>
                  update((m) => closeTrial(m, t.key, t.opened, result))
                }
              >
                Mark {result}
              </button>
            ))}
          </nav>
        </blockquote>
      ))}
      {score.brier !== null && (
        <p>
          Brier score {score.brier.toFixed(3)} · {score.n} decided ·{" "}
          {score.unclear} unclear. Lower is better. Predicting even odds every
          time scores 0.250. These observations may not represent future
          meetings.
        </p>
      )}
      {trials.some((t) => t.closed) && (
        <details>
          <summary>Completed checks</summary>
          {trials
            .filter((t) => t.closed)
            .map((t) => (
              <blockquote key={t.key + t.opened}>
                {t.test}
                <footer>
                  {t.opened.slice(0, 10)} → {t.closed?.slice(0, 10)} ·{" "}
                  {t.result}
                </footer>
              </blockquote>
            ))}
        </details>
      )}
    </article>
  );
}
