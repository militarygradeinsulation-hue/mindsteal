import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { dyHead } from "@/components/dy-page";
import { ScanWidget } from "@/components/scan-widget";
import { Overlays, ScrollProgress, useTheme, SunIcon, MoonIcon } from "@/components/aetheris-chrome";

const TITLE = "Digital You // Command — The Personal Intelligence OS | AETHERIS";
const DESCRIPTION =
  "Command center for Digital You: Decision DNA, Digital Core alignment, Style DNA, memory graph, specialized selves, goals, confidence, proof events and system uptime.";

export const Route = createFileRoute("/command")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/command" }),
  component: CommandPage,
});

/* ---------- STATIC SYSTEM STATE ---------- */
const SIDEBAR = [
  "Overview",
  "Identity Core",
  "Role Clones",
  "Active Team",
  "Memory Vault",
  "Trace",
];

const DECISION_AXES = [
  { label: "Data", note: "Balanced", value: 0.72 },
  { label: "Intuition", note: "High", value: 0.86 },
  { label: "Risk", note: "Tolerant", value: 0.68 },
  { label: "Speed", note: "High", value: 0.88 },
  { label: "Structure", note: "High", value: 0.8 },
];

const STYLE_DNA = [
  { label: "Clarity", value: 92 },
  { label: "Influence", value: 88 },
  { label: "Warmth", value: 63 },
  { label: "Authority", value: 91 },
  { label: "Adaptability", value: 84 },
];

const MEMORY_STATS = [
  { label: "Experiences", value: "1,246" },
  { label: "Insights", value: "842" },
  { label: "Decisions", value: "532" },
  { label: "Connections", value: "3,281" },
];

const CORE_CHECKS = ["Purpose Aligned", "Values Locked", "System Coherent", "Continuity Stable"];

const SELVES = [
  { name: "Strategist", lines: ["Sees the big picture.", "Maps the path", "to advantage."], perf: 96 },
  { name: "Analyst", lines: ["Extracts signal.", "Turns complexity", "into clarity."], perf: 94 },
  { name: "Operator", lines: ["Executes with precision.", "Gets things done —", "every time."], perf: 97 },
  { name: "Communicator", lines: ["Shapes the message.", "For the right people,", "in the right way."], perf: 93 },
  { name: "Guardian", lines: ["Protects what matters.", "Monitors, adapts,", "neutralizes risk."], perf: 95 },
];

const GOALS = [
  { label: "Scale Advisory Business", value: 84 },
  { label: "Build Second Brain", value: 67 },
  { label: "Optimize Health & Energy", value: 91 },
  { label: "Financial Freedom", value: 73 },
];

const PROOF_BARS = [38, 44, 41, 52, 49, 58, 55, 63, 60, 71, 68, 79, 74, 86, 92, 100];

