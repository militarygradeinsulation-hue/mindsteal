import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regenerateReport, mergeReports } from '../src/lib/mindprint/reports';
import type { AppState, Mindprint, ReportVersion } from '../src/lib/mindprint/types';
import { extractEvidence } from '../src/lib/mindprint/extract';

const text = { id: 'source', type: 'article' as const, name: 'Interview', text: 'We test a pilot before implementation and measure results.', date: '2026-10-20', observationType: 'user_provided' as const, reliability: 0.8 };
const mp: Mindprint = { id: 'person', subject: { name: 'Test', headline: '', role: '', company: '' }, sources: [text], evidence: [], goal: 'Understand', depth: 'Quick Scan', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', demo: false, favorite: true, pinned: false, tags: ['keep'], stakeholderRole: 'Unassigned', snapshots: [], crmStatus: 'not_synced' };
const report: ReportVersion = { id: 'saved', mindprintId: mp.id, version: 1, createdAt: '2026-10-01T00:00:00Z', overall: 0, evidenceCount: 0 };
const state = (): AppState => ({ mindprints: [structuredClone(mp)], reports: [structuredClone(report)], notes: [{ id: 'note', mindprintId: mp.id, author: 'Owner', text: 'Keep', createdAt: '', private: true }] } as AppState);
const now = '2026-10-21T16:00:00Z';

test('regeneration rebuilds a saved report at the same URL without adding a report', () => {
  const before = state(), serialized = JSON.stringify(before);
  const after = regenerateReport(before, 'saved', now, 'snapshot');
  assert.equal(after.reports.length, 1);
  assert.equal(after.reports[0].id, 'saved');
  assert.equal(after.reports[0].version, 2);
  assert.equal(after.reports[0].createdAt, report.createdAt);
  assert.equal(after.reports[0].updatedAt, now);
  assert.ok(after.reports[0].evidenceCount > 0);
  assert.equal(after.reports[0].evidenceCount, after.mindprints[0].evidence.length);
  assert.equal(after.mindprints[0].updatedAt, now);
  assert.equal(after.mindprints[0].snapshots.length, 1);
  assert.equal(JSON.stringify(before), serialized);
  assert.equal(after.notes, before.notes);
  assert.deepEqual(after.mindprints[0].sources, before.mindprints[0].sources);
});
test('repeated regeneration deduplicates evidence and increments beyond existing versions', () => {
  const before = state();
  before.reports.push({ ...report, id: 'other-version', version: 9 });
  before.mindprints[0].evidence = extractEvidence([text]);
  const after = regenerateReport(before, 'saved', now, 'snapshot');
  const again = regenerateReport(after, 'saved', '2026-10-21T17:00:00Z', 'snapshot2');
  assert.equal(after.reports[0].version, 10);
  assert.equal(again.reports[0].version, 11);
  assert.equal(after.mindprints[0].evidence.length, again.mindprints[0].evidence.length);
  assert.equal(again.reports[1], before.reports[1]);
});
test('regeneration preserves evidence with no remaining source document', () => {
  const before = state();
  const orphan = extractEvidence([{ ...text, id: 'older-source' }])[0];
  before.mindprints[0].evidence = [orphan];
  const after = regenerateReport(before, 'saved', now, 'snapshot');
  assert.ok(after.mindprints[0].evidence.some((e) => e.id === orphan.id));
});
test('missing reports or Mindprints produce errors without changing state', () => {
  const before = state(), serialized = JSON.stringify(before);
  assert.throws(() => regenerateReport(before, 'gone', now, 'snapshot'), /no longer exists/);
  assert.equal(JSON.stringify(before), serialized);
  before.mindprints = [];
  assert.throws(() => regenerateReport(before, 'saved', now, 'snapshot'), /Mindprint is missing/);
});
test('a late cloud response cannot overwrite a regenerated report, including legacy cloud records', () => {
  const fresh = { ...report, version: 2, updatedAt: now, evidenceCount: 12 };
  assert.equal(mergeReports([report], [fresh])[0], fresh);
  assert.equal(mergeReports([fresh], [report])[0], fresh);
  assert.equal(mergeReports([report], [fresh, { ...fresh, id: 'local-only' }]).length, 2);
});
