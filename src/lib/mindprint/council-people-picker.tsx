import { useMemo, useState } from "react";
import { useStore } from "./store";
import { rankSavedCouncilPeople } from "./council-matching";
import { COUNCIL_ROLES, type CouncilRoleId } from "./council-roles";

/** Only identifiers leave the browser. The server independently verifies vault membership. */
export function CouncilPeoplePicker({
  roles, selectedIds, onChange, excludeId, disabled = false,
}: {
  roles: readonly CouncilRoleId[];
  selectedIds: readonly string[];
  onChange: (ids: string[]) => void;
  excludeId?: string;
  disabled?: boolean;
}) {
  const mindprints = useStore(st => st.mindprints);
  const [idea, setIdea] = useState("");
  const [search, setSearch] = useState("");
  const [expertise, setExpertise] = useState<CouncilRoleId | "">("");
  const matches = useMemo(() => rankSavedCouncilPeople(
    mindprints, expertise ? [expertise] : roles, idea, excludeId,
  ), [mindprints, roles, expertise, idea, excludeId]);
  const filtered = matches.filter(p => !search.trim() ||
    [p.name, p.role, p.company].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const results = filtered.slice(0, 15);
  const remaining = Math.max(0, 5 - roles.length - selectedIds.length);
  const suggestedIds = filtered.filter(p => p.score > 0 && !selectedIds.includes(p.id))
    .slice(0, remaining).map(p => p.id);
  const remove = (id: string) => { if (!disabled) onChange(selectedIds.filter(x => x !== id)); };
  const toggle = (id: string) => {
    if (disabled) return;
    if (selectedIds.includes(id)) remove(id);
    else if (remaining > 0) onChange([...selectedIds, id]);
  };

  return <section className="min-w-0 space-y-2 rounded border border-amber/30 p-2" aria-label="Saved Mindprint council members">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-mono text-[11px] font-semibold uppercase text-amber">Saved people / real evidence</h3>
      <span className="shrink-0 text-[10px] text-fg-muted" aria-live="polite">{roles.length + selectedIds.length}/5 total perspectives</span>
    </div>
    <p className="text-[11px] leading-4 text-fg-muted">
      Find professional expertise in your saved scans. Views in chat are AI simulations,
      not the person's participation or endorsement. Only synced profiles can join.
    </p>
    {/* Keep selected people visible even when search, ranking or the saved library changes. */}
    {selectedIds.length > 0 && <div className="space-y-1" aria-label="Selected council people">
      {selectedIds.map(id => {
        const person = matches.find(p => p.id === id);
        const label = person?.name || "Unavailable saved profile";
        return <div key={id} className="flex min-w-0 items-center gap-2 border border-amber/40 p-2 text-xs">
          <span className="min-w-0 flex-1 truncate text-foreground">{label}</span>
          <button type="button" disabled={disabled} onClick={() => remove(id)}
            aria-label={"Remove " + label + " from council"}
            className="shrink-0 px-1 py-1 text-amber hover:underline disabled:opacity-50">Remove</button>
        </div>;
      })}
      <button type="button" disabled={disabled} onClick={() => onChange([])}
        className="text-[11px] text-amber hover:underline disabled:opacity-50">Clear saved people</button>
    </div>}
    <label className="block space-y-1 text-[11px] text-fg-muted">
      <span>Find a type of professional (does not use a council seat)</span>
      <select aria-label="Professional expertise to find" value={expertise} disabled={disabled}
        onChange={e => setExpertise(e.target.value as CouncilRoleId | "")}
        className="w-full min-w-0 border border-line bg-panel-2 px-2 py-2 text-xs text-foreground">
        <option value="">Match selected specialist topics</option>
        {COUNCIL_ROLES.map(role => <option key={role.id} value={role.id}>{role.title}</option>)}
      </select>
    </label>
    <input aria-label="Brainstorm topic for matching" value={idea} onChange={e => setIdea(e.target.value)}
      placeholder="Match a topic, e.g. launch Mindprint" maxLength={180} disabled={disabled}
      className="w-full min-w-0 border border-line bg-panel-2 px-2 py-2 text-xs text-foreground placeholder:text-fg-dim" />
    <input aria-label="Find saved professional" value={search} onChange={e => setSearch(e.target.value)}
      placeholder="Find saved person by name or title" maxLength={100} disabled={disabled}
      className="w-full min-w-0 border border-line bg-panel-2 px-2 py-2 text-xs text-foreground placeholder:text-fg-dim" />
    <button type="button" disabled={disabled || !suggestedIds.length}
      onClick={() => onChange([...selectedIds, ...suggestedIds])}
      className="w-full border border-amber/40 p-2 text-left text-xs text-amber disabled:opacity-50">
      Add top matches to available seats ({suggestedIds.length})
    </button>
    <div className="max-h-52 space-y-2 overflow-y-auto overscroll-contain">
      {!matches.length && <p className="p-2 text-xs text-fg-muted">No other saved profiles are available. Save a person's scan first.</p>}
      {matches.length > 0 && !results.length && <p className="p-2 text-xs text-fg-muted">No people match this search. Clear the name filter to see your saved profiles.</p>}
      {results.map(match => {
        const selected = selectedIds.includes(match.id);
        return <button type="button" key={match.id} aria-pressed={selected}
          disabled={disabled || (!selected && remaining === 0)}
          onClick={() => toggle(match.id)}
          className={"w-full min-w-0 space-y-1 rounded border p-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-45 " +
            (selected ? "border-amber bg-amber/10" : "border-line hover:border-amber/60")}>
          <span className="flex items-center justify-between gap-2">
            <strong className="w-0 min-w-0 flex-1 truncate text-foreground">{match.name}</strong>
            <span className="shrink-0 font-mono text-[10px] text-amber">{selected ? "Selected" : match.score ? "Relevance " + match.score + "/100" : "Manual"}</span>
          </span>
          <span className="block truncate text-[11px] text-fg-muted">{[match.role, match.company].filter(Boolean).join(" / ")}</span>
          <span className="block text-[11px] text-fg-muted">{match.reasons[0]}</span>
          {match.source && <span className="block line-clamp-2 text-[10px] text-fg-dim">
            Evidence: {match.source.excerpt} - {match.source.name}
          </span>}
        </button>;
      })}
    </div>
    {filtered.length > results.length && <p className="text-[10px] text-fg-muted">Showing the top 15. Refine the name or title filter for more people.</p>}
    <p className="text-[10px] text-fg-dim">Relevance is topic overlap, not confidence, compatibility or a prediction. Enter your actual brainstorming request in the chat below.</p>
    {remaining === 0 && <p className="text-[11px] text-amber">Council full. Remove a specialist or person to add someone else.</p>}
  </section>;
}
