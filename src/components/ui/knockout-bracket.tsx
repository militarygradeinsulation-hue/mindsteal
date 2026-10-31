"use client";
// Adapted from the user's beui.dev knockout-bracket source. The computed
// feeder geometry and animated round paging are retained. Sports demo data
// is intentionally omitted; Mindprint supplies neutral, user-chosen options.
import { ChevronLeft, ChevronRight, Check, Shield } from "lucide-react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { useMemo, useState } from "react";
import { EASE_OUT } from "@/components/ui/knockout-bracket-utils/ease";
import { cn } from "@/lib/utils";

export type Team = { id?: string; name: string; logo?: string; code?: string };
export type MatchSide = { team: Team | null; score: number | null; penalties?: number | null };
export type Match = {
  id: string; date?: string; time?: string; status?: "finished" | "upcoming";
  home: MatchSide; away: MatchSide; winner?: "home" | "away"; badge?: string;
};
export type Round = { name: string; matches: Match[] };
export interface KnockoutBracketProps {
  rounds: Round[];
  initialRound?: number;
  thirdPlace?: Match;
  thirdPlaceLabel?: string;
  className?: string;
  ariaLabel?: string;
  scoreLabel?: string;
  onSelect?: (match: Match, side: "home" | "away") => void;
}
const CARD_W = 246, CARD_H = 160, GAP_X = 40, GAP_Y = 22;
const ROW = CARD_H + GAP_Y, COL_W = CARD_W + GAP_X;
const PAD_X = 8, PAD_Y = 12, HEADER_H = 48, VISIBLE_COLS = 3;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const colX = (r: number, page: number) => PAD_X + (r - page) * COL_W;
const inWindow = (r: number, page: number, columns: number) => r >= page && r < page + columns;
const REFLOW: Transition = { type: "spring", stiffness: 260, damping: 32, mass: 0.9, opacity: { duration: 0.28, ease: EASE_OUT } };
function initials(name: string) { return name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] ?? "").join("").toUpperCase(); }

