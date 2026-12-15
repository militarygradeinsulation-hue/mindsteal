import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addReportVersion, quickReportContent, regenerateReport, reportFormat } from '../src/lib/mindprint/reports';
import type { AppState, Mindprint, ReportVersion } from '../src/lib/mindprint/types';
import type { Dossier } from '../src/lib/mindprint/dossier';

const mp: Mindprint = { id: 'person', subject: { name: 'Test', headline: '', role: '', company: '' }, sources: [], evidence: [], goal: 'Understand', depth: 'Quick Scan', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: 'Unassigned', snapshots: [], crmStatus: 'not_synced' } as Mindprint;
const legacy: ReportVersion = { id: 'old', mindprintId: 'person', version: 1, createdAt: '2026-10-01T00:00:00Z', overall: 40, evidenceCount: 3 };
const state = (): AppState => ({ mindprints: [structuredClone(mp)], reports: [structuredClone(legacy)] } as AppState);
const input = (id: string, format: 'quick' | 'full') => ({ id, mindprintId: 'person', format, now: '2026-10-30T00:00:00Z', overall: 50, evidenceCount: 4 });

test('legacy reports without format render as Full', () => {
  assert.equal(reportFormat(legacy), 'full');
  assert.equal(reportFormat({ format: 'quick' }), 'quick');
});

test('quick and full versions append without overwriting or mutating Mindprints', () => {
  const before = state(); const mpJson = JSON.stringify(before.mindprints); const repJson = JSON.stringify(before.reports);
  const a = addReportVersion(before, input('q', 'quick'));
  const b = addReportVersion(a, input('f', 'full'));
  assert.deepEqual(b.reports.map((r) => [r.id, r.version, r.format]), [['f', 3, 'full'], ['q', 2, 'quick'], ['old', 1, undefined]]);
  assert.equal(JSON.stringify(before.reports), repJson);
  assert.equal(JSON.stringify(b.mindprints), mpJson);
});

test('regenerating a quick report keeps its format', () => {
  const s = addReportVersion(state(), input('q', 'quick'));
  assert.equal(regenerateReport(s, 'q', '2026-10-31T00:00:00Z', 'snap').reports.find((r) => r.id === 'q')?.format, 'quick');
});

test('quick content handles missing dossier and undefined arrays', () => {
  assert.deepEqual(quickReportContent(undefined), { inferences: [], mindset: [] });
  const d = { inferences: [{ claim: 'Prefers pilots', category: 'risk', basis: 'triangulated', reasoning: 'r', wouldChangeIf: 'w' }], mindset: { coreBeliefs: ['Measure it'] } } as unknown as Dossier;
  const c = quickReportContent(d);
  assert.deepEqual(c.inferences, []);
  assert.deepEqual(c.mindset, [{ key: 'coreBeliefs', label: 'Core beliefs', items: ['Measure it'] }]);
});

test('quick content preserves cited conclusions while omitting uncalibrated probabilities', () => {
  const q = { text: 'We pilot each workflow with a small team before deploying it across the organization.', sourceUrl: 'https://example.com/a' };
  const d = { inferences: [1, 2, 3].map((n) => ({ claim: `Pilot workflow before wider deployment ${n}`, category: 'x', basis: 'direct', probability: n * 10, reasoning: 'r', chain: ['a', 'b'], supporting: [q], contradicting: [], wouldChangeIf: 'w' })),
    mindset: { coreBeliefs: ['a'], mentalModels: ['b'], valuesHierarchy: ['c'], vocabulary: ['d'], communicationRules: ['e'], decisionHeuristics: ['f'], persuadedBy: ['g'], turnedOffBy: ['h'] } } as unknown as Dossier;
  const c = quickReportContent(d);
  assert.deepEqual(c.inferences.map((i) => i.probability), [null, null, null]);
  assert.deepEqual(c.inferences[0].supporting, [q]);
  assert.equal(c.mindset.length, 8);
});
