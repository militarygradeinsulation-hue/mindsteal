/** Resolve a displayed name only from the exact profile's title or main heading.
 * A compact URL handle and arbitrary mentions in page prose are not identities. */
export function exactProfileName(title = "", text = ""): string {
  const prefix = text.slice(0, 6000);
  const headings = [
    title,
    /^Title:\s*(.+)$/im.exec(prefix)?.[1] ?? "",
    /^#\s+(.+)$/m.exec(prefix)?.[1] ?? "",
    /^([^\n]+)\n={3,}\s*$/m.exec(prefix)?.[1] ?? "",
  ];
  for (const heading of headings) {
    const name = heading.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\*\*|__/g, "").replace(/\s*\|\s*LinkedIn.*$/i, "")
      .split(/\s[-–—|]\s/)[0].trim();
    const words = name.split(/\s+/);
    if (words.length < 2 || words.length > 5 || name.length < 5 ||
        /\b(?:linkedin|login|sign\s+in|sign\s+up|log\s+in|join\s+now|join\s+linkedin|experience|education|public\s+profile|page\s+not\s+found|security\s+verification|people\s+also\s+viewed|access\s+denied|just\s+a\s+moment|too\s+many\s+requests|service\s+unavailable|bad\s+gateway|internal\s+server\s+error|request\s+blocked|not\s+found|rate\s+limit|forbidden)\b/i.test(name)) continue;
    if (words.every(word => /^[\p{L}\p{M}][\p{L}\p{M}.'’\-]*$/u.test(word))) return name;
  }
  return "";
}

const HANDLE_PREFIXES = new Set(["", "the", "its", "im", "iam", "mr", "mrs", "ms", "dr", "real", "hey", "hi", "just", "official"]);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Signed-out LinkedIn shows surnames shortened ("Joseph T."). Rebuild the full
 * name only when the submitted profile handle itself contains the shown first
 * name followed by a surname starting with the shown initial
 * (thejosephtoney + "Joseph T." -> "Joseph Toney"). Otherwise an abbreviated
 * name is not a usable research identity and "" is returned.
 */
export function fullProfileName(name: string, slug: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  if (words.length < 2 || !/^\p{L}\.?$/u.test(last)) return name.trim();
  const initial = last.charAt(0).toLowerCase();
  const first = words[0].toLowerCase().replace(/[^a-z]/g, "");
  const handle = slug.toLowerCase().replace(/-[0-9a-f]{5,}$/i, "").replace(/\d+/g, "");
  if (first.length < 2 || !handle) return "";
  const tokens = handle.split(/[-_.]+/).filter(Boolean);
  if (tokens.length > 1) {
    const i = tokens.indexOf(first);
    const surname = i >= 0 ? tokens.slice(i + 1).find(t => t.length > 1 && t.startsWith(initial)) : undefined;
    return surname ? cap(words[0]) + " " + cap(surname) : "";
  }
  const compact = tokens[0] ?? "";
  const at = compact.indexOf(first);
  if (at < 0 || !HANDLE_PREFIXES.has(compact.slice(0, at))) return "";
  const rest = compact.slice(at + first.length);
  return rest.length > 1 && rest.startsWith(initial) ? cap(words[0]) + " " + cap(rest) : "";
}

/** The exact profile can contain education/career sections in its middle. */
export function sourceTextForExtraction(text: string, attribution?: string): string {
  if (attribution === "exact_linkedin") return text.slice(0, 24000);
  return text.length <= 10500 ? text : text.slice(0, 5400) + "\n\n[Later portions of same source]\n" + text.slice(-5000);
}
