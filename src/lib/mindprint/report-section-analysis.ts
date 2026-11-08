/** Section-local analysis used by Easy Read and Chart View.
 * Never uses report-wide counts or fabricates values to fill a graphic.
 */
export type ChartPoint = { label: string; value: number; display: string; context: string };
export type SectionAnalysis = {
  title: string;
  simple: string[];
  caveats: string[];
  chart: { kind: "percent" | "money" | "stages" | "sources" | "claims"; title: string; points: ChartPoint[]; captions: string[] };
};
const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/^[•·–\-]\s*/, "").trim();
const first = (text: string, max = 180) => text.length > max ? text.slice(0, max).replace(/\s+\S*$/, "") + "…" : text;
const lessJargon = (text: string) => tidy(text)
  .replace(/\btriangulated\b/gi, "supported by several sources")
  .replace(/\bcalibrated probabilities\b/gi, "estimated likelihoods")
  .replace(/\bconversion friction\b/gi, "barriers that stop people taking the next step")
  .replace(/\battributable\b/gi, "linked to a source")
  .replace(/\boperational\b/gi, "day-to-day")
  .replace(/\bmitigation\b/gi, "risk reduction")
  .replace(/\bvalidate\b/gi, "check")
  .replace(/\bquantified\b/gi, "measured")
  .replace(/\bindicates\b/gi, "suggests")
  .replace(/\bimplications\b/gi, "what this could mean")
  .replace(/\butilize\b/gi, "use");
const uncertain = (s: string) => /\b(?:estimated|estimate|hypothes|unverified|not (?:proven|confirmed|verified|measured)|limited|uncertain|might|could|may |insufficient|missing sources|not a diagnosis|model.estimat)\b/i.test(s);
const terms = (s: string) => [...new Set((s.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter(v => !/^(their|there|where|which|these|those|would|could|should|about|report|section|sources|source|evidence|person|people|using)$/.test(v)))];
function keyLines(blocks: readonly string[]) {
  return [...new Set(blocks.flatMap(b => tidy(b).split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(tidy))
    .filter(s => s.length >= 24 && s.length <= 1600 && !/^(?:source:|http|www\.|view more|show more|listen|download)/i.test(s)))].slice(0, 90);
}
function labeledValue(line: string, offset: number, length: number) {
  const before = tidy(line.slice(Math.max(0, offset - 95), offset)).replace(/[,:;\-– ]+$/, "");
  const prefix = before.split(/[.;]/).pop() || "";
  const after = tidy(line.slice(offset + length, offset + length + 85));
  const fallback = tidy(line.slice(0, 85));
  return first(prefix.length >= 9 ? prefix : after.length >= 9 ? after : fallback, 76);
}
function numericPoints(lines: string[], kind: "percent" | "money") {
  const points: ChartPoint[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const regex = kind === "percent" ? /\b(\d{1,3}(?:\.\d+)?)\s*%/g : /\$\s?([\d,]+(?:\.\d+)?)(?:\s*(million|billion|thousand|[kmb]))?\b/gi;
    for (const match of line.matchAll(regex)) {
      const raw = Number(match[1].replace(/,/g, ""));
      const unit = kind === "money" ? (match[2] || "").toLowerCase() : "";
      const scale = unit === "billion" || unit === "b" ? 1e9 : unit === "million" || unit === "m" ? 1e6 : unit === "thousand" || unit === "k" ? 1e3 : 1;
      const value = raw * scale;
      if (!Number.isFinite(value) || value < 0 || (kind === "percent" && value > 100)) continue;
      const label = labeledValue(line, match.index || 0, match[0].length);
      const signature = label + ":" + value;
      if (seen.has(signature)) continue;
      seen.add(signature);
      points.push({ label, value, display: match[0], context: first(line, 260) });
      if (points.length >= 9) return points;
    }
  }
  return points;
}
export function analyzeReportSection(title: string, blocks: readonly string[], sources: readonly string[] = []): SectionAnalysis {
  const lines = keyLines(blocks);
  const headingTerms = new Set(terms(title));
  const ranked = lines.map((text, index) => ({
    text, index,
    score: (index < 5 ? 3 : 0) +
      terms(text).filter(t => headingTerms.has(t)).length * 2 +
      (/\b(?:because|means|shows|observed|found|suggests|conclusion|priority|key|pattern|indicates)\b/i.test(text) ? 2 : 0) +
      (/\b\d+(?:\.\d+)?%|\$[\d,]+/.test(text) ? 2 : 0) -
      (text.length > 400 ? 3 : 0),
  })).sort((a,b) => b.score - a.score || a.index - b.index);
  const main = (ranked.filter(v => !uncertain(v.text)).length ? ranked.filter(v => !uncertain(v.text)) : ranked)
    .slice(0, 4).sort((a,b) => a.index - b.index).map(v => first(lessJargon(v.text), 220));
  const caveats = lines.filter(uncertain).slice(0, 3).map(v => first(lessJargon(v), 230));
  const percent = numericPoints(lines, "percent");
  const money = numericPoints(lines, "money");
  const sourceList = [...new Set(sources.filter(url => /^https?:\/\//.test(url)))].slice(0, 10);
  const captions = lines.slice(0, 5).map(v => first(lessJargon(v), 180));
  let chart: SectionAnalysis["chart"];
  if (percent.length >= 2) {
    chart = { kind: "percent", title: "Percentages stated in this section", points: percent, captions };
  } else if (money.length >= 1) {
    chart = { kind: "money", title: "Dollar amounts stated in this section", points: money, captions };
  } else if (/\b(?:steps?|process|sequence|stage|workflow|plan|roadmap|strategy|meeting|timeline|implementation|priorities|actions)\b/i.test(title) && lines.length >= 2) {
    chart = { kind: "stages", title: "Section process, in reading order", points: lines.slice(0, 5).map((line, i) => ({ label: first(line, 105), value: i + 1, display: String(i + 1), context: line })), captions };
  } else if (sourceList.length) {
    chart = { kind: "sources", title: "Sources linked in this section", points: sourceList.map((url, i) => ({ label: url, value: i + 1, display: String(i + 1), context: url })), captions };
  } else {
    // Text-only content should show its own ideas as a relationship map,
    // never the same evidence-count bars copied onto every report section.
    chart = { kind: "claims", title: "Key ideas from this section", points: ranked.slice(0, 5).sort((a,b) => a.index - b.index).map((item, i) => ({
      label: first(lessJargon(item.text), 170), value: i + 1, display: String(i + 1), context: item.text,
    })), captions };
  }
  return { title, simple: main, caveats, chart };
}
