/**
 * Portable, deterministic evidence-review contract. Differences are review
 * candidates, not proof of a contradiction, causation or an individual's beliefs.
 */
export type RecordedValue = {
  scope: string; subject: string; field: string; value: string;
  sourceKey: string; sourceName: string; quote: string; url?: string;
};
export type ValueComparison = {
  subject: string; field: string; records: RecordedValue[];
};
export const normalizedValue = (s: string) => s.toLowerCase().replace(/\s+/g," ").trim();

export function compareRecordedValues(scope: string, rows: readonly RecordedValue[]): ValueComparison[] {
  const groups = new Map<string, RecordedValue[]>();
  for (const r of rows) {
    if (!scope || r.scope !== scope || !r.sourceKey || !r.subject.trim() || !r.field.trim() || !r.value.trim() || !r.quote.trim()) continue;
    const key = normalizedValue(r.subject) + "|" + normalizedValue(r.field);
    const group = groups.get(key) ?? [];
    if (!group.some(x => x.sourceKey === r.sourceKey && normalizedValue(x.value) === normalizedValue(r.value)))
      group.push(r);
    groups.set(key,group);
  }
  const out: ValueComparison[] = [];
  for (const records of groups.values()) {
    // Require different literal values from different captured sources.
    // Different URLs still do not establish independent authorship.
    if (!records.some(a => records.some(b => a.sourceKey !== b.sourceKey && normalizedValue(a.value) !== normalizedValue(b.value)))) continue;
    const selected: RecordedValue[] = [];
    const seen = new Set<string>();
    for (const row of records) {
      const key = normalizedValue(row.value);
      if (seen.has(key)) continue;
      seen.add(key); selected.push(row);
    }
    // If first-seen values are from the same source, choose a genuine cross-source pair.
    if (new Set(selected.map(r=>r.sourceKey)).size < 2) {
      const first = records.find(a=>records.some(b=>a.sourceKey!==b.sourceKey && normalizedValue(a.value)!==normalizedValue(b.value)))!;
      const second = records.find(b=>first.sourceKey!==b.sourceKey && normalizedValue(first.value)!==normalizedValue(b.value))!;
      selected.splice(0,selected.length,first,second);
    }
    out.push({subject:records[0].subject,field:records[0].field,records:selected.slice(0,4)});
  }
  return out.slice(0,8);
}

export type ReviewGap<A extends string> = {
  id: string; title: string; detail: string; importance: "blocking" | "review" | "optional";
  suggestedAction: A; question: string;
};
export type ActionRule<A extends string> = {
  action: A; label: string; mode: "local" | "review" | "provider";
  available: boolean; reason: string;
};
export function recommendNextAction<A extends string>(
  allowed: readonly A[], gaps: readonly ReviewGap<A>[], rules: readonly ActionRule<A>[],
): ActionRule<A> | null {
  const rank = {blocking:0,review:1,optional:2};
  const candidates = rules.filter(rule=>rule.available && allowed.includes(rule.action));
  const ordered = [...gaps].sort((a,b)=>rank[a.importance]-rank[b.importance]);
  for (const gap of ordered) {
    const candidate = candidates.find(rule=>rule.action===gap.suggestedAction);
    if (candidate) return {...candidate,reason:gap.detail+" "+candidate.reason};
  }
  // Default to a local action before provider use. Recommendations never execute.
  return candidates.find(rule=>rule.mode==="local") ?? candidates.find(rule=>rule.mode==="review") ?? null;
}
