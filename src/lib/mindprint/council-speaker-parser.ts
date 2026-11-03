export interface SpeakerTurn {
  speaker: string;
  kind: "specialist" | "summary";
  content: string;
}
/** Pure parser so the chat UI can render persisted expert exchanges as cards. */
export function splitCouncilSpeakers(text: string): SpeakerTurn[] {
  const header = /^###\s+(.{2,110}?)\s+·\s+AI\s+(specialist|summary)\s*$/gim;
  const hits = [...text.matchAll(header)];
  if (!hits.length) return [];
  return hits.map((hit, i) => {
    const start = (hit.index ?? 0) + hit[0].length;
    const end = i + 1 < hits.length ? (hits[i + 1].index ?? text.length) : text.length;
    return { speaker: hit[1].trim(), kind: hit[2].toLowerCase() === "summary" ? "summary" : "specialist", content: text.slice(start, end).trim() };
  });
}
