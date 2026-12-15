import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel } from '../src/lib/mindprint/model';
import { extractEvidence } from '../src/lib/mindprint/extract';
import type { Mindprint, SourceDocument } from '../src/lib/mindprint/types';

const source: SourceDocument = { id: 'source', type: 'article', name: 'Interview', text: 'We use data and metrics to measure results. We pilot changes before implementation.', date: '2026-10-20', observationType: 'user_provided', reliability: 0.8 };
const profile = (overrides: Partial<Mindprint> = {}): Mindprint => ({ id: 'test', subject: { name: 'Test', headline: '', role: '', company: '' }, sources: [], evidence: [], goal: 'Understand', depth: 'Quick Scan', createdAt: '', updatedAt: '', demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: 'Unassigned', snapshots: [], crmStatus: 'not_synced', ...overrides });

test('legacy profiles recover thinking and decision signals from saved source text', () => {
  const m = buildModel(profile({ sources: [source] }));
  assert.ok(m.thinking.find((x) => x.key === 'think.analytical')?.claim.evidence.length);
  assert.ok(m.decisionFlow.some((x) => x.step === 'Pilot'));
  // Decision traits need two independent sources; one interview cannot establish one.
  assert.ok(!m.decisionTraits.some((x) => x.label === 'Implementation concern'));
});
test('rebuilding does not double count or mutate stored evidence', () => {
  const evidence = extractEvidence([source]);
  const mp = profile({ sources: [source], evidence });
  const before = JSON.stringify(mp);
  assert.equal(buildModel(mp).evidenceCount, evidence.length);
  assert.equal(JSON.stringify(mp), before);
});
test('dossier-only scans expose cited styles without promoting interpretations to observations', () => {
  const trait = { label: 'Compares alternatives', explanation: 'Weighs tradeoffs before choosing.', confidence: 70, evidence: [{ text: 'I compare alternatives before choosing.', sourceUrl: 'https://example.com/interview' }] };
  // Citations count only when the quote is in a saved, identity-bound source.
  const mp = profile({ sources: [{ id: 'interview', type: 'article', name: 'Interview', url: 'https://example.com/interview', text: 'In the interview she said: I compare alternatives before choosing.', date: '2026-10-20', observationType: 'observed', reliability: 0.8 }] });
  mp.dossier = { psychology: { workingStyle: [trait], decisionStyle: [trait, { ...trait, evidence: [] }, { ...trait, evidence: [{ text: 'Unusable citation', sourceUrl: 'javascript:alert(1)' }] }] } } as Mindprint['dossier'];
  const m = buildModel(mp);
  assert.equal(m.thinkingInsights.length, 1);
  assert.equal(m.decisionInsights.length, 1);
  // Dossier interpretations add no observed evidence records.
  assert.equal(m.evidenceCount, buildModel({ ...mp, dossier: undefined }).evidenceCount);
});
test('empty profiles never invent decision ratings or thinking claims', () => {
  const m = buildModel(profile());
  assert.ok(m.decisionTraits.every((x) => x.value === 'Not observed'));
  assert.equal(m.thinkingInsights.length, 0);
  assert.ok(m.thinking.every((x) => x.strength === 0));
  assert.ok(!m.synthesis.some((x) => x.includes('strongest thinking signals')));
});
test('inferred and enrichment source text cannot become observed behavioral evidence', () => {
  assert.equal(buildModel(profile({ sources: [{ ...source, observationType: 'inferred' }, { ...source, id: 'enrichment', type: 'enrichment' }] })).evidenceCount, 0);
});
