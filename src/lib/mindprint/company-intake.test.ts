import { describe, it, expect } from "vitest";
import { addScansToCompany, canonicalLinkedIn, goldenOverlaps, linkScanToMember, parseLinkedInList, queueLinkedInMembers } from "./company-intake";
import { deriveCompany, sanitizeCompanyWorkspaces } from "./company";
import { normalizeGoldenJson, normalizeGoldenText, nextGoldenVersion } from "./golden-report";
import { SEED_STATE } from "./seed";
import type { CompanyWorkspace, Mindprint } from "./types";

const at = "2026-10-29";
let n = 0; const id = () => `m${++n}`;
const ws = (extra: Partial<CompanyWorkspace> = {}): CompanyWorkspace => ({ id: "c", name: "Co", members: [], actions: [], createdAt: at, updatedAt: at, ...extra });
const mp = (i: string, text = "We measure data and metrics on every pricing workflow. We pilot pricing changes first."): Mindprint => ({ id: i, subject: { name: `Person ${i}`, headline: "", role: "COO", company: "Co" }, sources: [{ id: `s${i}`, type: "article", name: "Interview", url: `https://example.com/${i}`, text, date: at, observationType: "user_provided", reliability: 0.8 }], evidence: [], goal: "Understand", depth: "Quick Scan", createdAt: at, updatedAt: at, demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced" });

describe("company intake", () => {
  it("no members yields no profiles", () => { const d = deriveCompany(ws(), []); expect(d.included).toBe(0); expect(goldenOverlaps(ws(), d)).toEqual([]); });
  it("older vaults without new fields migrate safely", () => {
    const [w] = sanitizeCompanyWorkspaces([{ id: "c", name: "Co", members: [{ id: "a", name: "A" }] }]);
    expect(w.goldenReports).toEqual([]); expect(w.members[0].consentStatus).toBe("pending"); expect(w.members[0].linkedinUrl).toBeUndefined();
  });
  it("only authorized scans contribute; revoked are excluded", () => {
    const { workspace } = addScansToCompany(ws(), [mp("a"), mp("b")], at, id);
    const auth = { ...workspace, members: workspace.members.map((m, i) => ({ ...m, consentStatus: i === 0 ? "authorized" as const : "revoked" as const })) };
    expect(deriveCompany(auth, [mp("a"), mp("b")]).included).toBe(1);
  });
  it("adding scans is pending, deduped, and first becomes leader only when none", () => {
    const r = addScansToCompany(ws(), [mp("a"), mp("b")], at, id);
    expect(r.added).toBe(2); expect(r.workspace.members.every(m => m.consentStatus === "pending")).toBe(true);
    expect(r.workspace.leaderMemberId).toBe(r.workspace.members[0].id);
    const again = addScansToCompany(r.workspace, [mp("a"), mp("c")], at, id);
    expect(again.added).toBe(1); expect(again.skipped).toBe(1); expect(again.workspace.leaderMemberId).toBe(r.workspace.leaderMemberId);
  });
  it("rejects invalid LinkedIn links and dedupes", () => {
    expect(canonicalLinkedIn("http://linkedin.com/in/abc")).toBeNull();
    expect(canonicalLinkedIn("https://evil.com/in/abc")).toBeNull();
    expect(canonicalLinkedIn("https://www.linkedin.com/company/acme")).toBeNull();
    const r = parseLinkedInList("https://linkedin.com/in/Jane-Doe https://www.linkedin.com/in/jane-doe/ nope");
    expect(r.valid).toEqual(["https://www.linkedin.com/in/jane-doe"]); expect(r.duplicate.length).toBe(1); expect(r.invalid).toEqual(["nope"]);
  });
  it("malformed URI escapes and encoded invalid slug characters are rejected without throwing", () => {
    const invalid = ["https://linkedin.com/in/jane%", "https://linkedin.com/in/%E0%A4%A", "https://linkedin.com/in/jane%2Fdoe", "https://linkedin.com/in/jane%20doe", "https://linkedin.com/in/%25abc", "https://name:password@linkedin.com/in/jane-doe"];
    for (const url of invalid) expect(canonicalLinkedIn(url)).toBeNull();
    expect(parseLinkedInList(invalid.join("\n")).invalid).toHaveLength(6);
    expect(canonicalLinkedIn("https://linkedin.com/in/Jane%2DDoe")).toBe("https://www.linkedin.com/in/jane-doe");
  });
  it("member scan auto-links to the correct company/member with consent pending", () => {
    const queued = queueLinkedInMembers(ws(), ["https://www.linkedin.com/in/jane-doe"], at, id);
    const other = ws({ id: "other", members: [{ ...queued.members[0] }] });
    const scan = mp("new");
    const { state, linked } = linkScanToMember({ ...SEED_STATE, mindprints: [scan], companyWorkspaces: [queued, other] }, "c", queued.members[0].id, scan, at);
    expect(linked).toBe(true);
    const m = state.companyWorkspaces![0].members[0];
    expect(m.mindprintId).toBe("new"); expect(m.consentStatus).toBe("pending"); expect(m.name).toBe("Person new");
    expect(state.companyWorkspaces![1].members[0].mindprintId).toBeUndefined();
    expect(linkScanToMember(state, "c", "missing", scan, at).linked).toBe(false);
  });
  it("normalizes Golden Report JSON without inventing numbers", () => {
    const g = normalizeGoldenJson({ companyName: "Co", title: "GR", executiveSummary: "Sum", findings: [{ title: "Pricing workflow", summary: "Manual", confidence: 80, verified: true, evidence: ["log"], recommendations: ["Automate"] }, { nope: 1 }], leaks: [{ name: "Rework", rootCause: "Handoffs" }], exposureLow: 1000 });
    expect(g.findings).toHaveLength(1); expect(g.findings[0].confidence).toBe(0.8);
    expect(g.leaks[0].annualLow).toBeUndefined(); expect(g.exposureHigh).toBeUndefined();
    expect(() => normalizeGoldenJson({})).toThrow();
    expect(nextGoldenVersion([{ ...g, id: "x", fileName: "a.json", format: "json", version: 2, uploadedAt: at }], "a.json")).toBe(3);
  });
  it("text reports with no text fail clearly (scanned PDFs)", () => { expect(() => normalizeGoldenText("  ")).toThrow(/Scanned/); });
  it("golden overlaps are tied to authorized profiles only", () => {
    const report = { ...normalizeGoldenJson({ title: "GR", findings: [{ title: "Pricing metrics gap", summary: "pricing data missing" }] }), id: "g", fileName: "g.json", format: "json" as const, version: 1, uploadedAt: at };
    const base = addScansToCompany(ws(), [mp("a"), mp("b")], at, id).workspace;
    const revoked = { ...base, goldenReports: [report] };
    expect(goldenOverlaps(revoked, deriveCompany(revoked, [mp("a"), mp("b")]))).toEqual([]);
    const auth = { ...revoked, members: revoked.members.map(m => ({ ...m, consentStatus: "authorized" as const })) };
    const o = goldenOverlaps(auth, deriveCompany(auth, [mp("a"), mp("b")]));
    expect(o.length).toBeGreaterThan(0); expect(o[0].reportTitle).toBe("GR v1");
  });
});
