import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCompany } from '../src/lib/mindprint/company-intelligence';
import type { CompanyWorkspace, CompanyMember, Mindprint } from '../src/lib/mindprint/types';

function makeMember(i: number): CompanyMember {
  return {
    id: 'member-' + i, name: 'Person ' + i, title: '', department: '',
    responsibility: '', consent: 'pending',
    createdAt: '2026-10-29T00:00:00Z', updatedAt: '2026-10-29T00:00:00Z',
  };
}
function makeCompany(members: CompanyMember[]): CompanyWorkspace {
  return {
    id: 'company', name: 'Example Company', members, actions: [],
    createdAt: '2026-10-29T00:00:00Z', updatedAt: '2026-10-29T00:00:00Z',
  };
}
const scans: Mindprint[] = [];

test('missing leader does not invent a leader bottleneck', () => {
  const company = makeCompany(Array.from({ length: 8 }, (_, i) => makeMember(i)));
  const summary = summarizeCompany(company, scans);
  assert.equal(summary.total, 8);
  assert.ok(summary.watch.some(w => w.title === 'Leader not assigned'));
  assert.ok(!summary.watch.some(w => w.title === 'Possible leader approval bottleneck'));
});

test('confirmed direct reports can create a review hypothesis with explicit provenance', () => {
  const leader = makeMember(0);
  const members = [leader, ...Array.from({ length: 5 }, (_, i) => ({
    ...makeMember(i + 1), reportsToId: leader.id,
  }))];
  const summary = summarizeCompany({...makeCompany(members),leaderMemberId:leader.id}, scans);
  assert.ok(summary.watch.some(w => w.title === 'Possible leader approval bottleneck' && w.level === 'hypothesis'));
});

test('revoked and pending scans do not enter the organizational model', () => {
  const sample = {
    id:'saved', subject:{name:'Person 1',headline:'',role:'',company:''},
    goal:'Understand',depth:'Quick Scan',sources:[],evidence:[],createdAt:'',updatedAt:'',
    demo:false,favorite:false,pinned:false,tags:[],stakeholderRole:'Unassigned',
    snapshots:[],crmStatus:'not_synced',
  } as Mindprint;
  const summary = summarizeCompany(makeCompany([{...makeMember(1),mindprintId:'saved',consent:'revoked'}]),[sample]);
  assert.equal(summary.covered, 0);
  assert.equal(summary.scanned, 1);
  assert.ok(summary.watch.some(w => w.title === 'Limited assessment coverage'));
});
