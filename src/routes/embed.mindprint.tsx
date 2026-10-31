import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowRight, ExternalLink, Fingerprint, LockKeyhole, Network, ShieldCheck } from "lucide-react";
import { checkUnlocked } from "@/lib/gate.functions";
import { autofillFromLinkedIn, type AutofillResult } from "@/lib/mindprint/autofill.functions";
import { hasMatchingLinkedInSource, normalizeLinkedIn } from "@/lib/mindprint/public-report";
import { buildQuickMindmap, completeEmbedMindprint, makeEmbedMindprint, mergeEmbedSubmission, type QuickMindmap } from "@/lib/mindprint/embed-mindmap";
import { loadVault, saveVault } from "@/lib/mindprint/vault.functions";

export const Route = createFileRoute("/embed/mindprint")({
  beforeLoad: async ({ location }) => {
    const { unlocked } = await checkUnlocked();
    if (!unlocked) throw redirect({ to: "/unlock", search: { next: location.href } });
  },
  head: () => ({
    meta: [
      { title: "LinkedIn Quick Mindmap — MINDPRINT by Aetheris" },
      { name: "description", content: "Authorized LinkedIn profile scan and instant save to your private Mindprint library." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: EmbeddedMindprint,
});

const inputStyle = "w-full rounded-md border border-[#624330] bg-[#101010] px-4 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#dda16f]";
const micro = "font-mono text-[10px] uppercase tracking-[.16em] text-[#da9b6b]";

function EmbeddedMindprint() {
  const [url, setUrl] = useState("");
  const [consent, setConsent] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [name, setName] = useState("");
  const [profileText, setProfileText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [map, setMap] = useState<QuickMindmap | null>(null);

  async function scan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setStatus("");
    setMap(null);
    if (!consent) {
      setError("Permission to analyze and save this person's professional text is required.");
      return;
    }
    const profileUrl = normalizeLinkedIn(url);
    if (!profileUrl) {
      setError("Enter a LinkedIn profile URL, such as linkedin.com/in/username.");
      return;
    }
    if (profileText.trim() && profileText.trim().length < 100) {
      setError("Paste at least 100 characters of attributable professional writing.");
      return;
    }
    setBusy(true);
    try {
      let result: AutofillResult;
      if (profileText.trim()) {
        result = {
          ok: true,
          name: name.trim() || "Profile holder (unverified)",
          role: "Not established",
          company: "Not established",
          headline: "User-provided professional text; identity not independently verified",
          about: profileText.trim(),
          posts: [], searched: 0, dossier: null, photoUrl: null,
          sources: [{ kind: "linkedin", url: profileUrl,
            title: "User-provided profile text (not independently retrieved)", excerpts: [profileText.trim()] }],
        };
      } else {
        setStatus("Checking attributable public sources linked to this exact LinkedIn profile…");
        result = await autofillFromLinkedIn({ data: { url: profileUrl } });
        if (!result.ok || !hasMatchingLinkedInSource(profileUrl, result)) {
          setManualOpen(true);
          setError("LinkedIn did not expose enough attributable text to verify this profile. Paste an authorized About section or professional post below and rescan. Nothing has been saved.");
          return;
        }
      }
      const now = new Date().toISOString();
      const id = "mp_embed_" + crypto.randomUUID();
      const incoming = completeEmbedMindprint(makeEmbedMindprint(profileUrl, result, now, id));
      if (!incoming.evidence.length) {
        setManualOpen(true);
        setError("The available writing contains no identifiable professional communication signals. Add more authorized source text to build an evidence-backed map. Nothing has been saved.");
        return;
      }
      setStatus("Saving the evidence and source links to your real Mindprint workspace…");
      // Cloud vault is read after enrichment, not before, to avoid overwriting
      // concurrent changes made while a scan was running.
      const { json, user } = await loadVault();
      if (!user) throw new Error("Your Mindprint access code expired. Open the full app and unlock it again.");
      const remote = json ? JSON.parse(json) as unknown : null;
      const merged = mergeEmbedSubmission(remote, incoming, now);
      if (merged.created) {
        const saved = await saveVault({ data: { state: merged.state } });
        if (!saved.ok) throw new Error("Mindprint could not confirm the cloud save. Please unlock and retry.");
      }
      const savedPerson = merged.created
        ? incoming
        : merged.state.mindprints.find(person => person.id === merged.id) ?? incoming;
      setMap({ ...buildQuickMindmap(savedPerson, true, !merged.created), id: merged.id });
      // Notify the parent website about successful completion only; never send the
      // person, source links, report data, thinking signals or any private vault content.
      if (typeof window !== "undefined" && window.parent !== window) {
        window.parent.postMessage(
          { type: "aetheris:mindprint-completed", version: 1 },
          "https://aetheris-research.lovable.app",
        );
      }
      setStatus(merged.created
        ? "Saved to your Mindprint library in Website submissions."
        : "Already in your Mindprint library. No duplicate was created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The scan could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-[#090909] px-3 py-5 text-white sm:px-5 sm:py-7">
    <div className="mx-auto max-w-4xl overflow-hidden rounded-lg border border-[#775039] bg-[#0e0d0c] shadow-2xl">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#523a2b] bg-[#10100f] px-5 py-5 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center border border-[#bf8357] text-[#e6ab78]"><Fingerprint size={22} /></span>
          <div>
            <p className={micro}>MINDPRINT SOFTWARE / AETHERIS</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Quick LinkedIn Mindmap</h1>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 border border-[#47352c] px-2.5 py-1.5 font-mono text-[10px] text-white/60"><LockKeyhole size={12} />Private workspace</span>
      </header>

      <form onSubmit={scan} className="space-y-4 px-5 py-6 sm:px-7">
        <div>
          <label className={micro} htmlFor="mindprint-linkedin-url">LinkedIn profile URL</label>
          <input id="mindprint-linkedin-url" type="url" inputMode="url" autoComplete="url" required
            value={url} onChange={event => setUrl(event.target.value)}
            placeholder="https://www.linkedin.com/in/username"
            className={inputStyle + " mt-2"} />
        </div>
        <label className="flex items-start gap-3 text-xs leading-6 text-white/75">
          <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#c78e65]" />
          <span>I own this profile or have permission to analyze its professional content and save it to the private Mindprint workspace.</span>
        </label>
        <button type="button" className="text-xs text-[#e8ad84] underline underline-offset-4"
          onClick={() => setManualOpen(open => !open)}>
          {manualOpen ? "Hide additional profile text" : "LinkedIn restricted the profile? Add authorized text"}
        </button>
        {manualOpen && <div className="space-y-3 border border-[#54402f] p-4">
          <label htmlFor="mindprint-subject-name" className={micro}>Name (if known and verified by you)</label>
          <input id="mindprint-subject-name" className={inputStyle} value={name}
            onChange={event => setName(event.target.value)} placeholder="Person's name (optional)" maxLength={120} />
          <label htmlFor="mindprint-source-text" className={micro}>Profile About section or professional writing</label>
          <textarea id="mindprint-source-text" className={inputStyle + " min-h-28 resize-y"}
            value={profileText} onChange={event => setProfileText(event.target.value)}
            maxLength={5000} placeholder="Paste attributable professional writing with permission. At least 100 characters." />
          <p className="text-[11px] leading-5 text-white/60">Pasted material is explicitly labeled user-provided. It is never represented as an independently retrieved LinkedIn source.</p>
        </div>}
        <button type="submit" disabled={!consent || busy}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded bg-[#ca895b] px-5 font-semibold text-black hover:bg-[#e2a879] disabled:cursor-not-allowed disabled:opacity-50">
          <Network size={17} />{busy ? "Building and saving…" : "Scan, map and save to Mindprint"}<ArrowRight size={16}/>
        </button>
        {status && <p role="status" className="flex items-center gap-2 text-xs leading-5 text-[#e6b184]"><ShieldCheck size={15} className="shrink-0"/>{status}</p>}
        {error && <p role="alert" className="border border-red-700/70 bg-red-950/20 p-3 text-xs leading-6 text-red-200">{error}</p>}
      </form>

      {map ? <section className="border-t border-[#664631] px-5 py-6 sm:px-7" aria-label="Your quick Mindprint mindmap">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={micro}>Source-aware quick map</p>
            <h2 className="mt-2 text-2xl font-semibold">{map.name}</h2>
            <p className="mt-1 text-xs leading-5 text-white/65">{map.role} · {map.company}</p>
          </div>
          <span className="border border-[#b58158] px-3 py-2 text-xs font-semibold text-[#ebbb96]">Saved <ShieldCheck className="ml-1 inline h-4 w-4"/></span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[[map.sources, "Sources"], [map.signals, "Signals"], [map.confidence, "Confidence"]].map(([value,label]) =>
            <div key={label} className="min-w-0 border border-[#493428] bg-[#14110f] p-3">
              <div className="break-words text-base font-semibold text-[#efba91]">{value}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wider text-white/60">{label}</div>
            </div>)}
        </div>
        <div className="relative mt-5">
          <div className="mx-auto mb-4 w-fit border border-[#d79866] bg-[#29190e] px-6 py-3 text-center">
            <Fingerprint size={20} className="mx-auto text-[#e8ad84]" />
            <p className="mt-1 text-sm font-semibold">Professional profile</p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-[#e8ad84]">Evidence network</p>
          </div>
          <div className="mx-auto h-5 w-px bg-[#91603e]" aria-hidden="true"/>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {map.nodes.map((node, index) => <article key={node.id}
              className="relative flex min-h-32 flex-col border border-[#684731] bg-[#17120f] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#efb78c]">{node.label}</h3>
                <span className="text-[10px] text-white/55">{node.evidenceCount} signals</span>
              </div>
              <p className="line-clamp-4 text-xs leading-6 text-white/85">{node.detail}</p>
              {node.source && <p className="mt-auto pt-3 text-[10px] text-white/50">
                {node.sourceUrl ? <a href={node.sourceUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-[#efb78c]">{node.source}</a> : node.source}
              </p>}
              <div className="absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border border-[#9a6544] bg-[#ca895b]" aria-hidden="true"/>
            </article>)}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-[11px] leading-6 text-white/60">These are hypotheses from observable professional writing, not a clinical psychological assessment or a prediction of behavior.</p>
          <a href={"/mindprints/" + encodeURIComponent(map.id)} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 border border-[#cb926b] px-4 py-2 text-xs font-semibold text-[#efb78c] hover:bg-[#261810]">Open saved Mindprint <ExternalLink size={14}/></a>
        </div>
        <div className="mt-6 border border-[#b58158] bg-[#17110d] p-5 sm:p-6">
          <p className={micro}>After your Mindprint + Business X-Ray</p>
          <h3 className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">
            Connect with us to see how these work together.
          </h3>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">
            Mindprint provides evidence-backed human context. Business X-Ray identifies operational friction.
            Discuss both with Aetheris to examine possible connections and what the evidence supports.
            Your Mindprint scan is not shared automatically.
          </p>
          <a href="https://aetheris-research.lovable.app/connect" target="_blank" rel="noopener noreferrer"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded bg-[#ca895b] px-4 py-3 text-center text-sm font-semibold text-black transition-colors hover:bg-[#e2a879] sm:w-auto">
            Connect With Us to See How These Work Together <ExternalLink size={16}/>
          </a>
        </div>
      </section> : <div className="border-t border-[#4b3427] px-5 py-4 text-xs leading-6 text-white/60 sm:px-7">
        The visual map appears here after a successful, confirmed save. Source-limited scans are not presented as personality facts.
      </div>}
      <footer className="border-t border-[#342820] px-5 py-3 text-center text-[10px] text-white/45">Mindprint by Aetheris · Uses your private Mindprint workspace · Public profiles may restrict source access</footer>
    </div>
  </main>;
}
