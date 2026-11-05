import { useState } from "react";
import { toast } from "sonner";
import { Linkedin } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Panel, btnGhost, btnPrimary, inputCls } from "@/components/mp/kit";
import { getLinkedInProfile, postToLinkedIn } from "@/lib/mindprint/linkedin.functions";
import { audit, setState, useStore } from "@/lib/mindprint/store";
import { cn } from "@/lib/utils";

export function LinkedInProfileSync() {
  const fetchProfile = useServerFn(getLinkedInProfile);
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState<{ name: string; email: string; picture: string } | null>(null);
  const sync = async () => {
    setBusy(true);
    try {
      const p = await fetchProfile();
      setProfile(p);
      if (p.name) setState((st) => ({ ...st, settings: { ...st.settings, userName: p.name } }));
      audit("Synced owner profile from LinkedIn");
      toast.success("Profile synced from LinkedIn");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "LinkedIn sync failed");
    } finally { setBusy(false); }
  };
  return (
    <Panel title="LinkedIn account" eyebrow="Your own profile only">
      <p className="text-sm text-fg-muted">Pull your verified name and photo from your connected LinkedIn account. This never reads other people's profiles.</p>
      {profile && <div className="mt-3 flex items-center gap-3">
        {profile.picture && <img src={profile.picture} alt={profile.name} className="h-12 w-12 rounded-full border border-line object-cover" />}
        <div className="min-w-0"><div className="truncate text-sm">{profile.name}</div><div className="truncate font-mono text-xs text-fg-dim">{profile.email}</div></div>
      </div>}
      <button type="button" className={cn(btnGhost, "mt-3")} disabled={busy} onClick={() => void sync()}>
        <Linkedin className="h-4 w-4" />{busy ? "Syncing…" : "Sync from LinkedIn"}
      </button>
    </Panel>
  );
}

export function ShareToLinkedIn({ subjectName, isSelf, signals }: { subjectName: string; isSelf: boolean; signals: string[] }) {
  const post = useServerFn(postToLinkedIn);
  const userName = useStore((s) => s.settings.userName);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Only a self-report names the subject; drafts about other people stay anonymous
  // so a behavioral analysis is never published about someone without consent.
  const draft = isSelf
    ? `I ran my own MINDPRINT evidence review.\n\nWhat the public record says about how I appear to work:\n${signals.slice(0, 3).map((s) => `• ${s}`).join("\n")}\n\nNot who I am — the patterns behind how I communicate and decide.\n\n#MINDPRINT #Aetheris`
    : `Before a big meeting, I stopped guessing.\n\nMINDPRINT turns public professional communication into evidence-backed hypotheses about how someone prefers to receive information and make decisions — every claim cited, every inference scored.\n\nWe don't tell you who someone is. We show you the patterns behind how they appear to think, communicate, and decide.\n\n#MINDPRINT #Aetheris`;
  const [text, setText] = useState(draft);
  const submit = async () => {
    setBusy(true);
    try {
      await post({ data: { text } });
      audit("Posted to LinkedIn", isSelf ? subjectName : "Anonymous report teaser");
      toast.success("Posted to your LinkedIn feed");
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "LinkedIn post failed");
    } finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" className={btnGhost} onClick={() => { setText(draft); setOpen(true); }}><Linkedin className="h-4 w-4" />Share to LinkedIn</button>
      {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Share to LinkedIn">
        <div className="w-full max-w-lg border border-line bg-panel p-5">
          <div className="eyebrow">Post as {userName || "you"} · public</div>
          <p className="mt-2 text-xs text-fg-muted">{isSelf ? "This draft uses your own report." : `This draft does not name ${subjectName} or include their findings. Edit freely before posting.`}</p>
          <textarea className={cn(inputCls, "mt-3 min-h-56")} value={text} maxLength={2900} onChange={(e) => setText(e.target.value)} />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
            <button type="button" className={btnPrimary} onClick={() => void submit()} disabled={busy || !text.trim()}>{busy ? "Posting…" : "Post to LinkedIn"}</button>
          </div>
        </div>
      </div>}
    </>
  );
}
