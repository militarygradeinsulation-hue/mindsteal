import { describe, expect, it, vi } from "vitest";
import { validateCompetition, partnershipDM, savedLandscape, emptyLandscape, hasCompany } from "./competitors";
import { researchCompetitors, type CompetitionDependencies } from "./competitor-research.server";
vi.mock("./public-research-provider.server", () => ({ createPublicResearchProviderState: () => ({}), publicResearchSearchConfigured: () => false }));
const subject = { name: "Ana Example", company: "Acme", role: "CEO" };
const identity = "Ana Example is CEO of Acme, the business software company.";
const rivalry = (name: string) => `Acme competes with ${name} for cloud CRM contracts among small businesses in the United States.`;
const overlap = (name: string) => `Acme and ${name} both offer cloud CRM to small business customers throughout the United States.`;
function fixture(names = ["Beta", "Gamma", "Delta"]) {
  const docs = [{ url: "https://acme.example/team", title: "Acme team", text: identity },
    ...names.map(name => ({ url: `https://news.example/${name}`, title: name, text: rivalry(name) + " " + overlap(name) }))];
  const firms = names.map((name, i) => {
    const fact = { text: "Cloud CRM for small businesses in the US", evidence: [{ source: i + 1, quote: overlap(name) }] };
    return { name, reason: "Competes for the same CRM buyers", relationship: "direct" as const, offering: fact, customers: fact, market: fact, competitionEvidence: [{ source: i + 1, quote: rivalry(name) }] };
  });
  return { docs, raw: { companyConfirmed: true, companyEvidence: [{ source: 0, quote: identity }], industry: "CRM", firms } };
}
describe("source-backed competitors", () => {
  it("keeps three ranked direct competitors and exact source quotes", () => {
    const f = fixture(), r = validateCompetition(f.raw, f.docs, subject);
    expect(r.status).toBe("complete"); expect(r.competitors.map(x => x.name)).toEqual(["Beta", "Gamma", "Delta"]);
    expect(r.competitors[0].competitionEvidence[0].url).toBe(f.docs[1].url);
    expect(savedLandscape(JSON.parse(JSON.stringify(r)), subject)).toEqual(r);
  });
  it("never fills missing direct slots with similar firms", () => {
    const f = fixture(); f.raw.firms[0].competitionEvidence = [];
    const r = validateCompetition(f.raw, f.docs, subject);
    expect(r.status).toBe("insufficient_data"); expect(r.competitors).toHaveLength(2); expect(r.similarFirms[0].name).toBe("Beta");
    expect(partnershipDM(subject, r)).not.toContain("Beta");
  });
  it("rejects whole quotes with fabricated tails and wrong source indexes", () => {
    const f = fixture(["Beta"]); f.raw.firms[0].competitionEvidence[0].quote += " A fabricated claim follows.";
    expect(validateCompetition(f.raw, f.docs, subject).competitors).toHaveLength(0);
    f.raw.firms[0].offering.evidence[0].source = 99;
    expect(validateCompetition(f.raw, f.docs, subject).similarFirms).toHaveLength(0);
  });
  it("requires identity context and all three overlaps for both firms", () => {
    const f = fixture(["Beta"]); f.docs[0].text = "Acme is a different company with an unrelated owner.";
    expect(validateCompetition(f.raw, f.docs, subject).status).toBe("ambiguous_company");
    const g = fixture(["Beta"]); g.raw.firms[0].market.evidence = [{ source: 0, quote: identity }];
    expect(validateCompetition(g.raw, g.docs, subject).competitors).toHaveLength(0);
  });
  it("deduplicates firms, excludes self and refuses negated competition", () => {
    const f = fixture(["Beta", "Beta", "Acme"]);
    expect(validateCompetition(f.raw, f.docs, subject).competitors).toHaveLength(1);
    const g = fixture(["Beta"]); const q = "Acme and Beta are not competitors; their markets do not overlap.";
    g.docs[1].text += q; g.raw.firms[0].competitionEvidence = [{ source: 1, quote: q }];
    expect(validateCompetition(g.raw, g.docs, subject).competitors).toHaveLength(0);
  });
  it("supports short company names and invalidates employer/person changes", () => {
    expect(hasCompany("IBM")).toBe(true); expect(hasCompany("Company not provided")).toBe(false);
    const f = fixture(), r = validateCompetition(f.raw, f.docs, subject);
    expect(savedLandscape(r, { ...subject, company: "Other" })).toBeUndefined();
    expect(savedLandscape(r, { ...subject, name: "Other Person" })).toBeUndefined();
    expect(savedLandscape({ broken: true }, subject)).toBeUndefined();
  });
  it("drafts truthful personalized outreach for full, partial and absent research", () => {
    const f = fixture(), r = validateCompetition(f.raw, f.docs, subject), dm = partnershipDM(subject, r);
    expect(dm).toContain("Hi Ana"); expect(dm).toContain("Acme"); expect(dm).toContain("Beta, Gamma, Delta");
    expect(dm).not.toMatch(/so far|rare|very few|shown it|clients|response rate/i);
    expect(partnershipDM(subject)).not.toContain("undefined");
    expect(partnershipDM({ name: "", company: "" })).not.toContain("Company not provided");
  });
});
describe("competitor research pipeline", () => {
  const dependencies = (): CompetitionDependencies => {
    const f = fixture();
    return { configured: () => true, search: async () => f.docs.map(d => ({ url: d.url })),
      read: async url => f.docs.find(d => d.url === url) || null, extract: async () => f.raw };
  };
  it("runs discovery → page retrieval → evidence validation → serialized report → DM", async () => {
    const deps = dependencies(), search = vi.spyOn(deps, "search"), read = vi.spyOn(deps, "read");
    const r = await researchCompetitors(subject, deps);
    expect(search).toHaveBeenCalledTimes(3); expect(read).toHaveBeenCalledTimes(4);
    expect(r.status).toBe("complete");
    expect(partnershipDM(subject, savedLandscape(JSON.parse(JSON.stringify(r)), subject))).toContain("Delta");
  });
  it("handles missing companies, unavailable providers, blocked pages and extraction failure", async () => {
    const deps = dependencies(); const spy = vi.spyOn(deps, "search");
    expect((await researchCompetitors({ ...subject, company: "" }, deps)).status).toBe("no_company"); expect(spy).not.toHaveBeenCalled();
    deps.configured = () => false; expect((await researchCompetitors(subject, deps)).status).toBe("unavailable");
    deps.configured = () => true; deps.read = async () => null;
    expect((await researchCompetitors(subject, deps)).status).toBe("insufficient_data");
    const failed = dependencies(); failed.extract = async () => { throw new Error("upstream"); };
    expect((await researchCompetitors(subject, failed)).status).toBe("unavailable");
  });
  it("does not retrieve private or social URLs or treat snippets as proof", async () => {
    const deps = dependencies(); deps.search = async () => [{ url: "https://127.0.0.1/admin" }, { url: "https://www.linkedin.com/in/person" }];
    const read = vi.spyOn(deps, "read");
    expect((await researchCompetitors(subject, deps)).status).toBe("insufficient_data"); expect(read).not.toHaveBeenCalled();
  });
});
