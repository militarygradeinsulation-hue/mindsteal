import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/mp/shell";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MINDPRINT — Digital Behavioral Forensics by Aetheris" },
      { name: "description", content: "We show you the patterns behind how professionals appear to think, communicate, and decide — backed by traceable evidence." },
      { property: "og:title", content: "MINDPRINT — Digital Behavioral Forensics" },
      { property: "og:description", content: "Evidence-backed professional communication intelligence. Inference is never presented as fact." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const TRUST = [
  { value: "Traceable", label: "Observable only", note: "Professional evidence you can trace to a source." },
  { value: "Confidence-backed", label: "Inference ≠ fact", note: "Every claim carries its confidence and evidence." },
  { value: "Guarded", label: "No sensitive traits", note: "No diagnosis, protected attributes or impersonation." },
  { value: "Auditable", label: "Full chain of proof", note: "Ask any conclusion why and see its quotes." },
] as const;

function Landing() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      {/* Forensic grid overlay */}
      <div className="forensic-grid pointer-events-none absolute inset-0 opacity-60" />
      {/* Central amber glow */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber/10 blur-[130px]" />
      {/* Bottom fade */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-32 bg-gradient-to-t from-background to-transparent" />

      <header className="relative z-30 flex items-center justify-between px-6 py-5 md:px-10">
        <Logo />
        <Link to="/methodology" className="font-mono text-xs uppercase tracking-[0.2em] text-fg-muted transition-colors hover:text-amber">
          Methodology
        </Link>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        {/* Announcement badge */}
        <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-amber/30 bg-amber/5 px-3 py-1 backdrop-blur-sm">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber" />
          </span>
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-amber">
            Mindprint v1.0 / Digital Behavioral Forensics
          </span>
        </div>

        {/* Headline */}
        <h1 className="mb-8 font-display text-5xl font-bold leading-[0.95] tracking-tight text-fg md:text-7xl lg:text-8xl">
          We don't tell you who someone is.
          <br />
          We show you the{" "}
          <span className="italic text-amber">patterns.</span>
        </h1>

        {/* Subheadline */}
        <p className="mx-auto mb-10 max-w-2xl text-lg leading-relaxed text-fg-muted md:text-xl">
          Paste a LinkedIn profile and MINDPRINT turns observable professional communication into an
          evidence-backed behavioral model — how they appear to think, communicate, and decide.
        </p>

        {/* Dual CTAs */}
        <div className="mb-16 flex w-full flex-col items-center justify-center gap-4 sm:w-auto sm:flex-row">
          <Link
            to="/overview"
            className="inline-flex w-full items-center justify-center bg-amber px-8 py-4 font-mono text-sm font-bold uppercase tracking-[0.14em] text-primary-foreground shadow-[0_0_24px_rgba(244,161,37,0.2)] transition-colors duration-300 hover:bg-gold-2 sm:w-auto"
          >
            Enter Intelligence Console
          </Link>
          <Link
            to="/methodology"
            className="inline-flex w-full items-center justify-center border border-line-strong bg-panel/50 px-8 py-4 font-mono text-sm font-bold uppercase tracking-[0.14em] text-fg backdrop-blur-sm transition-colors duration-300 hover:bg-panel-2 sm:w-auto"
          >
            View Methodology
          </Link>
        </div>

        {/* Trust / stats row */}
        <div className="grid w-full grid-cols-1 gap-x-8 gap-y-8 border-t border-line/60 pt-10 sm:grid-cols-2 md:grid-cols-4">
          {TRUST.map((t) => (
            <div key={t.label} className="text-left">
              <div className="font-mono text-lg font-medium text-amber">{t.value}</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-dim">{t.label}</div>
              <p className="mt-2 text-sm leading-snug text-fg-muted">{t.note}</p>
            </div>
          ))}
        </div>
      </main>

      {/* Corner technical markers */}
      <div aria-hidden className="pointer-events-none absolute left-10 top-24 z-10 hidden font-mono text-[9px] uppercase tracking-[0.2em] text-fg-dim/70 lg:block">
        Workspace: Aetheris_Terminal_01
      </div>
      <div aria-hidden className="pointer-events-none absolute bottom-10 right-10 z-10 hidden font-mono text-[9px] uppercase tracking-[0.2em] text-fg-dim/70 lg:block">
        Ref: MN-PRNT-AETH-01
      </div>

      <footer className="relative z-10 px-6 py-6 text-center font-mono text-[10px] tracking-[0.25em] text-fg-dim">
        AETHERIS TECHNOLOGY · MINDPRINT
      </footer>
    </div>
  );
}

// cn is retained for future hero variants; keeps the import honest if reused.
void cn;