function OptionRow({ side, chosen, disabled, hidden, scoreLabel, onChoose }: {
  side: MatchSide; chosen: boolean; disabled: boolean; hidden: boolean;
  scoreLabel: string; onChoose?: () => void;
}) {
  const name = side.team?.name ?? "Choose preceding option";
  const score = typeof side.score === "number" && Number.isFinite(side.score) ? side.score : null;
  const label = `${name}. ${score === null ? "No cited support available" : `${score} ${scoreLabel}`}${chosen ? ". Selected by you" : ""}`;
  const content = <>
    <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-panel-2 text-[10px] font-semibold text-fg" aria-hidden="true">{side.team ? initials(name) : <Shield className="size-3.5" />}</span>
    <span className="min-w-0 flex-1 break-words text-left text-[13px] font-medium leading-snug">{name}</span>
    <span className="shrink-0 font-mono text-xs tabular-nums" aria-hidden="true">{score ?? "—"}</span>
    <span className="w-3.5 shrink-0" aria-hidden="true">{chosen && <Check className="size-3.5" />}</span>
  </>;
  const classes = cn("flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5", chosen ? "bg-amber/15 text-amber" : "text-fg", disabled && "text-fg-dim", !disabled && onChoose && "hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber");
  return onChoose ? <button type="button" disabled={disabled} tabIndex={hidden ? -1 : 0} aria-pressed={chosen} aria-label={label} onClick={onChoose} className={classes}>{content}</button>
    : <div className={classes} aria-label={label}>{content}</div>;
}
function MatchCard({ match, visible, scoreLabel, onSelect }: { match: Match; visible: boolean; scoreLabel: string; onSelect?: KnockoutBracketProps["onSelect"] }) {
  const disabled = !match.home.team || !match.away.team;
  return <div className="rounded-xl border border-line bg-panel p-3 shadow-sm" style={{ width: CARD_W, height: CARD_H }}>
    <div className="mb-2 flex h-6 min-w-0 items-center justify-between gap-2 text-[10px]">
      <span className="min-w-0 truncate text-fg-dim">{[match.date, match.time].filter(Boolean).join(" · ") || "Evidence records"}</span>
      <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-fg-muted">{match.badge ?? (match.winner ? "Selected" : "Compare")}</span>
    </div>
    <div className="space-y-1">
      <OptionRow side={match.home} chosen={match.winner === "home"} disabled={disabled} hidden={!visible} scoreLabel={scoreLabel} onChoose={onSelect ? () => onSelect(match, "home") : undefined} />
      <OptionRow side={match.away} chosen={match.winner === "away"} disabled={disabled} hidden={!visible} scoreLabel={scoreLabel} onChoose={onSelect ? () => onSelect(match, "away") : undefined} />
    </div>
  </div>;
}
/** Empty rounds are safe, and shrinking the supplied draw cannot leave paging out of range. */
export function KnockoutBracket(props: KnockoutBracketProps) {
  if (!props.rounds.length) return <p className="rounded-lg border border-dashed border-line p-5 text-sm text-fg-muted">No comparisons available yet.</p>;
  return <BracketCanvas {...props} />;
}
function BracketCanvas({ rounds, initialRound = 0, thirdPlace, thirdPlaceLabel = "Other option", className, ariaLabel = "Decision comparison path", scoreLabel = "supporting evidence records", onSelect }: KnockoutBracketProps) {
  const reduce = useReducedMotion();
  const maxPage = Math.max(0, rounds.length - Math.min(2, rounds.length));
  const [requestedPage, setPage] = useState(() => clamp(initialRound, 0, maxPage));
  const page = clamp(requestedPage, 0, maxPage);
  const columns = Math.min(VISIBLE_COLS, rounds.length - page);
  const transition: Transition = reduce ? { duration: 0 } : REFLOW;
  const width = columns * CARD_W + (columns - 1) * GAP_X + PAD_X * 2;
  const { centers, height, connectors } = useMemo(() => {
    const cy: number[][] = new Array(rounds.length);
    cy[page] = rounds[page].matches.map((_, i) => PAD_Y + i * ROW + CARD_H / 2);
    for (let r = page + 1; r < rounds.length; r++) {
      const feeders = cy[r - 1], row: number[] = [];
      for (let k = 0; k < rounds[r].matches.length; k++) {
        const top = feeders[2 * k];
        row[k] = top == null ? (row[k - 1] == null ? PAD_Y + CARD_H / 2 : row[k - 1] + ROW) : (top + (feeders[2 * k + 1] ?? top)) / 2;
      }
      cy[r] = row;
    }
    for (let r = page - 1; r >= 0; r--) {
      const half = ROW / 2 ** (page - r + 1);
      cy[r] = rounds[r].matches.map((_, i) => (cy[r + 1][Math.floor(i / 2)] ?? PAD_Y) + (i % 2 === 0 ? -half : half));
    }
    const lines: { key: string; x: number; y: number; height: number; visible: boolean }[] = [];
    for (let r = 1; r < rounds.length; r++) rounds[r].matches.forEach((_, k) => {
      const top = cy[r - 1][2 * k] ?? cy[r][k], bottom = cy[r - 1][2 * k + 1] ?? top;
      lines.push({ key: `${r}-${k}`, x: colX(r - 1, page) + CARD_W, y: top, height: Math.max(0, bottom - top), visible: inWindow(r, page, columns) && inWindow(r - 1, page, columns) });
    });
    const lowest = Math.max(PAD_Y + CARD_H / 2, ...cy.slice(page, page + columns).flat());
    return { centers: cy, height: lowest + CARD_H / 2 + PAD_Y, connectors: lines };
  }, [rounds, page, columns]);
  return <div className={cn("w-full max-w-full overflow-x-auto overscroll-x-contain pb-3", className)} tabIndex={0} role="region" aria-label={`${ariaLabel}. Scroll horizontally on small screens.`}>
    <section className="relative mx-auto" aria-label={ariaLabel} style={{ width }}>
      <span className="sr-only" aria-live="polite">Showing {rounds.slice(page, page + columns).map(r => r.name).join(", ")}</span>
      <div className="relative" style={{ height: HEADER_H }}>
        <div className="absolute inset-0 overflow-hidden">{rounds.map((round, r) => <motion.div key={`${r}-${round.name}`} aria-hidden={!inWindow(r, page, columns)} initial={false} animate={{ x: colX(r, page), opacity: inWindow(r, page, columns) ? 1 : 0 }} transition={transition} style={{ width: CARD_W }} className="absolute left-0 top-0 flex h-full items-center justify-center px-10 text-center text-xs font-semibold text-fg">{round.name}</motion.div>)}</div>
        {page > 0 && <button type="button" className="absolute left-2 top-0 grid size-11 place-items-center rounded-full text-fg hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-amber" aria-label="Previous comparison rounds" onClick={() => setPage(page - 1)}><ChevronLeft className="size-5" /></button>}
        {page < maxPage && <button type="button" className="absolute right-2 top-0 grid size-11 place-items-center rounded-full text-fg hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-amber" aria-label="Next comparison rounds" onClick={() => setPage(page + 1)}><ChevronRight className="size-5" /></button>}
      </div>
      <motion.div className="relative overflow-hidden" initial={false} animate={{ height }} transition={transition} style={{ width }}>
        {connectors.map(line => <motion.div key={line.key} aria-hidden="true" initial={false} animate={{ x: line.x, y: line.y, height: line.height, opacity: line.visible ? 1 : 0 }} transition={transition} className="pointer-events-none absolute left-0 top-0 rounded-r-lg border-y border-r border-line-strong" style={{ width: GAP_X / 2 }}><span className="absolute left-full top-1/2 h-px bg-line-strong" style={{ width: GAP_X / 2 }} /></motion.div>)}
        {rounds.map((round, r) => <ul key={`${r}-${round.name}`} aria-label={round.name} aria-hidden={!inWindow(r, page, columns)} className="m-0 list-none p-0">{round.matches.map((match, k) => <motion.li key={match.id} initial={false} animate={{ x: colX(r, page), y: centers[r][k] - CARD_H / 2, opacity: inWindow(r, page, columns) ? 1 : 0 }} transition={transition} className="absolute left-0 top-0"><MatchCard match={match} visible={inWindow(r, page, columns)} scoreLabel={scoreLabel} onSelect={onSelect} /></motion.li>)}</ul>)}
      </motion.div>
      {thirdPlace && <div className="mt-6 border-t border-line pt-5"><p className="mb-3 text-xs text-fg-muted">{thirdPlaceLabel}</p><MatchCard match={thirdPlace} visible scoreLabel={scoreLabel} onSelect={onSelect} /></div>}
    </section>
  </div>;
}
export default KnockoutBracket;
