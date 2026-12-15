/** Section-local analysis used by Easy Read and Chart View.
 * Never uses report-wide counts or fabricates values to fill a graphic.
 */
export type ChartPoint = { label: string; value: number; display: string; context: string };
export type SectionAnalysis = {
  title: string;
  simple: string[];
  caveats: string[];
  chart: { kind: "percent" | "money" | "stages" | "sources" | "claims" | "mindmap" | "decision" | "signals" | "proof" | "risks" | "priorities" | "network"; title: string; points: ChartPoint[]; captions: string[] };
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
const uncertain = (s: string) => /\b(?:estimated|estimate|hypothes|unverified|not (?:been )?(?:proven|confirmed|verified|measured)|limited|uncertain|might|could|may |insufficient|missing sources|not a diagnosis|model.estimat)\b/i.test(s);
const terms = (s: string) => [...new Set((s.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter(v => !/^(their|there|where|which|these|those|would|could|should|about|report|section|sources|source|evidence|person|people|using)$/.test(v)))];
function keyLines(blocks: readonly string[]) {
  return [...new Set(blocks.flatMap(b => tidy(b).split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(tidy))
    .filter(s => (s.length >= 24 || (s.length >= 4 && /%|\$/.test(s))) && s.length <= 1600 && !/^(?:source:|http|www\.|view more|show more|listen|download)/i.test(s)))].slice(0, 90);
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
  // Produce a section-specific reading guide rather than simply copying the
  // first four paragraphs. Every sentence still originates in this section.
  const selected = new Set<number>();
  const take = (pattern: RegExp, label: string) => {
    const hit = ranked.find(v => !selected.has(v.index) && pattern.test(v.text));
    if (!hit) return "";
    selected.add(hit.index);
    return label + ": " + first(lessJargon(hit.text), 210);
  };
  const main: string[] = [
    take(/\b(?:found|shows|indicates|suggests|observed|documents|describes|appears|pattern|evidence)\b/i, "Main finding"),
    take(/\b(?:because|leads to|results? in|means|reduces|increases|limits|prevents|impact|consequence|risk|costs?)\b/i, "Why it matters"),
    take(/\b(?:check|verify|compare|review|recommend|should|next step|test|confirm|ask|look for|consider)\b/i, "What to check"),
  ].filter(Boolean);
  for (const v of ranked) {
    if (main.length >= 4) break;
    if (!selected.has(v.index)) { main.push(first(lessJargon(v.text), 210)); selected.add(v.index); }
  }
  const caveats = lines.filter(uncertain).slice(0, 3).map(v => first(lessJargon(v), 230));
  const percent = numericPoints(lines, "percent");
  const money = numericPoints(lines, "money");
  const sourceList = [...new Set(sources.filter(url => { try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; } }))].slice(0, 100);
  const sourceDomains = new Map<string, string[]>();
  for (const url of sourceList) { const host = new URL(url).hostname.replace(/^www\./, ""); sourceDomains.set(host, [...(sourceDomains.get(host) || []), url]); }
  const captions = lines.slice(0, 5).map(v => first(lessJargon(v), 180));
  let chart: SectionAnalysis["chart"];
  if (percent.length >= 1) {
    chart = { kind: "percent", title: "Percentages stated in this section", points: percent, captions };
  } else if (money.length >= 1) {
    chart = { kind: "money", title: "Dollar amounts stated in this section", points: money, captions };
  } else if (/\b(?:steps?|process|sequence|stage|workflow|plan|roadmap|strategy|meeting|timeline|implementation|priorities|actions)\b/i.test(title) && lines.length >= 2) {
    chart = { kind: "stages", title: "Section process, in reading order", points: lines.slice(0, 5).map((line, i) => ({ label: first(line, 105), value: i + 1, display: String(i + 1), context: line })), captions };
  } else if (sourceList.length && /source|evidence|appendix|citation|reference|research footprint/i.test(title)) {
    chart = { kind: "sources", title: "Source pages by website", points: [...sourceDomains].map(([host, urls]) => ({ label: host, value: urls.length, display: String(urls.length), context: urls.join("\n") })), captions };
  } else {
    // Narrative sections get distinct visual grammars. Every node is taken
    // from the selected section, not generated from a general personality tag.
    const lower = title.toLowerCase();
    const kind: SectionAnalysis["chart"]["kind"] =
      /decision|objection|question/i.test(lower) ? "decision" :
      /thinking|mindset|cognitive|attention/i.test(lower) ? "mindmap" :
      /communication|language|message|voice/i.test(lower) ? "signals" :
      /trust|proof|credibility|confidence/i.test(lower) ? "proof" :
      /risk|friction|contradiction|change/i.test(lower) ? "risks" :
      /priorit|focus|strategy/i.test(lower) ? "priorities" :
      /leadership|collaboration|stakeholder|relationship/i.test(lower) ? "network" : "claims";
    const titles: Record<string, string> = {
      decision: "Decision branches described in this section",
      mindmap: "Thinking pattern map from this section",
      signals: "Communication signals in the source text",
      proof: "Trust and proof statements in this section",
      risks: "Risk and friction signals to examine",
      priorities: "Focus areas mentioned in this section",
      network: "Leadership and relationship signals",
      claims: "Section evidence graph",
    };
    chart = { kind, title: titles[kind], points: ranked.slice(0, 6).sort((a,b) => a.index - b.index).map((item, i) => ({
      label: first(lessJargon(item.text), 170), value: i + 1, display: String(i + 1), context: item.text,
    })), captions };
  }
  return { title, simple: main, caveats, chart };
}
