import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type AuthDetails = {
  client?: { name?: string; client_name?: string; redirect_uri?: string; redirect_uris?: string[] } | null;
  redirect_uri?: string;
  scope?: string;
  redirect_url?: string;
  redirect_to?: string;
};
type Decision = { data: { redirect_url?: string; redirect_to?: string } | null; error: { message: string } | null };
type OAuthApi = {
  getAuthorizationDetails(id: string): Promise<{ data: AuthDetails | null; error: { message: string } | null }>;
  approveAuthorization(id: string): Promise<Decision>;
  denyAuthorization(id: string): Promise<Decision>;
};
const oauth = () => (supabase.auth as unknown as { oauth: OAuthApi }).oauth;

const SCOPE_LABELS: Record<string, string> = { openid: "Confirm who you are", email: "Share your email address", profile: "Share your basic profile" };

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // SSR has no localStorage session and would redirect signed-in users.
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Connect an assistant — MINDPRINT" },
      { name: "description", content: "Approve or deny an AI assistant's access to your MINDPRINT account." },
      { property: "og:title", content: "Connect an assistant — MINDPRINT" },
      { property: "og:description", content: "Authorization for MINDPRINT by Aetheris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("This connection link is missing its authorization ID. Start the connection again from your assistant.");
    const { data } = await supabase.auth.getSession();
    const next = location.pathname + location.searchStr;
    if (!data.session) throw redirect({ to: "/login", search: { next } });
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.search).get("authorization_id")!;
    const { data, error } = await oauth().getAuthorizationDetails(authorizationId);
    if (error) throw new Error(error.message || "This authorization request has expired or is invalid.");
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    return data;
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <main className="min-h-screen grid place-items-center bg-background px-6">
      <div className="w-full max-w-md rounded-xl border border-border bg-card/60 p-8">
        <h1 className="font-display text-2xl text-foreground">Couldn't load this connection request</h1>
        <p className="mt-3 text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
        <p className="mt-3 text-sm text-muted-foreground">Start the connection again from your assistant.</p>
      </div>
    </main>
  ),
});

function Consent() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState<string>("");
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setAccount(data.user?.email ?? "")); }, []);

  const name = details?.client?.name ?? details?.client?.client_name ?? "An assistant";
  const redirectUri = details?.redirect_uri ?? details?.client?.redirect_uri ?? details?.client?.redirect_uris?.[0];
  let domain = "";
  try { domain = redirectUri ? new URL(redirectUri).host : ""; } catch { domain = ""; }
  const scopes = (details?.scope ?? "").split(/\s+/).filter(Boolean);

  async function decide(approve: boolean) {
    setBusy(true); setError(null);
    try {
      const { data, error } = approve ? await oauth().approveAuthorization(authorization_id) : await oauth().denyAuthorization(authorization_id);
      if (error) throw new Error(error.message);
      const target = data?.redirect_url ?? data?.redirect_to;
      if (!target) throw new Error("No redirect was returned. Start the connection again.");
      window.location.href = target;
    } catch (err) {
      setBusy(false);
      setError(`${approve ? "Approval" : "Cancelling"} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function switchAccount() {
    await supabase.auth.signOut();
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  }

  return (
    <main className="min-h-screen grid place-items-center bg-background px-6 py-10">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card/60 p-8 backdrop-blur">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Connection request</p>
          <h1 className="mt-2 font-display text-3xl text-foreground">Connect {name} to MINDPRINT</h1>
          {domain && <p className="mt-1 font-mono text-xs text-muted-foreground">Returns to {domain}</p>}
        </div>
        <p className="text-sm text-foreground">This lets {name} use MINDPRINT as you. It can read the Mindprints and company workspaces linked to your account. It cannot edit or delete anything.</p>
        {scopes.length > 0 && <ul className="space-y-1 text-sm text-muted-foreground">
          {scopes.map((s: string) => <li key={s}>• {SCOPE_LABELS[s] ?? `Additional permission requested: ${s}`}</li>)}
        </ul>}
        <p className="text-xs text-muted-foreground">This does not bypass MINDPRINT's permissions. Only the access code linked to your account in Settings is reachable.</p>
        {account && <p className="text-xs text-muted-foreground">Signed in as {account} · <button className="text-primary hover:underline" onClick={switchAccount}>Switch account</button></p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <button disabled={busy} onClick={() => decide(true)} className="rounded-md bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Working…" : "Approve"}</button>
          <button disabled={busy} onClick={() => decide(false)} className="rounded-md border border-border py-3 text-foreground disabled:opacity-50">Cancel connection</button>
        </div>
      </div>
    </main>
  );
}
