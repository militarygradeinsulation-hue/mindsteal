import { useMemo, useState } from "react";
import { useStore } from "./store";
import { rankSavedCouncilPeople } from "./council-matching";
import type { CouncilRoleId } from "./council-roles";

/** Only identifiers leave the browser. The server independently verifies vault membership. */
export function CouncilPeoplePicker({
  roles, selectedIds, onChange, excludeId,
}: {
  roles: readonly CouncilRoleId[];
  selectedIds: readonly string[];
  onChange: (ids: string[]) => void;
  excludeId?: string;
}) {
  const mindprints = useStore(st => st.mindprints);
  const [idea, setIdea] = useState("");
  const [search, setSearch] = useState("");
  const matches = useMemo(() => rankSavedCouncilPeople(mindprints, roles, idea, excludeId), [mindprints, roles, idea, excludeId]);
  const results = matches.filter(p => !search.trim() ||
    [p.name, p.role, p.company].some(value => value.toLowerCase().includes(search.trim().toLowerCase()))).slice(0, 15);
  const remaining = Math.max(0, 5 - roles.length - selectedIds.length);
  const toggle = (id: string) => onChange(selectedIds.includes(id)
    ? selectedIds.filter(x => x !== id)
    : remaining > 0 ? [...selectedIds, id] : [...selectedIds]);

  return <section className="space-y-2 rounded border border-amber/30 p-2" aria-label="Saved Mindprint council members">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-mono text-[11px] font-semibold uppercase text-amber">Saved people / real evidence</h3>
      <span className="text-[10px] text-fg-muted">{roles.length + selectedIds.length}/5 total perspectives</span>
    </div>
    <p className="text-[11px] leading-4 text-fg-muted">
      Suggestions rank professional topics in your own saved Mindprints. They do not predict personality,
      compatibility, endorsement, or what someone privately thinks. Only synced profiles can join chat.
    </p>
    <input aria-label="Brainstorm topic" value={idea} onChange={e => setIdea(e.target.value)}
      placeholder="Topic, e.g. launch Mindprint" maxLength={180}
      className="w-full min-w-0 border border-line bg-panel-2 px-2 py-2 text-xs text-foreground placeholder:text-fg-dim" />
    <input aria-label="Find saved professional" value={search} onChange={e => setSearch(e.target.value)}
      placeholder="Find saved person by name or title" maxLength={100}
      className="w-full min-w-0 border border-line bg-panel-2 px-2 py-2 text-xs text-foreground placeholder:text-fg-dim" />
    <div className="max-h-52 space-y-2 overflow-y-auto">
      {!results.length && <p className="p-2 text-xs text-fg-muted">No saved Mindprints found. Save a real person's scan first.</p>}
      {results.map(match => {
        const selected = selectedIds.includes(match.id);
        return <button type="button" key={match.id} aria-pressed={selected}
          disabled={!selected && remaining === 0}
          onClick={() => toggle(match.id)}
          className={"w-full min-w-0 space-y-1 rounded border p-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-45 " +
            (selected ? "border-amber bg-amber/10" : "border-line hover:border-amber/60")}>
          <span className="flex items-center justify-between gap-2">
            <strong className="min-w-0 truncate text-foreground">{match.name}</strong>
            <span className="shrink-0 font-mono text-[10px] text-amber">{selected ? "Selected" : match.score ? "Signals " + match.score : "Manual"}</span>
          </span>
          <span className="block truncate text-[11px] text-fg-muted">{[match.role, match.company].filter(Boolean).join(" · ")}</span>
          <span className="block text-[11px] text-fg-muted">{match.reasons[0]}</span>
          {match.source && <span className="block line-clamp-2 text-[10px] text-fg-dim">
            Evidence: “{match.source.excerpt}” — {match.source.name}
          </span>}
        </button>;
      })}
    </div>
    {remaining === 0 && <p className="text-[11px] text-amber">Council full. Remove a specialist or person to add someone else.</p>}
  </section>;
}
