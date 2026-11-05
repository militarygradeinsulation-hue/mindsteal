import { describe, expect, it } from "vitest";
import { selectScanDocuments } from "./scan-document-selection";
import type { AdapterResult } from "./adapters";
import type { SourceDocument } from "./types";

const source = (id: string, type: SourceDocument["type"] = "article"): SourceDocument => ({
  id, type, name: id, date: "2026-11-01", text: "We reviewed the evidence, measurable results, and operational decision." + id,
  observationType: "user_provided", reliability: 0.8, url: "https://example.com/" + id,
});
const result = (documents: SourceDocument[]): AdapterResult => ({ documents, message: "", status: "retrieved" });

describe("scan source selection", () => {
  it("preserves verified sources and posts even in a quick scan", () => {
    const results = [result([]), result([source("linkedin", "linkedin_manual")]),
      result([source("post1", "linkedin_post"), source("post2", "linkedin_post"), source("post3", "linkedin_post")]),
      result([source("confirmed1")]), result([source("confirmed2")])];
    const quick = selectScanDocuments(results, 0, "Quick Scan");
    expect(quick.selected.map(x => x.id)).toEqual(["linkedin", "confirmed1", "confirmed2", "post1", "post2", "post3"]);
    expect(quick.deferred).toBe(0);
  });
  it("does not skip the first reviewed source when uploads are present", () => {
    const results = [result([]), result([]), result([source("post", "linkedin_post")]),
      result([source("upload", "profile_export")]), result([source("reviewed")])];
    expect(selectScanDocuments(results, 1, "Deep Scan").selected.map(x => x.id))
      .toEqual(["reviewed", "post", "upload"]);
  });
  it("keeps thirty independent professional sources in quick, deep and full modes", () => {
    const docs = Array.from({ length: 30 }, (_, i) => source("professional-" + i));
    const inputs = [result([]), result([]), result([]), result(docs)];
    for (const depth of ["Quick Scan", "Deep Scan", "Full Intelligence"] as const) {
      const selected = selectScanDocuments(inputs, 0, depth);
      expect(selected.discovered).toBe(30);
      expect(selected.selected).toHaveLength(30);
      expect(selected.deferred).toBe(0);
    }
  });
  it("removes empty source placeholders and duplicate URLs", () => {
    const valid = source("confirmed");
    const empty = { ...source("empty"), text: "" };
    const repeated = { ...source("duplicate"), url: valid.url };
    const resultSet = selectScanDocuments([result([]),result([]),result([]),result([empty, valid, repeated])], 0, "Full Intelligence");
    expect(resultSet.selected.map(x => x.id)).toEqual(["confirmed"]);
    expect(resultSet.discovered).toBe(1);
  });
});
