import { describe, expect, it } from "vitest";
import type { ReportShare } from "./report-share-policy";
import { recordReportView, removeSelfMarkedView, unseenReportViews } from "./report-view-events";

const share = (): ReportShare => ({
  id: "share", token: "token", reportId: "report", mindprintId: "person",
  createdAt: "2026-11-04T12:00:00Z", updatedAt: "2026-11-04T12:00:00Z",
  expiresAt: "2026-12-04T12:00:00Z",
});

describe("self-marked report views", () => {
  it("does not record a non-existent view when correcting an owner opening", () => {
    const original = share();
    expect(removeSelfMarkedView(original, "owner-key")).toBe(original);
  });
  it("removes only the matching anonymous session, preserving other readers", () => {
    const first = recordReportView(share(), "owner-key", "2026-11-04T12:01:00Z", "a").share;
    const second = recordReportView(first, "visitor-key", "2026-11-04T12:02:00Z", "b").share;
    const corrected = removeSelfMarkedView(second, "owner-key");
    expect(corrected.viewCount).toBe(1);
    expect(corrected.viewEvents?.map(e => e.viewerKey)).toEqual(["visitor-key"]);
    expect(corrected.lastViewedAt).toBe("2026-11-04T12:02:00Z");
    expect(unseenReportViews(corrected)).toBe(1);
  });
});
