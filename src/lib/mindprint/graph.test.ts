import { describe, expect, it } from "vitest";
import { buildGraph, findPath, layout, neighborhood, personId, companyId, sanitizeRelationships, upcoming } from "./graph";
import type { Relationship } from "./types";

const people = [
  { id: "a", name: "Ann", company: "Acme", terms: ["pricing", "ops"] },
  { id: "b", name: "Bo", company: "Acme", terms: ["hiring"] },
  { id: "c", name: "Cy", company: "Zeta", terms: ["pricing"] },
  { id: "d", name: "Di", company: "", terms: [] },
];
const rel = (id: string, fromId: string, toId: string): Relationship => ({ id, fromId, toId, type: "knows", status: "confirmed", createdAt: "2026-01-01", updatedAt: "2026-01-01" });

describe("relationship graph", () => {
  it("never creates direct person-to-person edges without a user relationship", () => {
    const g = buildGraph(people, [], []);
    const pp = g.edges.filter((e) => e.a.startsWith("p:") && e.b.startsWith("p:"));
    expect(pp).toHaveLength(0);
    expect(g.edges.filter((e) => e.kind === "explicit")).toHaveLength(0);
  });
  it("links person to company only from subject.company", () => {
    const g = buildGraph(people, [], []);
    expect(g.edges.filter((e) => e.kind === "affiliation").map((e) => e.a).sort()).toEqual(["p:a", "p:b", "p:c"]);
    expect(g.nodes.filter((n) => n.kind === "company")).toHaveLength(2);
  });
  it("makes a shared theme only when two people share a term", () => {
    const g = buildGraph(people, [], []);
    expect(g.nodes.filter((n) => n.kind === "theme").map((n) => n.label)).toEqual(["pricing"]);
  });
  it("counts only future meetings", () => {
    const now = Date.parse("2026-10-28T00:00:00Z");
    const rs = [{ mindprintId: "a", at: "2026-10-01T00:00:00Z" }, { mindprintId: "a", at: "2026-11-01T00:00:00Z" }];
    expect(upcoming(rs, now)).toHaveLength(1);
    expect(buildGraph(people, [], rs, { now }).byId.get("p:a")?.meetings).toBe(1);
  });
  it("finds paths, preferring explicit links, and reports no path", () => {
    const g = buildGraph(people, [rel("r1", personId("b"), personId("c"))], []);
    const p = findPath(g.edges, personId("b"), personId("c"))!;
    expect(p).toHaveLength(1);
    expect(p[0].edge.kind).toBe("explicit");
    expect(findPath(g.edges, personId("d"), personId("a"))).toBeNull();
    expect(neighborhood(g.edges, companyId("Acme"), 1).has("p:a")).toBe(true);
  });
  it("ignores relationships to missing nodes and sanitizes old vault data", () => {
    const g = buildGraph(people, [rel("r1", "p:a", "p:missing")], []);
    expect(g.edges.some((e) => e.kind === "explicit")).toBe(false);
    expect(sanitizeRelationships(undefined)).toEqual([]);
    const s = sanitizeRelationships([{ id: "x", fromId: "p:a", toId: "p:b", type: "bogus" }, { id: "y", fromId: "p:a", toId: "p:a" }, null]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ type: "other", status: "unverified" });
  });
  it("lays out deterministically without overlapping nodes", () => {
    const g = buildGraph(people, [], []);
    const a = layout(g), b = layout(g);
    expect([...a.values()]).toEqual([...b.values()]);
    const ps = [...a.values()];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y)).toBeGreaterThan(30);
  });
});
