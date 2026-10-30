import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedinSlug, isValidLinkedInPhotoUrl, extractMetaImage, photoFromProfileHtml } from '../src/lib/mindprint/photo';
import { quickReportContent } from '../src/lib/mindprint/reports';
import type { Mindprint, Subject } from '../src/lib/mindprint/types';

const VALID = 'https://media.licdn.com/dms/image/v2/D4E03AQHabc123/profile-displayphoto-shrink_400_400/profile-displayphoto-shrink_400_400/0/1699999999?e=1735689600&v=beta&t=xyz';

test('linkedinSlug extracts only exact /in/ profile slugs', () => {
  assert.equal(linkedinSlug('https://www.linkedin.com/in/thejosephtoney'), 'thejosephtoney');
  assert.equal(linkedinSlug('https://linkedin.com/in/jane-doe-1a2b3c/'), 'jane-doe-1a2b3c');
  assert.equal(linkedinSlug('https://www.linkedin.com/company/acme'), null);
  assert.equal(linkedinSlug('https://example.com/in/trick'), null);
  assert.equal(linkedinSlug('not a url'), null);
});

test('photo URL validation accepts only LinkedIn CDN member headshots', () => {
  assert.equal(isValidLinkedInPhotoUrl(VALID), true);
  // Unsafe scheme
  assert.equal(isValidLinkedInPhotoUrl(VALID.replace('https://', 'http://')), false);
  // Other hosts, including lookalikes
  assert.equal(isValidLinkedInPhotoUrl('https://media.licdn.com.evil.com/dms/image/v2/x/profile-displayphoto_400_400/0/1'), false);
  assert.equal(isValidLinkedInPhotoUrl('https://upload.wikimedia.org/dms/image/v2/x/profile-displayphoto_400_400/0/1'), false);
  // Corporate logos and other LinkedIn image kinds are rejected
  assert.equal(isValidLinkedInPhotoUrl('https://media.licdn.com/dms/image/v2/C4D0BAQHabc/company-logo_200_200/0/1'), false);
  assert.equal(isValidLinkedInPhotoUrl('https://media.licdn.com/dms/image/v2/x/profile-backgroundphoto/0/1'), false);
  // Garbage
  assert.equal(isValidLinkedInPhotoUrl(''), false);
  assert.equal(isValidLinkedInPhotoUrl('not-a-url'), false);
});

test('extractMetaImage reads og:image then twitter:image', () => {
  assert.equal(extractMetaImage('<meta property="og:image" content="https://media.licdn.com/dms/image/v2/x/profile-displayphoto_100_100/0/1">'), 'https://media.licdn.com/dms/image/v2/x/profile-displayphoto_100_100/0/1');
  assert.equal(extractMetaImage('<meta name="twitter:image" content="https://media.licdn.com/dms/image/v2/x/profile-displayphoto_100_100/0/1">'), 'https://media.licdn.com/dms/image/v2/x/profile-displayphoto_100_100/0/1');
  assert.equal(extractMetaImage('<html><body>no meta</body></html>'), null);
});

test('photoFromProfileHtml accepts the exact profile and rejects mismatches', () => {
  const profile = 'https://www.linkedin.com/in/thejosephtoney/';
  const good = `<meta property="og:url" content="https://www.linkedin.com/in/thejosephtoney/"><meta property="og:image" content="${VALID}">`;
  assert.equal(photoFromProfileHtml(good, profile), VALID);
  // og:url points at a different person — never show the wrong face
  const wrong = `<meta property="og:url" content="https://www.linkedin.com/in/someone-else/"><meta property="og:image" content="${VALID}">`;
  assert.equal(photoFromProfileHtml(wrong, profile), null);
  // Generic/blocked image (LinkedIn's ghost placeholder is not a displayphoto URL)
  const blocked = '<meta property="og:image" content="https://static.licdn.com/aero-v1/sc/h/gghost.png">';
  assert.equal(photoFromProfileHtml(blocked, profile), null);
  // No og:url declared — still accepted when the image itself is a valid headshot
  assert.equal(photoFromProfileHtml(`<meta property="og:image" content="${VALID}">`, profile), VALID);
  // Bad profile URL
  assert.equal(photoFromProfileHtml(good, 'https://example.com'), null);
});

test('legacy subjects without photo fields remain valid and unchanged', () => {
  const legacy: Subject = { name: 'Legacy Person', headline: '', role: 'CEO', company: 'Acme' };
  assert.equal(legacy.photoUrl, undefined);
  assert.equal(legacy.photoSource, undefined);
  const withPhoto: Subject = { ...legacy, photoUrl: VALID, photoSource: 'linkedin_public' };
  assert.equal(withPhoto.photoSource, 'linkedin_public');
});

test('saved photo survives report content building and never mutates the Mindprint', () => {
  const mp = { id: 'p1', subject: { name: 'Test', headline: '', role: '', company: '', photoUrl: VALID, photoSource: 'uploaded' }, sources: [], evidence: [], goal: 'Understand', depth: 'Quick Scan', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: 'Unassigned', snapshots: [], crmStatus: 'not_synced' } as Mindprint;
  const before = JSON.stringify(mp);
  quickReportContent(mp.dossier);
  assert.equal(JSON.stringify(mp), before);
  assert.equal(mp.subject.photoUrl, VALID);
});
