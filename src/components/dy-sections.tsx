import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckIcon, useReveal } from "@/components/aetheris-chrome";
import heroVideo from "@/assets/digital-you-hero.mp4.asset.json";
import heroImage from "@/assets/digital-you-banner.png.asset.json";

/* ---------- HERO BANNER IMAGE ---------- */
export function HeroBanner() {
  return (
    <section id="hero-banner" className="dy-hero-banner" aria-label="Digital You — build an online team of you.">
      <img
        src={heroImage.url}
        alt="Digital You — build an online team of you: Marketing You, Sales You, Operations You and Customer You radiating from a central Digital Core."
        className="dy-hero-banner-img"
        loading="eager"
        decoding="async"
      />
    </section>
  );
}

/* ---------- HERO ---------- */
export function DyHero() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="top" className="title-card dy-hero" ref={reveal}>
      <div className="dy-hero-grid">
        <div className="hero-text-content">
          <span className="section-eyebrow">White Paper · Aetheris Technology</span>
          <h1 className="display-giant serif-heading">
            Digital You.
            <br />
            Copy How You Think.
          </h1>
          <p className="display-sub">
            A personal intelligence operating system for scaling how you think, decide,
            communicate, and work. Most AI is designed around tasks. Digital You is designed
            to learn how a person operates.
          </p>
          <div className="hero-actions">
            <Link to="/digital-core" className="btn btn-primary">
              Enter the Digital Core
            </Link>
            <Link to="/digital-team" className="btn btn-secondary">
              Build an Online Team of You
            </Link>
          </div>
          <div className="dy-hero-rail">
            <div>
              <span className="dy-meta-label">Thesis</span>
              <p className="dy-meta-value">Don't teach AI a workflow. Teach it you.</p>
            </div>
            <div>
              <span className="dy-meta-label">Fundamental Unit</span>
              <p className="dy-meta-value">Not a record, task, or chatbot. You.</p>
            </div>
            <div>
              <span className="dy-meta-label">Objective</span>
              <p className="dy-meta-value">
                An increasingly accurate operational model of a person.
              </p>
            </div>
          </div>
        </div>
        <div className="dy-hero-video">
          <span className="dy-meta-label dy-hero-video-label">Watch · Digital You</span>
          <video
            className="dy-hero-video-player"
            src={heroVideo.url}
            controls
            playsInline
            preload="metadata"
            aria-label="Digital You overview video"
          />
        </div>
      </div>
    </section>
  );
}

/* ---------- 1. THE PROBLEM ---------- */
export const LOST_LAYER = [
  "Why would I choose this customer instead of that one?",
  "Why does this message sound wrong even though it is technically correct?",
  "Why would I call this person instead of emailing them?",
  "What makes me distrust this opportunity?",
  "What does “good enough” mean to me?",
  "When do I move quickly, and when do I slow down?",
  "What would I never say to a client?",
];

