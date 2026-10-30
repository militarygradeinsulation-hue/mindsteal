import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicCollapsibleSection, COPYRIGHT_TEXT } from "../src/components/mp/public-collapsible-section";

describe("compact public Mindprint sections", () => {
  it("keeps detailed content minimized by default and available through a native disclosure", () => {
    const html = renderToStaticMarkup(createElement(PublicCollapsibleSection, {
      id: "lenses", number: "001", label: "Signal lenses",
      title: "Lenses", description: "Six observable signals.",
      children: createElement("span", null, "Expanded evidence and detail"),
    }));
    expect(html).toContain('<details id="lenses"');
    expect(html).not.toMatch(/<details[^>]*\\sopen(?:\\s|=|>)/);
    expect(html).toContain("<summary");
    expect(html).toContain("Expanded evidence and detail");
    expect(html).toContain("Minimize");
    expect(html).toContain("Explore");
  });

  it("shows Aetheris Technology as the owner of Mindprint", () => {
    expect(COPYRIGHT_TEXT).toContain("Copyright © 2026");
    expect(COPYRIGHT_TEXT).toContain("Owned by Aetheris Technology");
  });
});
