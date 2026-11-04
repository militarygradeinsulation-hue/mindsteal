import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { checkUnlocked, unlockSite } from "@/lib/gate.functions";
import { readGateToken, writeGateToken } from "@/lib/gate-client";

export const Route = createFileRoute("/unlock")({
  validateSearch: (s: Record<string, unknown>) => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : "/overview",
  }),
  head: () => ({
    meta: [
      { title: "Access — MINDPRINT" },
      { name: "description", content: "Enter your access code to open MINDPRINT." },
      { property: "og:title", content: "Access — MINDPRINT" },
      { property: "og:description", content: "Private access to MINDPRINT by Aetheris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Unlock,
});

function Unlock() {
  const router = useRouter();
  const { next } = Route.useSearch();
  const unlock = useServerFn(unlockSite);
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Already signed in via the saved token (cookie-blocking browsers)? Skip the form.
  useEffect(() => {
    if (!readGateToken()) return;
    checkUnlocked().then((r) => { if (r.unlocked) router.navigate({ href: next }); else writeGateToken(null); }).catch(() => {});
  }, [next, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(false);
    setProblem(null);
    try {
      const res = await unlock({ data: { code: code.trim() } });
      if (res.ok) {
        writeGateToken(res.token);
        try { await router.navigate({ href: next }); }
        catch { window.location.assign(next); }
      } else { setError(true); setCode(""); }
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : "Couldn't reach MINDPRINT.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-background px-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-xl border border-border bg-card/60 p-8 backdrop-blur space-y-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Restricted</p>
          <h1 className="mt-2 font-display text-3xl text-foreground">Enter access code</h1>
        </div>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          aria-label="Access code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-4 py-3 font-mono text-lg tracking-[0.5em] text-foreground outline-none focus:border-primary"
        />
        {error && <p className="text-sm text-destructive">Incorrect code.</p>}
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            Connection problem — reload the page and try again. ({problem.slice(0, 140)})
          </p>
        )}
        <button disabled={busy || !code} className="w-full rounded-md bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50">
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
    </main>
  );
}