export function TheProblem() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="problem" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">01 — The Problem</span>
        <h2 className="section-title serif-heading">
          Knowledge leaves with the person who holds it.
        </h2>
      </div>
      <div className="dy-two-col">
        <div className="dy-prose">
          <p>
            Organizations spend enormous amounts of time transferring knowledge from one
            human being to another. A founder hires someone. They explain the company, the
            customer, the tone, what matters, what not to do, how decisions get made. They
            review the work. They correct the mistakes. They rewrite the messages.
          </p>
          <p>
            Eventually the employee begins to understand the role. Then that employee may
            leave — and much of that accumulated knowledge leaves with them. The process
            begins again.
          </p>
          <p>
            CRM systems remember contacts. Project tools remember tasks. Email remembers
            conversations. Accounting remembers transactions. Very few systems attempt to
            preserve <strong>the reasoning layer connecting all of them</strong>.
          </p>
        </div>
        <ul className="dy-question-list">
          {LOST_LAYER.map((q) => (
            <li key={q}>{q}</li>
          ))}
          <li className="dy-question-answer">
            These are not workflows. They are operational identity.
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ---------- 2 & 3. OS SHIFT ---------- */
export function OperatingSystemShift() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="shift" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">02 — The Shift</span>
        <h2 className="section-title serif-heading">From automation logic to identity.</h2>
      </div>
      <div className="dy-compare">
        <div className="dy-compare-card">
          <span className="dy-meta-label">Traditional Automation</span>
          <ol className="dy-chain">
            {["Trigger", "Rule", "Condition", "Action", "Delay", "Branch", "Action"].map((s, i) => (
              <li key={`${s}-${i}`}>{s}</li>
            ))}
          </ol>
          <p className="dy-compare-note">
            Requires the user to design every possible sequence in advance.
          </p>
        </div>
        <div className="dy-compare-card is-primary">
          <span className="dy-meta-label">Digital You</span>
          <ol className="dy-chain">
            {[
              "Situation",
              "Context",
              "Memory",
              "Decision DNA",
              "Standards",
              "Goal",
              "Recommended Action",
            ].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="dy-compare-note">
            Teaches the principles behind the decisions, not the sequence of steps.
          </p>
        </div>
      </div>
      <figure className="dy-quote-block">
        <blockquote>
          “When a client becomes frustrated, I don't want a perfectly written email. I want
          to understand whether the relationship itself is in danger. If it is, I usually
          call them.”
        </blockquote>
        <figcaption>
          Digital You preserves the reasoning — not simply what happened previously, but why
          the person acted that way.
        </figcaption>
      </figure>
    </section>
  );
}

/* ---------- 4. DIGITAL CORE ---------- */
export const CORE_LAYERS: { name: string; body: string }[] = [
  { name: "Identity", body: "Who the person is professionally and how they describe their role." },
  { name: "Mission", body: "What outcomes they are trying to create." },
  { name: "Principles", body: "The rules they refuse to compromise." },
  { name: "Standards", body: "What qualifies as acceptable work." },
  {
    name: "Communication",
    body: "How they write, speak, explain, persuade, disagree, apologize, and negotiate.",
  },
  {
    name: "Decision DNA",
    body: "How they evaluate risk, opportunity, evidence, people, timing, money, uncertainty.",
  },
  {
    name: "Style DNA",
    body: "Vocabulary, formatting, sentence structure, humor, directness, level of detail.",
  },
  {
    name: "Knowledge",
    body: "What they've learned about customers, businesses, projects, markets, and people.",
  },
  {
    name: "Memory",
    body: "Events, decisions, conversations, lessons, promises, outcomes, relationships.",
  },
  { name: "Goals", body: "What the individual is currently trying to accomplish." },
  {
    name: "Corrections",
    body: "Where Digital You misunderstood the person — and what should change.",
  },
  {
    name: "Context",
    body: "Company information, connected systems, and the situation surrounding the work.",
  },
];

