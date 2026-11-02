import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCouncilWorkspace } from "../src/lib/mindprint/council-workspace";
const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Intelligence Council is reachable without finding a report bot", () => {
  it("has a first-class private route and menu entry", () => {
    expect(source("src/routes/_app.council.tsx")).toContain('createFileRoute("/_app/council")');
    expect(source("src/routes/_app.tsx")).toContain("checkUnlocked");
    expect(source("src/components/mp/shell.tsx")).toContain('{ to: "/council", label: "Intelligence Council"');
    expect(source("src/components/mp/shell.tsx")).toContain('aria-label="Open Intelligence Council"');
  });
  it("is exposed on both the homepage and overview", () => {
    for (const file of ["src/routes/index.tsx", "src/routes/_app.overview.tsx"]) {
      expect(source(file)).toContain('to="/council"');
      expect(source(file)).toContain("Intelligence Council");
    }
  });
  it("opens the real existing council chat inline and enabled", () => {
    expect(source("src/components/mp/council-workspace.tsx")).toContain("embedded defaultCouncil allowSubjectLens={false}");
    const chat = source("src/components/mp/person-assistant.tsx");
    expect(chat).toContain("useState(embedded)");
    expect(chat).toContain("useState(defaultCouncil)");
    expect(chat).toContain('api: "/api/mindprint-chat"');
    expect(chat).toContain("councilPersonIds:");
  });
  it("does not invent a scanned person's source material", () => {
    const room = createCouncilWorkspace("council_12345678-1234-1234-1234-123456789012");
    expect(room.evidence).toEqual([]);
    expect(room.sources).toEqual([]);
    expect(room.subject.role).toBe("");
    expect(room.subject.name).toBe("Your business idea");
    expect(() => createCouncilWorkspace("someone-elses-profile")).toThrow();
  });
  it("uses distinct IDs instead of sharing a generic local-history key", () => {
    expect(source("src/components/mp/council-workspace.tsx")).toContain("crypto.randomUUID()");
    const a = createCouncilWorkspace("council_aaaaaaaa-1234");
    const b = createCouncilWorkspace("council_bbbbbbbb-1234");
    expect(a.id).not.toBe(b.id);
  });
});
