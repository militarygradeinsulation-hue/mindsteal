import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ next: oauthReturnPath(s.next ?? "/settings") }),
  head: () => ({
    meta: [
      { title: "Sign in — MINDPRINT" },
      { name: "description", content: "Sign in to your MINDPRINT account to connect AI assistants to your own Mindprints." },
      { property: "og:title", content: "Sign in — MINDPRINT" },
      { property: "og:description", content: "Account sign-in for MINDPRINT by Aetheris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

function Login() {
  const router = useRouter();
  const { next } = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up" | "reset">(next.includes("#brain-code-registration") ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const absoluteNext = () => new URL(next, window.location.origin).href;

  // Social sign-in may return here with a fresh session; continue to the intended page.
  useEffect(() => {
    const go = () => router.navigate({ href: next });
    void supabase.auth.getSession().then(({ data }) => { if (data.session) go(); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_IN" && session) go(); });
    return () => data.subscription.unsubscribe();
  }, [next, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await router.navigate({ href: next });
      } else if (mode === "up") {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: absoluteNext() } });
        if (error) throw error;
        setNotice("Check your email to confirm your account, then come back here.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally { setBusy(false); }
  }

  async function social(provider: "google" | "lovable" | "microsoft" | "apple") {
    setError(null); setNotice(null); setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/login?next=${encodeURIComponent(next)}` });
      if (result.error) throw result.error;
      if (!result.redirected) await router.navigate({ href: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally { setBusy(false); }
  }

  const field = "w-full rounded-md border border-input bg-background px-4 py-3 text-foreground outline-none focus:border-primary";
  return (
    <main className="min-h-screen grid place-items-center bg-background px-6 py-10">
      <div className="w-full max-w-sm space-y-5 rounded-xl border border-border bg-card/60 p-8 backdrop-blur">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">MINDPRINT account</p>
          <h1 className="mt-2 font-display text-3xl text-foreground">{mode === "up" ? "Create account" : mode === "reset" ? "Reset password" : "Sign in"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{next.includes("#brain-code-registration") ? "Create or sign in to your account to control your LinkedIn-based Brain Code. You will return to your registration after signing in." : "Your account lets AI assistants you approve read your own Mindprints. Your access code still opens the workspace."}</p>
        </div>
        {mode !== "reset" && <div className="grid gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => social("google")} className="h-11 w-full">Continue with Google</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => social("lovable")} className="h-11 w-full">Continue with Lovable</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => social("microsoft")} className="h-11 w-full">Continue with Microsoft</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => social("apple")} className="h-11 w-full border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background">Continue with Apple</Button>
        </div>}
        <form onSubmit={submit} className="space-y-3">
          <input type="email" required autoComplete="email" aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          {mode !== "reset" && <input type="password" required minLength={8} autoComplete={mode === "up" ? "new-password" : "current-password"} aria-label="Password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
          <button disabled={busy} className="w-full rounded-md bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50">
            {busy ? "Working…" : mode === "up" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
          </button>
        </form>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          {mode !== "in" && <button type="button" className="hover:text-primary" onClick={() => setMode("in")}>Have an account? Sign in</button>}
          {mode !== "up" && <button type="button" className="hover:text-primary" onClick={() => setMode("up")}>Create an account</button>}
          {mode !== "reset" && <button type="button" className="hover:text-primary" onClick={() => setMode("reset")}>Forgot password?</button>}
        </div>
      </div>
    </main>
  );
}
