import type { CompanyGoldenReport, GoldenFinding, GoldenLeak } from "./types";

/** Bounds keep uploaded reports small inside the synced vault; raw files are never stored. */
const MAX = { text: 2000, short: 240, findings: 40, leaks: 40, list: 12, reports: 20 };
const str = (v: unknown, n = MAX.short) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
const list = (v: unknown) => (Array.isArray(v) ? v.map(x => str(typeof x === "string" ? x : (x as { text?: unknown; summary?: unknown })?.text ?? (x as { summary?: unknown })?.summary)).filter(Boolean).slice(0, MAX.list) : []);

export type GoldenDraft = Omit<CompanyGoldenReport, "id" | "fileName" | "format" | "version" | "uploadedAt">;

function finding(raw: unknown): GoldenFinding | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title ?? r.name);
  if (!title) return null;
  const c = num(r.confidence);
  return { title, summary: str(r.summary ?? r.description, MAX.text), confidence: c === undefined ? undefined : c > 1 ? Math.min(100, c) / 100 : c, verified: r.verified === true, evidence: list(r.evidence), recommendations: list(r.recommendations) };
}
function leak(raw: unknown): GoldenLeak | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = str(r.name ?? r.title);
  if (!name) return null;
  return { name, rootCause: str(r.rootCause, MAX.text) || undefined, annualLow: num(r.annualLow), annualHigh: num(r.annualHigh) };
}

/** Normalizes the Aetheris Command NormalizedReport shape. Missing values stay missing — nothing is estimated. */
export function normalizeGoldenJson(input: unknown): GoldenDraft {
  const root = (input && typeof input === "object" && "report" in (input as object) ? (input as { report: unknown }).report : input) as Record<string, unknown> | null;
  if (!root || typeof root !== "object" || Array.isArray(root)) throw new Error("Golden Report JSON must be an object.");
  const findings = (Array.isArray(root.findings) ? root.findings : []).map(finding).filter((x): x is GoldenFinding => !!x).slice(0, MAX.findings);
  const leaks = (Array.isArray(root.leaks) ? root.leaks : []).map(leak).filter((x): x is GoldenLeak => !!x).slice(0, MAX.leaks);
  const executiveSummary = str(root.executiveSummary ?? root.summary, MAX.text);
  if (!findings.length && !leaks.length && !executiveSummary) throw new Error("No findings, leaks or executive summary found in this report.");
  return { companyName: str(root.companyName) || undefined, title: str(root.title) || "Golden Report", executiveSummary, findings, leaks, exposureLow: num(root.exposureLow), exposureHigh: num(root.exposureHigh) };
}

/** Structure-only parse of text/Markdown: headings and bullets. Dollar figures are kept only when literally written. */
export function normalizeGoldenText(text: string): GoldenDraft {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) { try { return normalizeGoldenJson(JSON.parse(trimmed)); } catch { /* fall through to text */ } }
  const lines = trimmed.split(/\r?\n/).map(l => l.trim());
  if (lines.join("").length < 40) throw new Error("No readable text found. Scanned/image PDFs are not supported — upload JSON, TXT or a text-selectable PDF.");
  let title = "", section = "", summary: string[] = [];
  const findings: GoldenFinding[] = [], leaks: GoldenLeak[] = [];
  for (const line of lines) {
    if (!line) continue;
    const heading = line.match(/^#{1,6}\s+(.*)$/)?.[1] ?? (/^[A-Z][A-Za-z &/-]{2,60}:?$/.test(line) && line.split(" ").length <= 6 ? line.replace(/:$/, "") : null);
    if (heading) { if (!title) title = heading; section = heading.toLowerCase(); continue; }
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)?.[1];
    if (bullet && /leak|exposure|loss/.test(section)) {
      const m = bullet.match(/\$\s?([\d,.]+)\s*(k|m)?\s*(?:[-–to]+\s*\$?\s?([\d,.]+)\s*(k|m)?)?/i);
      const val = (d?: string, u?: string) => d ? Number(d.replace(/,/g, "")) * (u?.toLowerCase() === "m" ? 1e6 : u?.toLowerCase() === "k" ? 1e3 : 1) : undefined;
      leaks.push({ name: str(bullet.split(/[:—-]/)[0]) || str(bullet), rootCause: str(bullet, MAX.text), annualLow: num(val(m?.[1], m?.[2])), annualHigh: num(val(m?.[3], m?.[4] ?? m?.[2])) });
    } else if (bullet && /finding|issue|risk|observation/.test(section)) {
      const [t, ...rest] = bullet.split(/:\s+/);
      findings.push({ title: str(t), summary: str(rest.join(": "), MAX.text), verified: false, evidence: [], recommendations: [] });
    } else if (bullet && /recommend/.test(section) && findings.length) {
      findings[findings.length - 1].recommendations.push(str(bullet));
    } else if (/summary|overview/.test(section) || (!section && summary.join(" ").length < MAX.text)) summary.push(line);
  }
  const executiveSummary = str(summary.join(" "), MAX.text);
  if (!findings.length && !leaks.length && !executiveSummary) throw new Error("Could not find report structure.");
  return { title: str(title) || "Golden Report", executiveSummary, findings: findings.slice(0, MAX.findings), leaks: leaks.slice(0, MAX.leaks) };
}

