import { describe, expect, it } from "vitest";
import { SEED_STATE } from "./seed";
import {
  buildScraperResearchPlan,
  ingestScrapedSourcesIntoState,
  triageAndExtractScrapedPages,
} from "./scraper-ingest";

describe("scraper-ingest", () => {
  it("builds multi-lane research queries and reports existing readiness", () => {
    const plan = buildScraperResearchPlan({
      name: "Clayton White",
      company: "MFR (mfr.io)",
      role: "Co-Founder",
      linkedinUrl: "https://www.linkedin.com/in/clayton-white/",
    });
    expect(plan.subject.linkedinUrl).toBe("https://www.linkedin.com/in/clayton-white");
    expect(plan.queries.linkedinFootprint.length).toBeGreaterThan(0);
    expect(plan.queries.discovery.length).toBeGreaterThan(0);
    expect(plan.queries.all.some((q) => q.includes("Clayton White"))).toBe(true);
  });

  it("triages corroborated scraped pages, extracts evidence and recovers career facts", async () => {
    const result = await triageAndExtractScrapedPages({
      subject: {
        name: "Clayton White",
        company: "MFR (mfr.io)",
        linkedinUrl: "https://www.linkedin.com/in/clayton-white",
      },
      pages: [
        {
          url: "https://example.com/interview-clayton-white",
          title: "Interview with Clayton White, Co-Founder at MFR",
          text: [
            "Clayton White is Co-Founder at MFR and has built operational systems for 10 years.",
            "We use data and metrics to measure results across every pilot before full implementation.",
            "Our team ships fast and tracks cycle time every week so customers see ROI.",
            "## Experience",
            "Co-Founder at MFR",
            "2020 - Present",
            "## Education",
            "Stanford University | B.S. Computer Science | 2014 - 2018",
          ].join("\n\n"),
        },
        {
          url: "https://example.com/unrelated-person",
          title: "Someone Else Profile",
          text: "This page is about a completely different person at another company with plenty of text so it passes length validation but not attribution.",
        },
      ],
      requireCorroboration: true,
      nowIso: "2026-11-05T12:00:00.000Z",
    });

    expect(result.sources.length).toBe(1);
    expect(result.sources[0]?.url).toBe("https://example.com/interview-clayton-white");
    expect(result.rejectedUrls).toContain("https://example.com/unrelated-person");
    expect(result.evidence.length).toBeGreaterThan(0);
    expect(result.dossier?.career.some((c) => c.organization.includes("MFR"))).toBe(true);
    expect(result.dossier?.education.some((e) => e.school.includes("Stanford"))).toBe(true);
  });

  it("ingests scraped sources into AppState and updates research readiness", async () => {
    const baseState = { ...SEED_STATE, mindprints: [] };
    const ingested = await ingestScrapedSourcesIntoState(baseState, {
      subject: {
        name: "Clayton White",
        company: "MFR (mfr.io)",
        role: "Co-Founder",
        linkedinUrl: "https://www.linkedin.com/in/clayton-white",
      },
      pages: [
        {
          url: "https://example.com/interview-clayton-white",
          title: "Interview with Clayton White at MFR",
          text: "Clayton White at MFR explains that operational clarity matters across every team. We use data and metrics to measure results across every project. We pilot changes before implementation and focus on customer ROI and long-term systems.",
        },
      ],
      requireCorroboration: true,
      nowIso: "2026-11-05T12:00:00.000Z",
    });

    expect(ingested.addedSources).toBe(1);
    expect(ingested.mindprint.sources.length).toBe(1);
    expect(ingested.mindprint.evidence.length).toBeGreaterThan(0);
    expect(ingested.state.mindprints.length).toBe(1);
    expect(ingested.readiness.totalSources).toBe(1);
  });
});
