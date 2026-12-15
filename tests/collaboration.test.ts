import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizedCompanyScans, collaborationBrief, collaborationPlan, comparePair, extractCollaborationSignals, pairMatrix, selectedScans } from '../src/lib/mindprint/collaboration';
import type { CompanyWorkspace, Mindprint, EvidenceRecord } from '../src/lib/mindprint/types';

function person(id:string, signals:string[]=[]):Mindprint {
  const evidence:EvidenceRecord[] = signals.length ? [{id:id+'e',sourceId:id+'s',sourceType:'meeting_notes',sourceName:'Authorized notes',date:'2026-10-30',rawExcerpt:'We review the actual plan and the supporting evidence before deciding.',normalizedSignal:'Professional emphasis',signals,category:'decision',weight:1,recencyWeight:1,confidence:60,observationType:'user_provided',sourceReliability:0.8}] : [];
  // Evidence counts only when its excerpt is in a saved source.
  const sources = evidence.map(e=>({id:e.sourceId,type:e.sourceType,name:e.sourceName,date:e.date,text:e.rawExcerpt,observationType:e.observationType,reliability:0.8}));
  return { id,subject:{name:id,headline:'',role:'',company:''},goal:'Understand',depth:'Quick Scan',sources,evidence,createdAt:'2026-10-30',updatedAt:'2026-10-30',demo:false,favorite:false,pinned:false,tags:[],stakeholderRole:'Unassigned',snapshots:[],crmStatus:'not_synced' };
}
test('0 and 1 people have no comparisons; two have one',()=>{
  assert.equal(pairMatrix([]).length,0);assert.equal(pairMatrix([person('a')]).length,0);assert.equal(pairMatrix([person('a'),person('b')]).length,1);
});
test('four people produce all six unique unordered pairs and duplicates do not add edges',()=>{
  const ps=['a','b','c','d'].map(x=>person(x));const pairs=pairMatrix([...ps,ps[0]]);
  assert.equal(pairs.length,6);assert.deepEqual(pairs.map(p=>p.id),['a::b','a::c','a::d','b::c','b::d','c::d']);
});
test('missing evidence never becomes neutral alignment, a role, or numerical compatibility',()=>{
  const p=pairMatrix([person('a'),person('b')])[0];
  assert.deepEqual(p.shared,[]);assert.deepEqual(p.contrasts,[]);assert.deepEqual(p.complementary,[]);assert.deepEqual(p.a.communication,[]);
  assert.equal(Object.values(p.a.groups).flat().length,0);
  assert.match(collaborationPlan(p,'strategy').contributions[0].text,/Not enough source evidence/);
  assert.equal('compatibility' in p,false);assert.equal('score' in p,false);assert.equal('relationship' in p,false);
});
test('common ground requires attributable support for both claims',()=>{
  const a=person('a',['think.strategic']);const b=person('b',['think.strategic']);
  assert.equal(pairMatrix([a,b])[0].shared.filter(s=>s.group==='thinking').length,1);
  b.evidence[0].rawExcerpt='';b.sources[0].text='';assert.equal(pairMatrix([a,b])[0].shared.length,0);
});
test('conflicting evidence is retained and prompts conditional validation',()=>{
  const a=person('a',['comm.direct','comm.diplomatic']);const b=person('b',['comm.direct']);
  const pair=comparePair(extractCollaborationSignals(a),extractCollaborationSignals(b));
  assert.ok(pair.a.communication[0].claim.contradicting.length);assert.ok(pair.watchItems.some(w=>w.text.startsWith('If ')));
});
test('opposing communication emphasis produces only conditional watch items, never a relationship',()=>{
  const pair=pairMatrix([person('a',['comm.direct']),person('b',['comm.diplomatic'])])[0];
  assert.equal(pair.contrasts.length,1);assert.match(pair.watchItems[0].text,/do not predict conflict/);assert.equal('relationship' in pair,false);
});
test('scenario plans differ concretely and never mutate saved people',()=>{
  const a=person('a',['think.strategic']);const b=person('b',['think.operational']);const before=JSON.stringify([a,b]);const pair=pairMatrix([a,b])[0];
  assert.equal(pair.complementary.length,1);
  const strategy=collaborationPlan(pair,'strategy');const handoff=collaborationPlan(pair,'handoff');
  assert.notEqual(strategy.scenario.artifact,handoff.scenario.artifact);assert.notEqual(strategy.steps[4].action,handoff.steps[4].action);
  assert.deepEqual(strategy.steps.map(x=>x.step),['Idea','Evaluate','Decide','Assign','Deliver','Review']);
  assert.equal(JSON.stringify([a,b]),before);
});
test('company selections exclude pending, revoked, deleted, missing and cross-company scans',()=>{
  const mps=['a','b','c','d','outside'].map(x=>person(x));
  const w={id:'company',members:[{mindprintId:'a',consentStatus:'authorized'},{mindprintId:'b',consentStatus:'authorized'},{mindprintId:'c',consentStatus:'pending'},{mindprintId:'d',consentStatus:'revoked'},{mindprintId:'missing',consentStatus:'authorized'}]} as CompanyWorkspace;
  const available=authorizedCompanyScans(w,mps);assert.deepEqual(available.map(p=>p.id),['a','b']);
  assert.deepEqual(selectedScans('outside,a,c,b,d',available).map(p=>p.id),['a','b']);
  assert.deepEqual(authorizedCompanyScans({...w,deletedAt:'2026-10-30'},mps),[]);assert.deepEqual(authorizedCompanyScans(undefined,mps),[]);
});
test('URL selection respects explicit empty, deduplication and maximum four',()=>{
  const ps=['a','b','c','d','e'].map(x=>person(x));assert.deepEqual(selectedScans('',ps),[]);
  assert.deepEqual(selectedScans('a,a,b,c,d,e',ps).map(p=>p.id),['a','b','c','d']);
});
test('portable brief excludes private source excerpts and includes permission and decision rights',()=>{
  const pair=pairMatrix([person('a',['think.strategic']),person('b',['think.operational'])])[0];const brief=collaborationBrief(pair,'launch');
  assert.ok(!brief.includes(pair.a.mp.evidence[0].rawExcerpt));assert.match(brief,/Share only with permission/);assert.match(brief,/decision owner/);
});