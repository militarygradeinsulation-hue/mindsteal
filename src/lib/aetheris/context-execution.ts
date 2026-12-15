/**
 * Aetheris context and execution contract v0.2.
 * Adapters must already be authorized to read their application records.
 * The scope check is defense in depth, not an authentication mechanism.
 */
export type ContextRecord<K extends string = string> = {
  id: string;
  scope: string;
  kind: K;
  origin: string;
  provenance: "source-traceable" | "user-supplied" | "business-context" | "owner-context";
  title: string;
  body: string;
  url?: string;
};

export function collectScopedContext<K extends string>(
  scope: string, records: readonly ContextRecord<K>[], allowed: readonly K[],
): ContextRecord<K>[] {
  if (!scope) return [];
  const seen = new Set<string>();
  const out: ContextRecord<K>[] = [];
  for (const record of records) {
    if (record.scope !== scope || !allowed.includes(record.kind) || !record.body.trim() || !record.id) continue;
    const key = record.kind + ":" + record.id;
    if (seen.has(key)) continue;
    seen.add(key);
    let url: string | undefined;
    try {
      if (record.url) {
        const parsed = new URL(record.url);
        if (["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password) url = parsed.href;
      }
    } catch { /* preserve the record without an unsafe link */ }
    out.push({ ...record, title: record.title.slice(0, 200), origin: record.origin.slice(0, 180), body: record.body.slice(0, 1800), url });
  }
  return out;
}

export type StepReceipt = {
  id: string; label: string; status: "complete" | "failed" | "blocked";
  detail: string; elapsedMs: number;
};
export type LocalStep<S> = {
  id: string; label: string;
  run: (state: S) => { state: S; detail: string };
};
export type LocalExecution<S> =
  | { ok: true; state: S; receipts: StepReceipt[] }
  | { ok: false; receipts: StepReceipt[] };

/** Runs only registered synchronous, read-only transforms. Never executes
 * model-generated code, network requests or actions with external effects. */
export function runLocalPlan<S>(initial: S, steps: readonly LocalStep<S>[], clock = Date.now): LocalExecution<S> {
  const receipts: StepReceipt[] = [];
  let state = initial;
  let failed = false;
  for (const step of steps) {
    if (failed) {
      receipts.push({ id: step.id, label: step.label, status: "blocked", detail: "Earlier step did not finish.", elapsedMs: 0 });
      continue;
    }
    const start = clock();
    try {
      const result = step.run(state);
      state = result.state;
      receipts.push({ id: step.id, label: step.label, status: "complete", detail: result.detail, elapsedMs: Math.max(0, clock() - start) });
    } catch {
      failed = true;
      // Do not expose source content, tokens or stack traces in the UI.
      receipts.push({ id: step.id, label: step.label, status: "failed", detail: "This step could not finish. Review the inputs and try again.", elapsedMs: Math.max(0, clock() - start) });
    }
  }
  return failed ? { ok: false, receipts } : { ok: true, state, receipts };
}