function CommandPage() {
  const { theme, toggle } = useTheme();
  const [active, setActive] = useState("Overview");
  const clock = useClock();

  return (
    <>
      <Overlays />
      <ScrollProgress />
      <div className="cmd-shell">
        <header className="cmd-masthead">
          <Link to="/" className="cmd-brand" aria-label="Digital You home">
            <span className="logo-mark" />
            <span>
              <span className="cmd-brand-name">DIGITAL YOU</span>
              <span className="cmd-brand-sub">The Personal Intelligence OS</span>
            </span>
          </Link>
          <div className="cmd-masthead-center">
            <h1 className="cmd-title serif-heading">DIGITAL YOU // COMMAND</h1>
            <p className="cmd-subtitle">
              Operate with clarity. Delegate with precision. Evolve continuously.
            </p>
          </div>
          <div className="cmd-masthead-right">
            <p className="cmd-tag">Intelligence, personalized.</p>
            <p className="cmd-tag cmd-tag-accent">— Autonomy, compounded.</p>
            <button
              className="theme-toggle-btn"
              onClick={toggle}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </header>

        <div className="cmd-body">
          <aside className="cmd-sidebar" aria-label="System sections">
            <div className="cmd-clock">
              <span className="cmd-clock-time">{clock}</span>
              <span className="cmd-clock-date">
                {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase()}
              </span>
              <span className="cmd-status-dot">System Operational</span>
            </div>
            <nav className="cmd-nav">
              {SIDEBAR.map((s) => (
                <button
                  key={s}
                  className={`cmd-nav-item${active === s ? " active" : ""}`}
                  onClick={() => setActive(s)}
                  aria-current={active === s ? "true" : undefined}
                >
                  <span className="cmd-nav-glyph" aria-hidden="true" />
                  {s}
                </button>
              ))}
            </nav>
            <div className="cmd-sidebar-status">
              <span className="cmd-panel-label">System Status</span>
              <span className="cmd-status-value">Operational</span>
              <CorePulse />
            </div>
          </aside>

          <main className="cmd-grid">
            <Panel title="Decision DNA" note="How you decide. Under pressure." className="cmd-span-3">
              <RadarChart />
              <div className="cmd-meta-row">
                <span className="cmd-panel-label">Decision Style</span>
                <span className="cmd-meta-value">Adaptive · Strategic · Decisive</span>
              </div>
              <FooterLink label="View Full Report" />
            </Panel>

            <Panel title="Digital Core" note="Your context. Your values. Your operating system." className="cmd-span-3 cmd-core-panel" center>
              <CoreFigure />
              <div className="cmd-core-readout">
                <div>
                  <span className="cmd-panel-label">Core Alignment</span>
                  <span className="cmd-bignum">97%</span>
                  <span className="cmd-panel-label">Strong</span>
                </div>
                <ul className="cmd-check-list">
                  {CORE_CHECKS.map((c) => (
                    <li key={c}>
                      {c} <span className="cmd-check" aria-hidden="true">✓</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>

            <Panel title="Style DNA" note="How you communicate. Influence. Lead." className="cmd-span-3">
              <ul className="cmd-bar-list">
                {STYLE_DNA.map((s) => (
                  <li key={s.label}>
                    <span className="cmd-bar-label">{s.label}</span>
                    <span className="cmd-bar-track">
                      <span className="cmd-bar-fill" style={{ width: `${s.value}%` }} />
                    </span>
                    <span className="cmd-bar-value">{s.value}%</span>
                  </li>
                ))}
              </ul>
              <div className="cmd-meta-row">
                <span className="cmd-panel-label">Primary Style</span>
                <span className="cmd-meta-value">Direct · Clear · Vision-Led</span>
              </div>
              <div className="cmd-meta-row">
                <span className="cmd-panel-label">Blind Spot</span>
                <span className="cmd-meta-value">Under-communicates constraints</span>
              </div>
              <FooterLink label="View Full Report" />
            </Panel>

            <Panel title="Memory Graph" note="Your knowledge. Connected." className="cmd-span-3">
              <MemoryGraph />
              <ul className="cmd-stat-list">
                {MEMORY_STATS.map((m) => (
                  <li key={m.label}>
                    <span>{m.label}</span>
                    <span className="cmd-stat-value">{m.value}</span>
                  </li>
                ))}
              </ul>
              <FooterLink label="View Memory Vault" />
            </Panel>

            <Panel
              title="Active Specialized Selves"
              note="Deployed. Learning. Performing."
              className="cmd-span-12"
              inlineHeading
              action="Manage Team"
            >
              <div className="cmd-selves">
                {SELVES.map((s) => (
                  <article key={s.name} className="cmd-self">
                    <div className="cmd-self-avatar" aria-hidden="true" />
                    <div className="cmd-self-copy">
                      <h3 className="cmd-self-name">{s.name}</h3>
                      {s.lines.map((l) => (
                        <p key={l} className="cmd-self-line">
                          {l}
                        </p>
                      ))}
                      <div className="cmd-self-perf">
                        <span className="cmd-panel-label">Performance</span>
                        <span className="cmd-self-score">{s.perf}%</span>
                        <Sparkline seed={s.perf} />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </Panel>

            <Panel title="Goals" note="Your objectives. On track." className="cmd-span-3">
              <ul className="cmd-bar-list">
                {GOALS.map((g) => (
                  <li key={g.label}>
                    <span className="cmd-bar-label cmd-bar-label-wide">{g.label}</span>
                    <span className="cmd-bar-track">
                      <span className="cmd-bar-fill" style={{ width: `${g.value}%` }} />
                    </span>
                    <span className="cmd-bar-value">{g.value}%</span>
                  </li>
                ))}
              </ul>
              <FooterLink label="View All Goals" />
            </Panel>

            <Panel title="Confidence" note="System confidence." className="cmd-span-3" center>
              <div className="cmd-confidence">
                <div>
                  <span className="cmd-bignum">96%</span>
                  <span className="cmd-accent-label">High</span>
                </div>
                <CorePulse small />
              </div>
            </Panel>

            <Panel title="Proof Events" note="Last 30 days." className="cmd-span-3">
              <span className="cmd-bignum">142</span>
              <span className="cmd-accent-label">+23% vs prev 30d</span>
              <div className="cmd-bars" aria-hidden="true">
                {PROOF_BARS.map((h, i) => (
                  <span key={i} className="cmd-bars-bar" style={{ height: `${h}%` }} />
                ))}
              </div>
              <FooterLink label="View Proof Events" />
            </Panel>

            <Panel title="Uptime" note="System availability." className="cmd-span-3">
              <div className="cmd-confidence">
                <div>
                  <span className="cmd-bignum">99.98%</span>
                  <span className="cmd-accent-label">24/7 Operational</span>
                </div>
                <Gauge />
              </div>
              <FooterLink label="View System Health" />
            </Panel>

            <Panel
              title="Live Golden Report Scan"
              note="Run a real 14-chapter scan through the Aetheris engine."
              className="cmd-span-12"
            >
              <ScanWidget />
            </Panel>

          </main>
        </div>
      </div>
    </>
  );
}

/* ---------- PRIMITIVES ---------- */
function useClock() {
  const [t, setT] = useState("--:--:--");
  useEffect(() => {
    const tick = () => setT(new Date().toLocaleTimeString("en-GB", { hour12: false }));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return t;
}

function Panel({
  title,
  note,
  children,
  className = "",
  center = false,
  inlineHeading = false,
  action,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
  className?: string;
  center?: boolean;
  inlineHeading?: boolean;
  action?: string;
}) {
  return (
    <section className={`cmd-panel ${className}${center ? " cmd-panel-center" : ""}`}>
      <div className={`cmd-panel-head${inlineHeading ? " cmd-panel-head-inline" : ""}`}>
        <div>
          <h2 className="cmd-panel-title serif-heading">{title}</h2>
          <p className="cmd-panel-note">{note}</p>
        </div>
        {action ? <span className="cmd-panel-action">{action} →</span> : null}
      </div>
      {children}
    </section>
  );
}

function FooterLink({ label }: { label: string }) {
  return <span className="cmd-panel-action cmd-panel-action-end">{label} →</span>;
}

function RadarChart() {
  const cx = 110;
  const cy = 96;
  const r = 66;
  const pt = (i: number, k: number) => {
    const a = (Math.PI * 2 * i) / DECISION_AXES.length - Math.PI / 2;
    return [
      Number((cx + Math.cos(a) * r * k).toFixed(2)),
      Number((cy + Math.sin(a) * r * k).toFixed(2)),
    ] as const;
  };
  const shape = DECISION_AXES.map((d, i) => pt(i, d.value).join(",")).join(" ");
  return (
    <svg className="cmd-radar" viewBox="0 0 220 200" role="img" aria-label="Decision DNA radar chart">
      {[0.35, 0.7, 1].map((k) => (
        <polygon
          key={k}
          points={DECISION_AXES.map((_, i) => pt(i, k).join(",")).join(" ")}
          fill="none"
          stroke="var(--chart-grid-color)"
          strokeWidth="0.7"
        />
      ))}
      {DECISION_AXES.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--chart-grid-color)" strokeWidth="0.6" />;
      })}
      <polygon points={shape} fill="rgba(var(--accent-rgb), 0.18)" stroke="var(--accent)" strokeWidth="1.4" />
      {DECISION_AXES.map((d, i) => {
        const [x, y] = pt(i, 1.28);
        return (
          <text key={d.label} x={x} y={y} className="cmd-radar-label" textAnchor="middle">
            <tspan x={x}>{d.label.toUpperCase()}</tspan>
            <tspan x={x} dy="9" className="cmd-radar-sub">
              {d.note.toUpperCase()}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

function CoreFigure() {
  return (
    <div className="cmd-core-figure" aria-hidden="true">
      <span className="cmd-core-ring" />
      <span className="cmd-core-ring cmd-core-ring-2" />
      <span className="cmd-core-silhouette" />
    </div>
  );
}

function CorePulse({ small = false }: { small?: boolean }) {
  return <span className={`cmd-pulse${small ? " cmd-pulse-sm" : ""}`} aria-hidden="true" />;
}

function MemoryGraph() {
  const nodes = Array.from({ length: 26 }, (_, i) => {
    const gx = (i * 97) % 220;
    const gy = (i * 61) % 120;
    return {
      x: Number((12 + gx * 0.85).toFixed(2)),
      y: Number((14 + gy * 0.78).toFixed(2)),
      r: Number((1.4 + ((i * 7) % 5) * 0.5).toFixed(2)),
    };
  });
  return (
    <svg className="cmd-memory" viewBox="0 0 220 120" role="img" aria-label="Memory graph of connected knowledge nodes">
      {nodes.map((n, i) => {
        const m = nodes[(i + 3) % nodes.length]!;
        return <line key={`l${i}`} x1={n.x} y1={n.y} x2={m.x} y2={m.y} stroke="rgba(var(--accent-rgb), 0.22)" strokeWidth="0.5" />;
      })}
      {nodes.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r={n.r} fill="var(--accent)" opacity={0.55 + (i % 3) * 0.15} />
      ))}
    </svg>
  );
}

function Sparkline({ seed }: { seed: number }) {
  const pts = Array.from({ length: 12 }, (_, i) => {
    const v = Math.round(((Math.sin(i * 1.3 + seed) + 1) / 2) * 100) / 100;
    const y = Math.round((16 - v * 14) * 100) / 100;
    return `${i * 6},${y}`;
  }).join(" ");
  return (
    <svg className="cmd-spark" viewBox="0 0 66 18" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.2" />
    </svg>
  );
}

function Gauge() {
  return (
    <svg className="cmd-gauge" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="32" fill="none" stroke="var(--chart-grid-color)" strokeWidth="1" />
      <circle
        cx="40"
        cy="40"
        r="32"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeDasharray="201"
        strokeDashoffset="18"
        transform="rotate(-90 40 40)"
      />
      <line x1="40" y1="40" x2="62" y2="26" stroke="var(--accent)" strokeWidth="1.6" />
      <circle cx="40" cy="40" r="2.4" fill="var(--accent)" />
    </svg>
  );
}