export function DigitalCore() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="core" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">03 — The Digital Core</span>
        <h2 className="section-title serif-heading">The master identity layer.</h2>
      </div>
      <p className="display-sub" style={{ maxWidth: "62ch" }}>
        The Digital Core is the persistent model of the individual. It learns from
        instruction, writing samples, approved responses, documents, projects, decisions,
        meeting notes, corrections, goals, and connected systems.
      </p>
      <div className="dy-core-grid">
        {CORE_LAYERS.map((l, i) => (
          <article key={l.name} className="dy-core-card">
            <span className="dy-index">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="dy-card-title serif-heading">{l.name}</h3>
            <p className="dy-card-body">{l.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- 5. DIGITAL TEAM ---------- */
export const ROLES: { name: string; focus: string; body: string }[] = [
  {
    name: "Executive You",
    focus: "Priorities & direction",
    body: "Strategic decisions, risks, investments, organizational issues, and company direction.",
  },
  {
    name: "Marketing You",
    focus: "Brand & positioning",
    body: "Brand philosophy, marketing standards, customer beliefs, content preferences, and positioning.",
  },
  {
    name: "Operations You",
    focus: "Throughput",
    body: "Bottlenecks, handoffs, deadlines, accountability, processes, and resource issues.",
  },
  {
    name: "Research You",
    focus: "Evidence",
    body: "Competitors, markets, opportunities, technologies, and documents — using your analytical approach.",
  },
  {
    name: "Content You",
    focus: "Voice",
    body: "Posts, articles, scripts, campaigns, emails, and messaging written in your Style DNA.",
  },
  {
    name: "Customer You",
    focus: "Relationships",
    body: "Customer communication and support held to your standards and relationship philosophy.",
  },
];

export function DigitalTeam() {
  const reveal = useReveal<HTMLElement>();
  const [active, setActive] = useState(0);
  const role = ROLES[active] ?? ROLES[0]!;
  return (
    <section id="team" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">04 — My Digital Team</span>
        <h2 className="section-title serif-heading">
          One core. Specialized versions of you.
        </h2>
      </div>
      <div className="dy-lineage">
        <span>YOU</span>
        <span className="dy-lineage-rule" aria-hidden="true" />
        <span>DIGITAL CORE</span>
        <span className="dy-lineage-rule" aria-hidden="true" />
        <span>SPECIALIZED ROLES</span>
      </div>
      <div className="dy-team-layout">
        <div className="dy-role-list" role="tablist" aria-label="Digital roles">
          {ROLES.map((r, i) => (
            <button
              key={r.name}
              role="tab"
              aria-selected={i === active}
              className={`dy-role-tab${i === active ? " is-active" : ""}`}
              onClick={() => setActive(i)}
            >
              <span className="dy-index">{String(i + 1).padStart(2, "0")}</span>
              {r.name}
            </button>
          ))}
        </div>
        <article className="dy-role-detail">
          <span className="dy-meta-label">{role.focus}</span>
          <h3 className="dy-detail-title serif-heading">{role.name}</h3>
          <p className="dy-card-body">{role.body}</p>
          <ul className="dy-inherit-list">
            {["Identity", "Standards", "Decision DNA", "Style DNA", "Approved memory"].map((x) => (
              <li key={x}>
                <CheckIcon />
                <span>Inherits {x.toLowerCase()}</span>
              </li>
            ))}
          </ul>
          <p className="dy-compare-note">
            Role-specific knowledge develops without contaminating unrelated areas.
          </p>
        </article>
      </div>
    </section>
  );
}

/* ---------- 6. THOUGHT CAPTURE ---------- */
export const CAPTURE_PROMPTS = [
  "What makes you immediately distrust a business proposal?",
  "When someone disagrees with you, what determines whether you reconsider?",
  "What causes you to abandon an opportunity?",
  "When speed conflicts with perfection, which usually wins?",
  "What information do you need before making an expensive decision?",
  "What would you never say to a customer?",
  "Show me something that sounds exactly like you.",
  "Show me something that absolutely does not sound like you.",
];

export function ThoughtCapture() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="capture" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">05 — Thought Capture</span>
        <h2 className="section-title serif-heading">
          Teach the thinking, not the finished work.
        </h2>
      </div>
      <div className="dy-capture-grid">
        {CAPTURE_PROMPTS.map((p, i) => (
          <div key={p} className="dy-capture-card">
            <span className="dy-index">Q{String(i + 1).padStart(2, "0")}</span>
            <p>{p}</p>
          </div>
        ))}
      </div>
      <p className="dy-compare-note" style={{ maxWidth: "62ch" }}>
        Answers become structured behavioral intelligence. No programming required.
      </p>
    </section>
  );
}

/* ---------- 7 & 8. DECISION + STYLE DNA ---------- */
export const DECISION_FIELDS = [
  ["Situation", "What happened?"],
  ["Signals", "What did the person notice?"],
  ["Considerations", "What factors mattered?"],
  ["Risks", "What could go wrong?"],
  ["Goal", "What outcome mattered most?"],
  ["Decision", "What did the person choose?"],
  ["Reason", "Why?"],
  ["Outcome", "What happened afterward?"],
];

export function DecisionAndStyleDna() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="dna" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">06 — Decision DNA & Style DNA</span>
        <h2 className="section-title serif-heading">Patterns, captured as structure.</h2>
      </div>
      <div className="dy-two-col">
        <div>
          <span className="dy-meta-label">Decision Record</span>
          <table className="dy-table">
            <tbody>
              {DECISION_FIELDS.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="dy-compare-note">
            As thousands of decisions accumulate, patterns emerge — and the system
            recognizes situations that resemble previous circumstances.
          </p>
        </div>
        <div>
          <span className="dy-meta-label">Style Learning</span>
          <div className="dy-learn-card">
            <div className="dy-learn-row">
              <span className="dy-strike">“Thank you for reaching out.”</span>
              <span className="dy-arrow" aria-hidden="true">
                →
              </span>
              <span className="dy-keep">“Appreciate you reaching out.”</span>
            </div>
            <div className="dy-learn-note">
              <strong>Digital You Learned</strong>
              <p>
                You generally prefer conversational gratitude language rather than formal
                opening phrases. Add this to your Communication DNA?
              </p>
              <div className="dy-learn-actions">
                <button className="btn btn-primary" type="button">
                  Approve
                </button>
                <button className="btn btn-secondary" type="button">
                  Reject
                </button>
              </div>
            </div>
            <p className="dy-compare-note">
              Explicit approval prevents identity drift from accidental edits.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 9. MEMORY GRAPH ---------- */
export const GRAPH_CHAIN = [
  ["Person", "works for"],
  ["Company", "connected to"],
  ["Opportunity", "resulted in"],
  ["Decision", "produced"],
  ["Outcome", "created"],
  ["Lesson", ""],
];

export function MemoryGraph() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="memory" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">07 — Memory Graph</span>
        <h2 className="section-title serif-heading">Memory becomes decision context.</h2>
      </div>
      <ol className="dy-graph">
        {GRAPH_CHAIN.map(([node, edge]) => (
          <li key={node}>
            <span className="dy-graph-node">{node}</span>
            {edge ? <span className="dy-graph-edge">{edge}</span> : null}
          </li>
        ))}
      </ol>
      <p className="display-sub" style={{ maxWidth: "62ch" }}>
        “Why don't I trust this strategy?” can be answered from similar strategies the user
        previously evaluated, the decisions made then, and what happened afterward.
      </p>
    </section>
  );
}

/* ---------- 10 & 11. WHAT WOULD I DO ---------- */
type Verdict = "none" | "as-me" | "not-me";

export function WhatWouldIDo() {
  const reveal = useReveal<HTMLElement>();
  const [verdict, setVerdict] = useState<Verdict>("none");
  const [reason, setReason] = useState("");

  const status = useMemo(() => {
    if (verdict === "as-me") return "Approved. Executed as you — recorded to the Proof System.";
    if (verdict === "not-me") return "Correction captured. This becomes new evidence for the core.";
    return "Awaiting your judgment.";
  }, [verdict]);

  return (
    <section id="engine" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">08 — What Would I Do?</span>
        <h2 className="section-title serif-heading">Prediction, with its reasoning shown.</h2>
      </div>
      <div className="dy-engine-card">
        <div className="dy-engine-head">
          <div>
            <span className="dy-meta-label">Input · Customer escalation thread</span>
            <p className="dy-engine-prediction serif-heading">
              You would probably call this customer rather than continue the email thread.
            </p>
          </div>
          <div className="dy-confidence">
            <span className="dy-confidence-value">92%</span>
            <span className="dy-meta-label">Confidence</span>
          </div>
        </div>
        <div className="dy-engine-grid">
          <div>
            <span className="dy-meta-label">Reasoning Summary</span>
            <ul className="dy-reason-list">
              <li>Relationship risk is high.</li>
              <li>The customer has purchased multiple times.</li>
              <li>Prior corrections show you prefer direct contact when trust is at risk.</li>
              <li>The account represents meaningful future value.</li>
            </ul>
          </div>
          <div>
            <span className="dy-meta-label">Supporting Memory</span>
            <ul className="dy-reason-list">
              <li>Mar 2025 — escalation resolved by phone within the hour.</li>
              <li>Correction: “too formal, too slow” on a similar thread.</li>
              <li>Decision DNA: reputation outranks short-term revenue.</li>
            </ul>
          </div>
        </div>
        <div className="dy-engine-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setVerdict("as-me")}
          >
            Do it as me
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => setVerdict("not-me")}
          >
            That's not me
          </button>
          <span className="dy-engine-status">{status}</span>
        </div>
        {verdict === "not-me" ? (
          <div className="dy-correction">
            <label className="dy-meta-label" htmlFor="dy-correction-reason">
              What was wrong?
            </label>
            <div className="dy-correction-chips">
              {[
                "Tone too formal",
                "Too cautious",
                "Ignored the relationship",
                "Money over reputation",
                "Misread a principle",
              ].map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`dy-chip${reason === c ? " is-active" : ""}`}
                  onClick={() => setReason(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <p className="dy-compare-note">
              Generation → Correction → Learning → Better generation.
              {reason ? ` Logged: ${reason}.` : ""}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- 12–15. ENGINES ---------- */
export const ENGINES = [
  {
    tag: "Goal Engine",
    title: "State the outcome, not the steps.",
    body: "“Increase qualified leads from manufacturing companies without sounding like a generic AI company.” The engine decomposes that into research, segmentation, content, outreach, measurement, and optimization — then assigns the work across roles.",
  },
  {
    tag: "Idea Engine",
    title: "What would you notice with unlimited time?",
    body: "Overlooked opportunities, customer patterns, competitor weaknesses, inconsistent brand messaging, inefficient processes, recurring complaints, developing risks — surfaced before they become obvious.",
  },
  {
    tag: "Watchtower",
    title: "Only what deserves human attention.",
    body: "With authorized integrations it observes email, CRM, analytics, projects, reports, customer activity, financial indicators, and calendars, continuously asking: would the real person care about this?",
  },
  {
    tag: "Live Work",
    title: "Manage an AI workforce, not chat windows.",
    body: "Research You is comparing three competitors. Marketing You is preparing five campaign concepts. Operations You found two overdue handoffs. Executive You is reviewing an investment decision.",
  },
];

export function Engines() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="engines" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">09 — The Engines</span>
        <h2 className="section-title serif-heading">
          Reactive assistant becomes proactive intelligence.
        </h2>
      </div>
      <div className="dy-engine-list">
        {ENGINES.map((e, i) => (
          <article key={e.tag} className="dy-engine-row">
            <span className="dy-index">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <span className="dy-meta-label">{e.tag}</span>
              <h3 className="dy-card-title serif-heading">{e.title}</h3>
              <p className="dy-card-body">{e.body}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- 16. AUTONOMY ---------- */
export const LEVELS: { level: string; behavior: string }[] = [
  { level: "Observe", behavior: "Watches and learns but takes no action." },
  { level: "Recommend", behavior: "Suggests what the person should do." },
  { level: "Draft", behavior: "Produces work for approval." },
  {
    level: "Execute With Approval",
    behavior: "Prepares actions and executes after authorization.",
  },
  {
    level: "Autonomous",
    behavior: "Performs approved categories of work without individual approval.",
  },
];

export function Autonomy() {
  const reveal = useReveal<HTMLElement>();
  const [level, setLevel] = useState(2);
  return (
    <section id="autonomy" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">10 — Autonomy Controls</span>
        <h2 className="section-title serif-heading">Authority is granted, never assumed.</h2>
      </div>
      <div className="dy-two-col">
        <div>
          <table className="dy-table dy-table-levels">
            <thead>
              <tr>
                <th scope="col">Level</th>
                <th scope="col">Behavior</th>
              </tr>
            </thead>
            <tbody>
              {LEVELS.map((l, i) => (
                <tr
                  key={l.level}
                  className={i === level ? "is-active" : ""}
                  onClick={() => setLevel(i)}
                >
                  <th scope="row">{l.level}</th>
                  <td>{l.behavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="dy-compare-note">
            Selected: <strong>{LEVELS[level]?.level}</strong> — authority can also vary by
            action.
          </p>
        </div>
        <div className="dy-permission-card">
          <span className="dy-meta-label">Marketing You · Example grants</span>
          <ul className="dy-permission-list">
            <li>
              <span>Analyze campaign performance</span>
              <em>Autonomous</em>
            </li>
            <li>
              <span>Draft social posts</span>
              <em>Draft</em>
            </li>
            <li>
              <span>Publish content</span>
              <em>Approval</em>
            </li>
            <li>
              <span>Ad spend above threshold</span>
              <em>Never</em>
            </li>
            <li>
              <span>Executive You · sign contracts</span>
              <em>Never</em>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- 17. PROOF ---------- */
export const PROOF_FIELDS = [
  "Who acted",
  "Which role performed the work",
  "What happened",
  "Why it happened",
  "Which information influenced it",
  "Which memories were relevant",
  "Confidence level",
  "Whether human approval occurred",
  "What external action was taken",
  "What outcome followed",
];

export function Proof() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="proof" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">11 — Proof & Accountability</span>
        <h2 className="section-title serif-heading">Not an invisible black box.</h2>
      </div>
      <p className="display-sub" style={{ maxWidth: "62ch" }}>
        Every important action leaves evidence — providing accountability, learning data,
        and a way to determine whether Digital You is actually becoming more accurate.
      </p>
      <ul className="dy-proof-grid">
        {PROOF_FIELDS.map((f) => (
          <li key={f}>
            <CheckIcon />
            <span>{f}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- 18. IDENTITY CONFIDENCE ---------- */
export const FIDELITY = [
  { label: "Communication Fidelity", value: 91 },
  { label: "Decision Consistency", value: 82 },
  { label: "Writing Style Match", value: 94 },
  { label: "Memory Coverage", value: 68 },
  { label: "Business Context Coverage", value: 87 },
];

export function IdentityConfidence() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="fidelity" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">12 — Identity Confidence</span>
        <h2 className="section-title serif-heading">
          Measurable understanding, not a claim of personhood.
        </h2>
      </div>
      <div className="dy-meter-list">
        {FIDELITY.map((f) => (
          <div key={f.label} className="dy-meter">
            <div className="dy-meter-head">
              <span>{f.label}</span>
              <strong>{f.value}%</strong>
            </div>
            <div className="dy-meter-track">
              <span style={{ width: `${f.value}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="dy-compare-note" style={{ maxWidth: "62ch" }}>
        The system communicates where it understands the person well — and where more
        teaching is required.
      </p>
    </section>
  );
}

/* ---------- 19. AETHERIS INTEGRATION ---------- */
export const PIPELINE = [
  ["Golden Report", "Find what is wrong."],
  ["Company Intelligence", "Understand why it matters."],
  ["Digital You", "Apply the owner's thinking."],
  ["Digital Team", "Assign specialized versions of the owner."],
  ["Goal Engine", "Convert findings into outcomes."],
  ["Execution", "Perform approved work."],
  ["Proof", "Measure what happened."],
  ["Rescan", "Determine what actually improved."],
];

export function AetherisIntegration() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="integration" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">13 — Integration With Aetheris</span>
        <h2 className="section-title serif-heading">
          A diagnosis that acts on itself.
        </h2>
      </div>
      <ol className="dy-pipeline">
        {PIPELINE.map(([step, body], i) => (
          <li key={step}>
            <span className="dy-index">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="dy-card-title serif-heading">{step}</h3>
            <p className="dy-card-body">{body}</p>
          </li>
        ))}
      </ol>
      <p className="dy-compare-note" style={{ maxWidth: "62ch" }}>
        Instead of a static consulting report, a company receives an operating system
        designed to act on the diagnosis.
      </p>
    </section>
  );
}

/* ---------- 20. EXAMPLE ---------- */
export function AttentionExample() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="example" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">14 — Example</span>
        <h2 className="section-title serif-heading">Manage outcomes, not tasks.</h2>
      </div>
      <div className="dy-attention-card">
        <span className="dy-meta-label">Your Attention</span>
        <p className="dy-attention-lead serif-heading">One decision requires you.</p>
        <ul className="dy-attention-list">
          <li>
            <strong>Marketing You</strong>
            <span>created 14 pieces of content.</span>
          </li>
          <li>
            <strong>Sales You</strong>
            <span>identified 23 stalled opportunities.</span>
          </li>
          <li>
            <strong>Operations You</strong>
            <span>found a recurring lead-routing failure.</span>
          </li>
          <li>
            <strong>Executive You</strong>
            <span>ranked the largest financial exposure.</span>
          </li>
        </ul>
        <div className="dy-attention-footer">
          <span className="dy-meta-label">Estimated time returned this week</span>
          <span className="dy-attention-metric">11.4 hours</span>
        </div>
      </div>
    </section>
  );
}

/* ---------- 21 & 22. VOICE, FACE, LEGACY ---------- */
export function LegacyAndInterfaces() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="legacy" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">15 — Voice, Face & Legacy</span>
        <h2 className="section-title serif-heading">
          The interface is not the intelligence.
        </h2>
      </div>
      <div className="dy-two-col">
        <div className="dy-prose">
          <p>
            With explicit authorization, a Digital Core may connect to voice synthesis,
            avatars, video, presentations, phone systems, and interactive training. A
            synthetic face that looks like someone is not Digital You. A voice that sounds
            like someone is not Digital You.
          </p>
          <p>
            Digital You is the combination of{" "}
            <strong>memory + thinking + standards + communication + goals + decisions + context</strong>.
            Voice and appearance simply let that intelligence operate through additional
            mediums.
          </p>
        </div>
        <div className="dy-prose">
          <p>
            <strong>Legacy Mode</strong> preserves stories, business philosophy, decision
            patterns, lessons learned, leadership principles, communication examples, and
            strategies — so institutional knowledge does not vanish when people move on.
          </p>
          <p>
            The system does not claim a person continues to exist as consciousness. It
            preserves an increasingly detailed model of how they thought and operated. That
            distinction matters.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------- 23 & 24. BUSINESS IMPACT ---------- */
export const IMPACT = [
  ["Recruiting & onboarding", "Repeated every time a role turns over."],
  ["Training & management", "Explaining the same standards again and again."],
  ["Quality control & revision", "Rewriting work that missed the mark."],
  ["Lost institutional knowledge", "Judgment that leaves with the person."],
];

export function BusinessImpact() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="impact" className="chapter-section" ref={reveal}>
      <div className="section-header">
        <span className="section-eyebrow">16 — Business Impact</span>
        <h2 className="section-title serif-heading">
          The founder's knowledge stops being trapped inside the founder.
        </h2>
      </div>
      <div className="dy-impact-grid">
        {IMPACT.map(([k, v]) => (
          <div key={k} className="dy-impact-card">
            <h3 className="dy-card-title serif-heading">{k}</h3>
            <p className="dy-card-body">{v}</p>
          </div>
        ))}
      </div>
      <div className="dy-era-list">
        {[
          ["First era", "Digitized information."],
          ["Second era", "Connected departments."],
          ["Third era", "Automated workflows."],
          ["Current era", "Automating cognitive work."],
          ["Next", "Digitizing operational identity."],
        ].map(([k, v]) => (
          <div key={k}>
            <span className="dy-meta-label">{k}</span>
            <p className="dy-meta-value">{v}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- CTA ---------- */
export function DyCta() {
  const reveal = useReveal<HTMLElement>();
  return (
    <section id="request" className="cta-section" ref={reveal}>
      <span className="cta-divider" />
      <h2 className="section-title serif-heading" style={{ maxWidth: "24ch" }}>
        The hardest thing to scale is judgment.
      </h2>
      <p className="display-sub" style={{ maxWidth: "56ch" }}>
        Copy how you think. Duplicate it for every job. Build an online team of you. Not by
        replacing the human — by allowing more of the human's intelligence to operate
        beyond the limits of their time.
      </p>
      <div className="hero-actions">
        <Link to="/digital-core" className="btn btn-primary">
          Begin a Digital Core
        </Link>
        <Link to="/" className="btn btn-secondary">
          Back to the Overview
        </Link>
      </div>
    </section>
  );
}


