// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeakReasoningDashboard } from "../src/components/mp/leak-reasoning-dashboard";
import type { LeakReasoningItem } from "../src/lib/mindprint/leak-reasoning";
import { leakIssueCounts, resolveLeakSelection, selectLeakIssues } from "../src/lib/mindprint/leak-intelligence";

const record = (id: string, overlap: boolean, gaps: string[]): LeakReasoningItem => ({
  id, reportId: "report", reportName: "Company report", company: "Company", personName: "Person",
  issue: id, documentedFinding: "Saved finding", recordKind: "finding", reportVerified: false,
  pageReferences: [2], reportEvidence: [], recommendations: [], followUp: [], blindSpots: gaps,
  verificationGaps: gaps, assessment: overlap ? "documented_overlap" : "unconfirmed", rationale: "Literal overlap only",
  evidence: overlap ? [{id:"e",excerpt:"Saved professional source passage",source:"Interview",url:"https://example.org/interview",confidence:.75,sharedTerms:["handoff","records"]}] : [],
});
const items = [record("matched-with-gap",true,["Ownership missing"]),record("matched-complete",true,[]),record("unmatched",false,["Citation missing"])];
afterEach(cleanup);
describe("Golden Report evidence scope", () => {
  it("includes incomplete proof even when the issue has overlapping evidence", () => {
    expect(leakIssueCounts(items)).toEqual({all:3,overlap:2,gaps:2});
    expect(selectLeakIssues(items,"gaps").map(item=>item.id)).toEqual(["matched-with-gap","unmatched"]);
  });
  it("drops a selection outside the filtered scope", () => {
    expect(resolveLeakSelection(selectLeakIssues(items,"gaps"),"matched-complete")?.id).toBe("matched-with-gap");
    expect(resolveLeakSelection([],"matched-complete")).toBeNull();
  });
  it("counter clicks filter actual issue list and connected graph together", () => {
    render(createElement(LeakReasoningDashboard,{items,onClose:vi.fn()}));
    const filter=screen.getByRole("button",{name:/Evidence overlaps/});
    fireEvent.click(filter);
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    expect(within(screen.getByLabelText("Findings to examine")).getAllByRole("button")).toHaveLength(2);
    const nodes=within(screen.getByLabelText("Issue graph nodes")).getAllByRole("button");
    expect(nodes).toHaveLength(2);
    fireEvent.click(nodes[1]);
    expect(screen.getByRole("article",{name:"Evidence for matched-complete"})).toBeTruthy();
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button",{name:/Missing links/}));
    expect(within(screen.getByLabelText("Findings to examine")).getAllByRole("button")).toHaveLength(2);
    expect(within(screen.getByLabelText("Issue graph nodes")).getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("article",{name:"Evidence for matched-complete"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/All issues/}));
    expect(within(screen.getByLabelText("Issue graph nodes")).getAllByRole("button")).toHaveLength(3);
  });
  it("search updates graph and list and does not resurrect a hidden issue", () => {
    render(createElement(LeakReasoningDashboard,{items,onClose:vi.fn()}));
    fireEvent.change(screen.getByRole("textbox",{name:"Search report issues"}),{target:{value:"matched-complete"}});
    expect(within(screen.getByLabelText("Issue graph nodes")).getAllByRole("button")).toHaveLength(1);
    expect(within(screen.getByLabelText("Findings to examine")).getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button",{name:/Missing links/}));
    expect(screen.queryByLabelText("Issue graph nodes")).toBeNull();
    expect(screen.queryByRole("article")).toBeNull();
  });
  it("zero-count filters have no stale graph or evidence detail", () => {
    render(createElement(LeakReasoningDashboard,{items:[record("complete",true,[])],onClose:vi.fn()}));
    const gaps=screen.getByRole("button",{name:/Missing links/});fireEvent.click(gaps);
    expect(gaps.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByLabelText("Issue graph nodes")).toBeNull();
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/Show all issues/}));
    expect(within(screen.getByLabelText("Issue graph nodes")).getAllByRole("button")).toHaveLength(1);
  });
  it("close callback works", () => {
    const close=vi.fn();render(createElement(LeakReasoningDashboard,{items,onClose:close}));
    fireEvent.click(screen.getByRole("button",{name:/Minimize analysis/}));expect(close).toHaveBeenCalledOnce();
  });
});