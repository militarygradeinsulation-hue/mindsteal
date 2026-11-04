import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { sharedReportUrl, copyReportLink } from "./share-clipboard";

afterEach(() => vi.unstubAllGlobals());

describe("report share copy and recovery", () => {
  it("reconstructs the exact report-only link from a previously saved token", () => {
    const token = "owner.abc-123_token";
    expect(sharedReportUrl("https://businessforensics.tech", token))
      .toBe("https://businessforensics.tech/shared-intel/owner.abc-123_token");
  });
  it("reports success only after an actual clipboard write", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyReportLink("https://example.com/shared-intel/a")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://example.com/shared-intel/a");
  });
  it("falls back when PWA clipboard API is denied", async () => {
    const input = { value: "", readOnly: false, style: {}, focus: vi.fn(), select: vi.fn(),
      setSelectionRange: vi.fn(), remove: vi.fn() };
    const execCommand = vi.fn(() => true);
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => { throw new Error("Permission denied"); } } });
    vi.stubGlobal("document", { createElement: () => input,
      body: { appendChild: vi.fn() }, execCommand });
    expect(await copyReportLink("https://example.com/shared-intel/b")).toBe(true);
    expect(input.value).toContain("/shared-intel/b");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(input.remove).toHaveBeenCalled();
  });
  it("does not falsely show copied when all clipboard methods fail", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => { throw Error("blocked"); } } });
    vi.stubGlobal("document", { createElement: () => ({
      value: "", style: {}, focus() {}, select() {}, setSelectionRange() {}, remove() {},
    }), body: { appendChild() {} }, execCommand: () => false });
    expect(await copyReportLink("https://example.com/shared-intel/c")).toBe(false);
  });
  it("keeps links accessible to copy after original creation and from all three report modes", () => {
    const ui = readFileSync(new URL("../../routes/reports.$id.tsx", import.meta.url), "utf8");
    const backend = readFileSync(new URL("./report-share.functions.ts", import.meta.url), "utf8");
    expect(ui).toContain("Manage shared links");
    expect(ui).toContain("Copy Link Again");
    expect(ui).toContain("copyExistingShare(link.token)");
    expect(ui).toContain("listIntelReportLinks({ data: { reportId: id } })");
    expect(ui).toContain('reportFormat(baseReport) === "intel"');
    expect(ui).toContain('onFocus={event => event.currentTarget.select()}');
    expect(backend).toContain("export const listIntelReportLinks");
    expect(backend).toContain('const owner = await getGateUser()');
    expect(backend).toContain('s.reportId === report.id && s.mindprintId === report.mindprintId');
  });
});
