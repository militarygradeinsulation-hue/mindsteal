import type { ReportShare } from "./report-share-policy";

export function unseenReportViews(share: ReportShare): number {
  return (share.viewEvents ?? []).filter(event => !share.viewedReadAt || event.at > share.viewedReadAt).length;
}

export function recordReportView(share: ReportShare, viewerKey: string, at: string, id: string): { share: ReportShare; recorded: boolean } {
  const existing = share.viewEvents ?? [];
  if (existing.some(event => event.viewerKey === viewerKey && Date.parse(event.at) > Date.parse(at) - 30 * 60000)) {
    return { share, recorded: false };
  }
  return { recorded: true, share: { ...share, updatedAt: at, lastViewedAt: at,
    viewCount: (share.viewCount ?? 0) + 1,
    viewEvents: [...existing, { id, at, viewerKey }].slice(-100) } };
}

export function preserveServerViews(incoming: ReportShare[], remote: ReportShare[]): ReportShare[] {
  const byId = new Map(remote.map(share => [share.id, share]));
  const combined = incoming.map(share => {
    const authoritative = byId.get(share.id);
    return !authoritative ? share : {
      ...share,
      purpose: authoritative.purpose,
      brainGrant: authoritative.brainGrant,
      viewCount: authoritative.viewCount ?? share.viewCount,
      lastViewedAt: authoritative.lastViewedAt ?? share.lastViewedAt,
      viewedReadAt: authoritative.viewedReadAt ?? share.viewedReadAt,
      viewEvents: authoritative.viewEvents ?? share.viewEvents,
      revokedAt: authoritative.revokedAt ?? share.revokedAt,
      updatedAt: [authoritative.updatedAt, share.updatedAt].sort().at(-1) ?? share.updatedAt,
    };
  });
  return [...combined, ...remote.filter(share => !incoming.some(item => item.id === share.id))];
}

export function removeSelfMarkedView(share: ReportShare, viewerKey: string): ReportShare {
  const original = share.viewEvents ?? [];
  const kept = original.filter(event => event.viewerKey !== viewerKey);
  const removed = original.length - kept.length;
  if (!removed) return share;
  return { ...share, viewEvents: kept, viewCount: Math.max(0, (share.viewCount ?? original.length) - removed), lastViewedAt: kept.at(-1)?.at };
}
