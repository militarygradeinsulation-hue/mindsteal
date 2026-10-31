import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set a new password — MINDPRINT" },
      { name: "description", content: "Choose a new password for your MINDPRINT account." },
      { property: "og:title", content: "Set a new password — MINDPRINT" },
      { property: "og:description", content: "Password reset for MINDPRINT by Aetheris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const router = useRouter();
  const recovery = typeof window !== "undefined" && window.location.hash.includes("type=recovery");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setError(error.message); return; }
    await router.navigate({ to: "/login", search: { next: "/settings" } });
  }

  return (
    <main className="min-h-screen grid place-items-center bg-background px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card/60 p-8 backdrop-blur">
        <h1 className="font-display text-3xl text-foreground">Set a new password</h1>
        {!recovery && <p className="text-sm text-muted-foreground">Open this page from the reset link in your email.</p>}
        <input type="password" required minLength={8} autoComplete="new-password" aria-label="New password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-md border border-input bg-background px-4 py-3 text-foreground outline-none focus:border-primary" />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button disabled={busy || !password} className="w-full rounded-md bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : "Save password"}</button>
      </form>
    </main>
  );
}
