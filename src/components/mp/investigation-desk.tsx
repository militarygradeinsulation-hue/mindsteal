import {InvestigationRun,IntrosHandoff,ForecastPanel} from "./review-tools";
import type {
  CompanyWorkspace,
  CompanyGoldenReport,
} from "@/lib/mindprint/types";
import { buildOrganizationalIntelligence } from "@/lib/mindprint/organizational-intelligence";
import { useMemo, useState } from "react";
import { buildModel, type Model } from "@/lib/mindprint/model";
import { factsOnlyMindprint } from "@/lib/mindprint/facts-only";
import {
  comparePeople,
  personContext,
} from "@/lib/mindprint/relationship-context";
import {
  differences,
  historyOf,
  investigate,
  investigationTab,
  mixedSignals,
} from "@/lib/mindprint/investigation";
import {
  hypothesisKey,
  withOutcome,
  withoutLastOutcome,
} from "@/lib/mindprint/learning";
import type {
  Mindprint,
  Relationship,
  EvidenceRecord,
} from "@/lib/mindprint/types";
import { reviewPrompt, reviewRoles } from "@/lib/mindprint/investigation";
import "./investigation-desk.css";

function Quote({
  text,
  source,
  url,
}: {
  text: string;
  source: string;
  url?: string;
}) {
  return (
    <blockquote>
      {text}
      <footer>
        {url && /^https?:\/\//i.test(url) ? (
          <a href={url} target="_blank" rel="noreferrer">
            {source} ↗
          </a>
        ) : (
          source
        )}
      </footer>
    </blockquote>
  );
}
function Proof({ rows }: { rows: EvidenceRecord[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <Quote
          key={i}
          text={r.rawExcerpt}
          source={[r.sourceName, r.date?.slice(0, 10), r.observationType]
            .filter(Boolean)
            .join(" · ")}
          url={r.sourceUrl}
        />
      ))}
    </>
  );
}
type Props = {
  mp: Mindprint;
  model: Model;
  people: Mindprint[];
  relationships: Relationship[];
  update: (fn: (m: Mindprint) => Mindprint) => void;
  rehearse: (question: string) => void;
  action: (name: "prep" | "golden-reports" | "evidence") => void;
  reports: number;
  workspace?: CompanyWorkspace;
  linked?: CompanyGoldenReport[];
  suggest: (prompt: string) => void;
};
const tabs = [
  "Signals",
  "Review",
  "Compare",
  "History",
  "Outcomes",
  "Organization",
];
export function InvestigationDesk({
  mp,
  model,
  people,
  relationships,
  update,
  rehearse,
  action,
  reports,
  workspace,
  linked = [],
  suggest,
}: Props) {
  const [role, setRole] = useState("Combined review");
  const [objective, setObjective] = useState("");
  const [tab, setTab] = useState("Signals"),
    [input, setInput] = useState(""),
    [topic, setTopic] = useState(""),
    [peer, setPeer] = useState(""),
    [note, setNote] = useState(""),
    [index, setIndex] = useState(0);
  const signals = useMemo(() => investigate(mp.evidence), [mp]);
  const mixed = mixedSignals(model);
  const hypotheses = (mp.dossier?.inferences ?? []).filter(
    (h) => h.supporting?.length && Array.isArray(h.contradicting),
  );
  const selected = signals.find((x) => x.label === topic) ?? signals[0];
  const findings = useMemo(
    () =>
      tab === "Organization"
        ? buildOrganizationalIntelligence(mp).findings.filter(
            (x) => x.evidence.length,
          )
        : [],
    [mp, tab],
  );
  const authorized =
    workspace?.members.filter((m) => m.consentStatus === "authorized") ?? [];
  const member = authorized.find((m) => m.mindprintId === mp.id);
  const connections = member
    ? (workspace?.relationships ?? []).flatMap((edge) => {
        if (
          edge.deletedAt ||
          edge.status !== "confirmed" ||
          ![edge.fromMemberId, edge.toMemberId].includes(member.id)
        )
          return [];
        const from = authorized.find((m) => m.id === edge.fromMemberId),
          to = authorized.find((m) => m.id === edge.toMemberId);
        return from && to ? [{ edge, from, to }] : [];
      })
    : [];
  const history = historyOf(mp);
  const f = hypotheses[index];
  const chosen = people.find((p) => p.id === peer && p.id !== mp.id);
  const pair = useMemo(() => {
    if (tab !== "Compare" || !chosen) return null;
    const other = factsOnlyMindprint(chosen);
    return {
      context: comparePeople(
        personContext(mp),
        personContext(other),
        relationships,
      ),
      dims: differences(model, buildModel(other)),
    };
  }, [chosen, tab, model, mp, relationships]);
  const dated = useMemo(
    () =>
      mp.evidence
        .filter((e) => e.date && Number.isFinite(Date.parse(e.date)))
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
    [mp],
  );
  const [through, setThrough] = useState("");
  const [status, setStatus] = useState("");
  const challenged = hypotheses.filter((h) => h.contradicting.length);
  function run() {
    const q = input.trim().toLowerCase();
    setStatus("");
    if (/meeting brief|prepare.*meeting/.test(q)) {
      action("prep");
      return;
    }
    if (/golden report/.test(q) && reports) {
      action("golden-reports");
      return;
    }
    const next = investigationTab(q);
    setTab(next);
    if (next === "Signals") {
      const hit =
        signals.find(
          (x) =>
            q.includes(x.label.toLowerCase()) ||
            x.label.toLowerCase().includes(q),
        ) ??
        signals.find((x) =>
          x.evidence.some((e) => e.rawExcerpt.toLowerCase().includes(q)),
        );
      if (hit) setTopic(hit.label);
      else
        setStatus(
          "No matching signal. Try a topic below or review the saved evidence.",
        );
    }
  }
  return (
    <section className="mp-desk no-print" aria-label="Investigation desk">
      <header>
        <div>
          <small>MINDPRINT / INVESTIGATION</small>
          <h2>Evidence desk</h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <input
            aria-label="Explore profile"
            placeholder="Try “show contradictions” or “compare”"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={180}
          />
          <button>Explore</button>
        </form>
      </header>
      <nav aria-label="Investigation tools">
        {tabs.map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setStatus("");
            }}
          >
            {t}{" "}
            {
              [
                signals.length,
                mixed.length + challenged.length,
                null,
                dated.length,
                history.length,
              ][i]
            }
          </button>
        ))}
      </nav>
      {status && <p role="status">{status}</p>}
      {tab === "Signals" &&
        (selected ? (
          <div className="mp-columns">
            <div className="mp-topics">
              {signals.map((s) => (
                <button
                  key={s.label}
                  aria-pressed={selected === s}
                  onClick={() => setTopic(s.label)}
                >
                  {s.label} <b>{s.evidence.length}</b>
                </button>
              ))}
            </div>
            <article>
              <small>DOCUMENTED TOPIC · {selected.label}</small>
              <Proof rows={selected.evidence.slice(0, 1)} />
              {selected.evidence.length > 1 && (
                <details>
                  <summary>
                    View {selected.evidence.length - 1} more passages
                  </summary>
                  <Proof rows={selected.evidence.slice(1)} />
                </details>
              )}
              <small>REHEARSAL OPTIONS · HYPOTHETICAL</small>
              {[selected.open, selected.challenge].map((question, i) => (
                <div className="mp-option" key={question}>
                  <div>
                    <b>{i ? "Challenge" : "Explore"}</b>
                    <p>{question}</p>
                  </div>
                  <button onClick={() => rehearse(question)}>Rehearse ↗</button>
                </div>
              ))}
              <p>
                <b>Next step</b> {selected.action}
              </p>
            </article>
          </div>
        ) : (
          <p>
            Add a transcript or a reviewed source to explore work topics. You
            can still inspect the saved evidence.
          </p>
        ))}
      {tab === "Review" && (
        <>
          <p>
            Different signals can reflect different situations. Check the source
            and date before drawing a conclusion.
          </p>
          {mixed.map((c) => (
            <details key={c.key}>
              <summary>
                {c.label} · {c.evidence.length} supporting /{" "}
                {c.contradicting.length} opposing
              </summary>
              <div className="mp-columns">
                <div>
                  <small>SUPPORTING</small>
                  <Proof rows={c.evidence} />
                </div>
                <div>
                  <small>OPPOSING</small>
                  <Proof rows={c.contradicting} />
                </div>
              </div>
            </details>
          ))}
          {challenged.map((h) => (
            <details key={hypothesisKey(h)}>
              <summary>{h.claim}</summary>
              {[h.supporting, h.contradicting].map((list, i) => (
                <div key={i}>
                  <small>{i ? "OPPOSING" : "SUPPORTING"}</small>
                  {list.map((r, j) => (
                    <Quote
                      key={j}
                      text={r.text}
                      url={r.sourceUrl}
                      source="Source"
                    />
                  ))}
                </div>
              ))}
              <p>{h.wouldChangeIf}</p>
            </details>
          ))}
          {!mixed.length && !challenged.length && (
            <p>
              No opposing passages surfaced in this review. Check source
              coverage before relying on an interpretation.
            </p>
          )}
        </>
      )}
      {tab === "Compare" && (
        <>
          <select
            aria-label="Compare with"
            value={peer}
            onChange={(e) => setPeer(e.target.value)}
          >
            <option value="">Select another saved profile</option>
            {people
              .filter((p) => p.id !== mp.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.subject.name} · {p.subject.company}
                </option>
              ))}
          </select>
          {pair && (
            <>
              {pair.context.recorded.map((r) => (
                <p key={r.id}>
                  {r.type} · {r.status} · {r.source}
                </p>
              ))}
              {pair.context.documented.map((q, i) => (
                <Quote key={i} {...q} />
              ))}
              <p>
                Shared work and language patterns alone cannot establish a
                relationship.
              </p>
              {pair.context.shared.map((s) => (
                <details key={s.label}>
                  <summary>Shared work · {s.label}</summary>
                  <Quote {...s.a} />
                  <Quote {...s.b} />
                </details>
              ))}
              {pair.context.opportunities.map((o) => (
                <details key={o.title}>
                  <summary>Potential collaboration · {o.title}</summary>
                  <p>
                    {o.explanation} {o.question}
                  </p>
                  <Quote {...o.a.quote} />
                  <Quote {...o.b.quote} />
                </details>
              ))}
              {pair.dims.map((d) => (
                <details key={d.label}>
                  <summary>
                    {d.aligned ? "Similar language" : "Discuss preferences"} ·{" "}
                    {d.label}
                  </summary>
                  {[d.first, d.second].map((c, i) => (
                    <div key={i}>
                      <b>{i ? pair.context.b.name : mp.subject.name}</b>
                      <p>{c.statement}</p>
                      <Proof rows={c.evidence.slice(0, 1)} />
                    </div>
                  ))}
                </details>
              ))}
              {!pair.dims.length &&
                !pair.context.shared.length &&
                !pair.context.opportunities.length && (
                  <p>
                    Ask both people what they want to own and how they prefer to
                    review progress.
                  </p>
                )}
            </>
          )}
        </>
      )}
      {tab === "Organization" && (
        <>
          <p>
            These topics come from the profile. Verify them against operating
            records before assigning responsibility.
          </p>
          {connections.map(({ edge, from, to }) => (
            <blockquote key={edge.id}>
              {from.name} · {edge.type.replace("_", " ")} · {to.name}
              <footer>
                {workspace?.name} · Confirmed workflow {edge.evidence}
              </footer>
            </blockquote>
          ))}
          {findings.map((item) => (
            <details key={item.id}>
              <summary>
                {item.label} · {item.sourceCount} source(s)
              </summary>
              {item.evidence.map((e) => (
                <Quote
                  key={e.id}
                  text={e.excerpt}
                  url={e.url}
                  source={e.source}
                />
              ))}
              <p>{item.nextValidation}</p>
            </details>
          ))}
          {linked.map((report) => (
            <details key={report.id}>
              <summary>
                Golden Report · {report.title || report.fileName}
              </summary>
              <p>{report.executiveSummary}</p>
              {(report.findings ?? []).map((finding, i) => (
                <blockquote key={i}>
                  <small>
                    {finding.verified ? "Verified in report" : "For review"}
                  </small>
                  {finding.title}
                  <p>{finding.summary}</p>
                </blockquote>
              ))}
            </details>
          ))}
          {!connections.length && !findings.length && !linked.length && (
            <p>
              Link a Golden Report or add confirmed workflow connections in the
              company workspace.
            </p>
          )}
        </>
      )}
      {tab === "History" && (
        <>
          <p>
            Evidence by saved record date. Dates can reflect capture dates.
            Only records with a saved date appear on this axis.
          </p>
          <label>
            Through{" "}
            <input
              type="date"
              value={through}
              onChange={(e) => setThrough(e.target.value)}
            />
          </label>
          <Proof
            rows={dated.filter(
              (r) => !through || r.date.slice(0, 10) <= through,
            )}
          />
        </>
      )}
      {tab === "Outcomes" && (
        <>
          {f ? (
            <>
              <select
                aria-label="Hypothesis"
                value={index}
                onChange={(e) => {
                  setIndex(Number(e.target.value));
                  setNote("");
                }}
              >
                {hypotheses.map((h, i) => (
                  <option key={i} value={i}>
                    {h.claim}
                  </option>
                ))}
              </select>
              <p>{f.claim}</p>
              <Quote
                text={f.supporting[0].text}
                url={f.supporting[0].sourceUrl}
                source="Supporting source"
              />
              {f.prediction && <p>Watch for · {f.prediction}</p>}
              <textarea
                aria-label="Observed result"
                placeholder="Describe what you observed. Saved feedback can inform later analysis."
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <nav>
                {(["confirmed", "refuted", "unclear"] as const).map(
                  (result) => (
                    <button
                      key={result}
                      onClick={() => {
                        update((m) => withOutcome(m, f, result, note));
                        setNote("");
                      }}
                    >
                      {result}
                    </button>
                  ),
                )}
                {history.some((h) => h.key === hypothesisKey(f)) && (
                  <button
                    onClick={() =>
                      update((m) => withoutLastOutcome(m, hypothesisKey(f)))
                    }
                  >
                    Undo latest for this claim
                  </button>
                )}
              </nav>
            </>
          ) : (
            <p>
              Feedback becomes available when a hypothesis has supporting
              citations.
            </p>
          )}
          <ForecastPanel mp={mp} f={f} update={update}/>
          {history.map((h, i) => (
            <blockquote key={i}>
              <small>
                {h.at.slice(0, 10)} · {h.result}
              </small>
              {h.claim}
              <p>{h.note}</p>
            </blockquote>
          ))}
        </>
      )}
      <InvestigationRun mp={mp}/>
      <IntrosHandoff mp={mp}/>
      <details>
        <summary>AI investigation · Choose a review</summary>
        <p>
          Use one assistant request to review the evidence from a single
          perspective or all nine. You can check the request before sending it.
        </p>
        <select
          aria-label="Review perspective"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          {["Combined review", ...Object.keys(reviewRoles)].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <textarea
          aria-label="Investigation objective"
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          maxLength={480}
          placeholder="What could change their decision on a pilot?"
        />
        <button
          onClick={() =>
            suggest(
              reviewPrompt(
                role,
                objective ||
                  input ||
                  selected?.open ||
                  "What should I verify before meeting this person?",
              ),
            )
          }
        >
          Preview in assistant ↗
        </button>
      </details>

      <nav>
        <button onClick={() => action("evidence")}>All evidence</button>
        <button onClick={() => action("prep")}>Meeting brief ↗</button>
        {reports > 0 && (
          <button onClick={() => action("golden-reports")}>
            Golden Reports · {reports}
          </button>
        )}
      </nav>
    </section>
  );
}