export function sanitizeGoldenReports(value: unknown): CompanyGoldenReport[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap(raw => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const id = str(r.id); if (!id || ids.has(id)) return [];
    try {
      const d = normalizeGoldenJson(r);
      ids.add(id);
      const format = (["json", "txt", "md", "pdf"] as const).find(f => f === r.format) ?? "json";
      // Keep explicitly linked people and library provenance across vault saves.
      // Previously the sanitizer discarded these fields, so attachments disappeared
      // from person dashboards after a reload even though the reports still existed.
      const references = (value: unknown) => Array.isArray(value)
        ? [...new Set(value.filter((entry): entry is string => typeof entry === "string").map(entry => str(entry, 500)).filter(Boolean))].slice(0, 100)
        : [];
      return [{
        ...d, id, fileName: str(r.fileName) || "report", format,
        version: typeof r.version === "number" ? r.version : 1,
        uploadedAt: str(r.uploadedAt),
        ...(references(r.matchedMindprintIds).length ? { matchedMindprintIds: references(r.matchedMindprintIds) } : {}),
        ...(typeof r.sourceScanId === "string" ? { sourceScanId: str(r.sourceScanId, 500) } : {}),
        ...(typeof r.sourceArchiveId === "string" ? { sourceArchiveId: str(r.sourceArchiveId, 500) } : {}),
        ...(typeof r.sourceCompanyId === "string" ? { sourceCompanyId: str(r.sourceCompanyId, 500) } : {}),
        ...(typeof r.sourceDomain === "string" ? { sourceDomain: str(r.sourceDomain, 500) } : {}),
        ...(typeof r.sourceUrl === "string" ? { sourceUrl: str(r.sourceUrl, 1000) } : {}),
        ...(references(r.sourceContactNames).length ? { sourceContactNames: references(r.sourceContactNames) } : {}),
        ...(references(r.sourceContactEmails).length ? { sourceContactEmails: references(r.sourceContactEmails) } : {}),
        ...(typeof r.deletedAt === "string" ? { deletedAt: r.deletedAt } : {}),
      }];
    } catch { return []; }
  }).slice(-MAX.reports);
}

/** Next version number for a re-upload of the same file name. */
export function nextGoldenVersion(existing: CompanyGoldenReport[] | undefined, fileName: string) {
  return 1 + Math.max(0, ...(existing ?? []).filter(r => r.fileName === fileName).map(r => r.version));
}


function moneyValue(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === "string") {
    const cleaned = v.replace(/[$,\s]/g, "").toLowerCase();
    const m = cleaned.match(/^([\d.]+)([km])?$/);
    if (!m) return undefined;
    const base = Number(m[1]); if (!Number.isFinite(base) || base < 0) return undefined;
    return base * (m[2] === "m" ? 1e6 : m[2] === "k" ? 1e3 : 1);
  }
  return undefined;
}

/** Converts the live 14-chapter Aetheris forensic report into the Company Mindprint evidence shape. */
export function normalizeLiveGoldenReport(input: unknown, companyName?: string): GoldenDraft {
  const root = (input && typeof input === "object" && "report" in (input as Record<string, unknown>)
    ? (input as { report: unknown }).report
    : input) as Record<string, unknown> | null;
  if (!root || typeof root !== "object" || Array.isArray(root)) throw new Error("Golden Report scan returned no report.");

  const chapters = Array.isArray(root.chapters) ? root.chapters : [];
  const findings: GoldenFinding[] = chapters.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const title = str(r.title ?? r.slug ?? "Finding");
    const evidence = Array.isArray(r.evidence)
      ? r.evidence.flatMap((e) => {
          if (!e || typeof e !== "object") return [];
          const x = e as Record<string, unknown>;
          const line = [str(x.label), str(x.value, MAX.text)].filter(Boolean).join(": ");
          return line ? [line] : [];
        }).slice(0, MAX.list)
      : [];
    const todo = r.what_to_do && typeof r.what_to_do === "object" ? r.what_to_do as Record<string, unknown> : {};
    const recommendations = ["this_week", "this_month", "this_quarter"]
      .flatMap((k) => list(todo[k]))
      .slice(0, MAX.list);
    const summary = [str(r.verdict, MAX.text), str(r.what_we_found, MAX.text), str(r.why_its_leaking, MAX.text)]
      .filter(Boolean).join(" ");
    if (!title && !summary) return [];
    return [{ title: title || "Finding", summary, verified: false, evidence, recommendations }];
  }).slice(0, MAX.findings);

  const topLeaks = Array.isArray(root.top_leaks) ? root.top_leaks : [];
  const leaks: GoldenLeak[] = topLeaks.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const name = str(r.name ?? r.title);
    if (!name) return [];
    return [{
      name,
      rootCause: str(r.summary, MAX.text) || undefined,
      annualLow: moneyValue(r.dollars_low),
      annualHigh: moneyValue(r.dollars_high),
    }];
  }).slice(0, MAX.leaks);

  const overall = root.overall_leakage && typeof root.overall_leakage === "object"
    ? root.overall_leakage as Record<string, unknown> : {};
  const executiveSummary = str(root.executive_summary ?? root.executiveSummary ?? root.summary, MAX.text);

  if (!findings.length && !leaks.length && !executiveSummary) throw new Error("The completed scan did not contain usable Golden Report content.");

  return {
    companyName: str(companyName) || undefined,
    title: "Golden Report",
    executiveSummary,
    findings,
    leaks,
    exposureLow: moneyValue(overall.annual_low ?? overall.low ?? overall.dollars_low),
    exposureHigh: moneyValue(overall.annual_high ?? overall.high ?? overall.dollars_high),
  };
}
