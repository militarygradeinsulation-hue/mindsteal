import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/mp/shell";
import { btnGhost, btnPrimary } from "@/components/mp/kit";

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

function Landing() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background forensic-grid">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(244,161,37,0.10),transparent_60%)]" />
      <header className="relative z-10 flex items-center justify-between px-6 py-5 md:px-10">
        <Logo />
        <Link to="/methodology" className="font-mono text-xs uppercase tracking-widest text-fg-muted hover:text-amber">Methodology</Link>
      </header>
      <main className="relative z-10 mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="eyebrow mb-6 text-amber">Digital Behavioral Forensics</div>
        <h1 className="font-mono text-5xl font-semibold tracking-[0.3em] md:text-7xl">MINDPRINT</h1>
        <div className="amber-rule mx-auto my-8 w-40" />
        <p className="font-display text-2xl font-light leading-snug text-fg md:text-3xl">
          We don't tell you who someone is. We show you the patterns behind how they appear to think, communicate, and decide.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/overview" className={btnPrimary + " px-6 py-3"}>Enter Intelligence Console</Link>
          <Link to="/methodology" className={btnGhost + " px-6 py-3"}>View Methodology</Link>
        </div>
        <div className="mt-16 grid w-full max-w-3xl grid-cols-1 gap-px overflow-hidden rounded-md border border-line bg-line text-left sm:grid-cols-3">
          {[
            ["Observable only", "Professional evidence you can trace to a source."],
            ["Inference ≠ fact", "Every claim carries confidence and its evidence."],
            ["No sensitive traits", "No diagnosis, protected attributes or impersonation."],
          ].map(([t, d]) => (
            <div key={t} className="bg-panel/90 p-5"><div className="eyebrow text-amber/80">{t}</div><p className="mt-2 text-sm text-fg-muted">{d}</p></div>
          ))}
        </div>
      </main>
      <footer className="relative z-10 px-6 py-6 text-center font-mono text-[10px] tracking-widest text-fg-dim">AETHERIS TECHNOLOGY · MINDPRINT</footer>
    </div>
  );
}
