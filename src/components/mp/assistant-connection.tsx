import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountLink, linkAccountToCode, unlinkAccount } from "@/lib/mindprint/account-link.functions";
import { Panel, btnGhost, btnPrimary } from "./kit";

type AccountLink = { linked: boolean; linkedAt: string | null; matchesThisCode: boolean };

/** Links a sign-in account to the access code unlocked in this browser so approved AI assistants can read this vault. */
export function AssistantConnection() {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [link, setLink] = useState<AccountLink | null>(null);
  const [busy, setBusy] = useState(false);
  const fetchLink = useServerFn(getAccountLink);
  const doLink = useServerFn(linkAccountToCode);
  const doUnlink = useServerFn(unlinkAccount);

  useEffect(() => {
    const load = async (signedIn: boolean) => {
      if (!signedIn) { setLink(null); setReady(true); return; }
      try { setLink(await fetchLink()); } catch { setLink(null); }
      setReady(true);
    };
    void supabase.auth.getUser().then(({ data }) => { setEmail(data.user?.email ?? null); void load(!!data.user); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setEmail(session?.user.email ?? null); void load(!!session);
    });
    return () => data.subscription.unsubscribe();
  }, [fetchLink]);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await action(); setLink(await fetchLink()); toast.success(ok); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return (
    <Panel title="AI assistant connection" eyebrow="ChatGPT, Claude and other assistants">
      <p className="text-sm text-fg-muted">Sign in to an account and link it to the access code you're using now. Assistants you approve can then read this code's Mindprints and company workspaces. They can't edit anything, and other codes stay private.</p>
      {!ready ? <p className="mt-3 text-xs text-fg-dim">Checking…</p> : !email ? (
        <Link to="/login" search={{ next: "/settings" }} className={`${btnPrimary} mt-3 inline-block`}>Sign in or create account</Link>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          <p className="text-fg-dim">Signed in as <span className="text-fg">{email}</span></p>
          {link?.linked && link.matchesThisCode && <p className="text-amber">Linked to this access code{link.linkedAt ? ` since ${new Date(link.linkedAt).toLocaleDateString()}` : ""}.</p>}
          {link?.linked && !link.matchesThisCode && <p className="text-fg-muted">This account is linked to a different access code. Linking here will switch it to this one.</p>}
          {!link?.linked && <p className="text-fg-muted">Not linked yet.</p>}
          <div className="flex flex-wrap gap-2">
            {!(link?.linked && link.matchesThisCode) && <button disabled={busy} className={btnPrimary} onClick={() => run(() => doLink(), "Account linked to this access code.")}>Link to this access code</button>}
            {link?.linked && <button disabled={busy} className={btnGhost} onClick={() => run(() => doUnlink(), "Account unlinked.")}>Unlink</button>}
            <button disabled={busy} className={btnGhost} onClick={() => void supabase.auth.signOut()}>Sign out</button>
          </div>
          <p className="text-xs text-fg-dim">To connect an assistant, add this app's address followed by /mcp as a connector, then approve it on the MINDPRINT screen that opens.</p>
        </div>
      )}
    </Panel>
  );
}
