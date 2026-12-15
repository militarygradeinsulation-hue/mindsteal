import type { Mindprint } from "@/lib/mindprint/types";
import { identityFor, type IdentityCandidate } from "@/lib/mindprint/identity-resolution";
import { setState } from "@/lib/mindprint/store";

/** Apply the chosen identity as the anchor. Weak pages re-resolve on next render. */
export function applyIdentity(mp: Mindprint, c: IdentityCandidate) {
  setState(s => ({ ...s, mindprints: s.mindprints.map(m => m.id !== mp.id ? m : {
    ...m, subject: { ...m.subject, company: c.organization, role: c.role, headline: `${c.role} at ${c.organization}`,
      ...(c.location ? { location: c.location } : {}) }, updatedAt: new Date().toISOString(),
  }) }));
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/**
 * Shown only when weak name-in-URL pages describe more than one person and no
 * employer, role or exact-profile anchor can choose. Nothing from those pages
 * enters the report until the owner picks.
 */
export function IdentityPicker({ mp, onPicked }: { mp: Mindprint; onPicked?: () => void }) {
  const r = identityFor(mp);
  if (!r.candidates.length || r.confirmed.size) return null;
  return <section className="no-print mb-5 rounded-lg border border-amber/60 bg-panel p-4">
    <h3 className="text-sm font-semibold">{r.candidates.length > 1 ? `${r.candidates.length} different people named ${mp.subject.name} were found` : `Confirm this is ${mp.subject.name}`}</h3>
    <p className="mt-1 text-xs leading-5 text-fg-muted">Pick the right person. Pages about anyone else stay out of the report.</p>
    <div className="mt-3 grid gap-2 md:grid-cols-2">
      {r.candidates.map(c => <button key={c.organization} type="button" onClick={() => { applyIdentity(mp, c); onPicked?.(); }}
        className="min-w-0 rounded border border-line p-3 text-left hover:border-amber">
        <div className="text-sm font-medium">{c.role} · {c.organization}</div>
        {c.location && <div className="text-xs text-fg-muted">{c.location}</div>}
        <div className="mt-1 truncate font-mono text-[10px] text-fg-dim">{c.sourceUrls.map(host).join(" · ")}</div>
      </button>)}
    </div>
  </section>;
}
