import { reportPdfBytes, type ReportBlock } from "./report-mobile-export";

type Any = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").trim();
const label = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());

/** The I Model as a readable document: sections, sentences and bullets in
 * place of the machine-oriented lines of the TXT and JSON exports. */
export function iModelPdfBlocks(data: Any): ReportBlock[] {
  const b: ReportBlock[] = [];
  const add = (kind: ReportBlock["kind"], text: unknown) => { const t = s(text); if (t) b.push({ kind, text: t }); };
  const identity = (data.identity ?? {}) as Any;
  add("title", "I Model: " + s(identity.name));
  add("caption", "Mindprint I Model · exported " + s(data.exportedAt).slice(0, 10) + " · profile updated " + s(data.profileUpdated).slice(0, 10));

  add("heading", "How to use this file");
  for (const g of (data.guide as unknown[]) ?? []) add("bullet", "- " + s(g));

  add("heading", "Saved profile");
  for (const [k, v] of Object.entries(identity)) if (s(v)) add("body", label(k) + ": " + s(v));

  const brain = data.brainSignature as Any | undefined;
  if (brain?.code) {
    add("heading", "Human intelligence formula");
    add("body", brain.code);
    for (const t of (brain.terms as Any[]) ?? []) {
      add("subheading", s(t.code) + " · " + s(t.label));
      add("body", t.description);
      for (const p of (t.supporting as Any[]) ?? []) add("bullet", "- \u201c" + s(p.passage) + "\u201d " + (p.source ? "(" + s(p.source) + ")" : ""));
    }
    add("caption", brain.note);
  }
  if (s(data.userProvidedContext)) { add("heading", "Added by the user"); add("body", data.userProvidedContext); }
  if (s(data.professionalSummary)) { add("heading", "Professional background"); add("body", data.professionalSummary); }

  const trail = (data.lifeTrail as Any[]) ?? [];
  if (trail.length) {
    add("heading", "4D Life Trail");
    for (const m of trail) {
      const when = s(m.eventDate) || s(m.period) || (m.sourceLinkedYear ? String(m.sourceLinkedYear) : "Undated");
      add("subheading", when + " · " + s(m.title));
      add("body", m.event);
      for (const k of ["context", "statedReason", "alternatives", "outcome"] as const) if (s(m[k])) add("bullet", "- " + label(k) + ": " + s(m[k]));
      if (s(m.source) || s(m.url)) add("caption", "Source " + [s(m.source), s(m.url)].filter(Boolean).join(" · "));
    }
  }

  const hyps = (data.hypotheses as Any[]) ?? [];
  if (hyps.length) {
    add("heading", "Interpretations to check");
    add("caption", "Hypotheses from the person's professional writing, each with the passages behind it. Not a psychological assessment.");
    for (const h of hyps) {
      add("subheading", (s(h.lens) ? s(h.lens) + ": " : "") + s(h.interpretation));
      for (const c of (h.supporting as Any[]) ?? []) add("bullet", "- Supports: \u201c" + s(c.passage) + "\u201d" + (s(c.url) ? " (" + s(c.url) + ")" : ""));
      for (const c of (h.contrary as Any[]) ?? []) add("bullet", "- Against: \u201c" + s(c.passage) + "\u201d" + (s(c.url) ? " (" + s(c.url) + ")" : ""));
    }
  }

  const ev = (data.evidence as Any[]) ?? [];
  add("heading", "Source passages by topic");
  if (!ev.length) add("body", "No attributable passages saved. Ask for confirmation.");
  const byTopic = new Map<string, Any[]>();
  for (const e of ev) { const k = s(e.category) || "Other"; byTopic.set(k, [...(byTopic.get(k) ?? []), e]); }
  for (const [topic, rows] of byTopic) {
    add("subheading", label(topic));
    for (const e of rows) add("bullet", "- \u201c" + s(e.passage) + "\u201d (" + s(e.id) + (s(e.source) ? ", " + s(e.source) : "") + ")");
  }

  const sources = (data.sources as Any[]) ?? [];
  if (sources.length) {
    add("heading", "Source index");
    for (const x of sources) add("bullet", "- " + s(x.ref) + "  " + s(x.name) + " (" + [s(x.type), s(x.captureDate)].filter(Boolean).join(", ") + ")" + (s(x.url) ? "  " + s(x.url) : ""));
  }

  const priv = data.privateRecords as Any | undefined;
  if (priv) {
    add("heading", "Private observations");
    add("caption", "Confirm interpretations with the person.");
    for (const [group, rows] of Object.entries(priv)) {
      if (!Array.isArray(rows) || !rows.length) continue;
      add("subheading", label(group));
      for (const r of rows as Any[]) add("bullet", "- " + Object.entries(r).filter(([k, v]) => s(v) && !/^(id|updatedAt|linkedMoment|target)$/.test(k)).map(([k, v]) => label(k) + ": " + s(v)).join(" · "));
    }
  }
  return b;
}

export function iModelPdfFile(data: Any, filename: string): File {
  const bytes = reportPdfBytes(iModelPdfBlocks(data), "I Model · " + s((data.identity as Any)?.name));
  const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
  return new File([buffer], filename.replace(/\.(txt|json)$/, "") + ".pdf", { type: "application/pdf" });
}
