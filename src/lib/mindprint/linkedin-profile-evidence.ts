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
      .split(/\s[-–—|]\s/)[0].trim()
      // LinkedIn names commonly include credentials (e.g. "Nidal Hamida, AIA").
      // Strip ONLY recognized trailing professional designations, never arbitrary
      // words or location fragments, before validating the displayed name.
      .replace(/(?:,\s*(?:AIA|FAIA|NCARB|RIBA|RA|PE|P\\.E\\.|MBA|CPA|CFA|CFP|PMP|CISSP|Ph\\.?D\\.?|M\\.?D\\.?|M\\.?Arch|JD|J\\.D\\.|RN|DDS|DVM|Esq\\.?|LEED\s+AP(?:\s+BD\\+C)?))+\s*$/i, "").trim();
    const words = name.split(/\s+/);
    if (words.length < 2 || words.length > 5 || name.length < 5 ||
        /\b(?:linkedin|login|sign\s+in|sign\s+up|log\s+in|join\s+now|join\s+linkedin|experience|education|public\s+profile|page\s+not\s+found|security\s+verification|people\s+also\s+viewed|access\s+denied|just\s+a\s+moment|too\s+many\s+requests|service\s+unavailable|bad\s+gateway|internal\s+server\s+error|request\s+blocked|not\s+found|rate\s+limit|forbidden)\b/i.test(name)) continue;
    if (words.every(word => /^[\p{L}\p{M}][\p{L}\p{M}.'’\-]*$/u.test(word))) return name;
  }
  return "";
}

/** LinkedIn shows logged-out visitors "Joseph T.". Complete the surname from
 * the submitted handle only when the handle literally contains the first name
 * followed by a surname starting with that initial (thejosephtoney → Toney). */
export function completeTruncatedName(name: string, slug: string): string {
  const m = /^([\p{L}][\p{L}'’-]+)\s+([\p{L}])\.?$/u.exec(name.trim());
  if (!m || !slug) return name;
  const first = m[1]!, initial = m[2]!.toLowerCase();
  const handle = slug.toLowerCase().replace(/-[0-9a-f]{5,}$/, "").replace(/[^a-z]/g, "");
  const at = handle.indexOf(first.toLowerCase());
  if (at < 0) return name;
  const rest = handle.slice(at + first.length);
  if (rest.length < 2 || rest[0] !== initial) return name;
  return first + " " + rest[0]!.toUpperCase() + rest.slice(1);
}

/** The exact profile can contain education/career sections in its middle. */
export function sourceTextForExtraction(text: string, attribution?: string): string {
  if (attribution === "exact_linkedin") return text.slice(0, 24000);
  return text.length <= 10500 ? text : text.slice(0, 5400) + "\n\n[Later portions of same source]\n" + text.slice(-5000);
}
