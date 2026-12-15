import { expect, it } from "vitest";
import {
  sampleProfile as a,
  decisionText,
} from "../../../tests/report-ui/intelligence-view-sample";
import { executiveBrief, podcastGuide } from "./profile-outputs";
import { buildResume } from "./profile-resume";
import { meetingBrief } from "./generators";
import type { Model } from "./model";

const example =
  "We changed our automation process because engineering teams needed faster testing.";
const b = {
  ...a,
  id: "b",
  subject: { ...a.subject, name: "Drew Taylor", company: "Stone Systems" },
  sources: [{ ...a.sources[0], name: "Product team", text: example }],
  evidence: [{ ...a.evidence[0], rawExcerpt: example }],
};
it("changes meeting content even for identical scores and roles", () => {
  const m = {} as Model;
  const x = meetingBrief(m, a, ""),
    y = meetingBrief(m, b, "");
  expect(x.read.join(" ")).toContain(decisionText);
  expect(y.read.join(" ")).toContain(example);
  for (const field of ["opening", "askThem", "proof", "nextStep"] as const)
    expect(x[field]).not.toEqual(y[field]);
  expect(JSON.stringify(y)).not.toContain("Example Works");
  expect(JSON.stringify(x)).not.toContain("stale-citation");
});
it("builds source-linked interview cues with elapsed minutes and a closing question", () => {
  const cues = podcastGuide(a, 30);
  expect(cues[0].question).toContain("Taylor");
  expect(cues.some((c) => c.source?.detail === decisionText)).toBe(true);
  expect(cues.at(-1)!.minute).toBeLessThan(30);
  expect(cues.map((c) => c.topic)).toContain("Hire, coach or fire");
  expect(podcastGuide(a, 15, "pricing")[0].question).toContain("pricing");
  expect(
    cues.every((c) => c.question.includes("?") && c.follow.includes("?")),
  ).toBe(true);
});
it("drafts only documented experience and never uses capture dates as employment dates", () => {
  const { text } = buildResume(a);
  expect(text).toContain("Operations Director");
  expect(text).toContain("2020 - 2023");
  expect(text).toContain("Northline Studio");
  expect(text).not.toMatch(/2011|2012|2024|unsupported|changed our regional/);
});
it("keeps only individually stated accomplishments and exact profile skills", () => {
  const url = "https://www.linkedin.com/in/taylor-example";
  const text =
    "I managed a team of 12 designers.\nWe increased revenue by 60%.\nSkills\nFigma, Prototyping\nEducation\nPrivate text";
  const mp = {
    ...a,
    subject: { ...a.subject, linkedinUrl: url },
    sources: [{ ...a.sources[0], text, url }],
  };
  expect(buildResume(mp).text).toContain("Managed a team of 12 designers.");
  expect(buildResume(mp).text).toContain("Figma · Prototyping");
  expect(buildResume(mp).text).not.toMatch(/60%|Private text|Northline/);
});
it("excludes private notes and unsupported content from every output", () => {
  const profile = {
    ...a,
    sources: a.sources.map((s) => ({ ...s, type: "meeting_notes" as const })),
  };
  expect(
    JSON.stringify([
      executiveBrief(profile),
      podcastGuide(profile, 60),
      buildResume(profile),
    ]),
  ).not.toMatch(/regional expansion|unsupported|Northline/);
  const thin = { ...b, sources: [], evidence: [] };
  expect(executiveBrief(thin).sources).toHaveLength(0);
  expect(buildResume(thin).text).toBe("Drew Taylor");
  expect(podcastGuide(thin, 15)[0].question).toContain("Stone Systems");
});
it("uses a pasted career section even when there is no public URL", () => {
  const mp = {
    ...a,
    sources: [
      {
        ...a.sources[0],
        url: "",
        text: "Experience\nDesign Director at Acme Studio | 2021 - 2024\nEducation\nCentral University\nBA Design",
      },
    ],
  };
  const { text } = buildResume(mp);
  expect(text).toContain("Design Director · Acme Studio · 2021 - 2024");
  expect(text).toContain("Central University");
  expect(text).not.toContain("Northline");
});
it("distinguishes similar subjects even when the same topic appears in both profiles", () => {
  const text = decisionText.replace(
    "regional expansion plan",
    "service schedule",
  );
  const c = {
    ...a,
    sources: [{ ...a.sources[0], text }],
    evidence: [{ ...a.evidence[0], rawExcerpt: text }],
  };
  expect(executiveBrief(c).opening).toContain("service schedule");
  expect(executiveBrief(c).opening).not.toEqual(executiveBrief(a).opening);
  expect(podcastGuide(a, 60).map((c) => c.topic)).not.toContain(
    "served and project",
  );
});

it("does not crash when a documented role differs only in casing and lacks a first-person profile capture", () => {
  const mp = {
    ...a,
    subject: { ...a.subject, role: "operations director" },
    sources: a.sources.map(s => ({ ...s, type: "article" as const, observationType: "observed" as const })),
  };
  const result = buildResume(mp);
  expect(result.text).toContain("Operations Director");
  expect(result.refs.length).toBeGreaterThan(0);
});

it("builds a résumé immediately from a captured professional profile without a pre-existing dossier", () => {
  const url="https://www.linkedin.com/in/taylor-example";
  const mp={
    ...a,
    dossier:undefined,
    subject:{...a.subject,linkedinUrl:url,role:"Design Director",company:"Acme Studio"},
    sources:[{...a.sources[0],url,text:"Experience\nDesign Director at Acme Studio | 2021 - 2024\nEducation\nCentral University\nBA Design\nSkills: Figma; Prototyping\nCertifications: Product Design Certificate\nI managed a team of 12 designers."}],
    evidence:[],
  };
  const resume=buildResume(mp);
  expect(resume.hasProfessionalContent).toBe(true);
  expect(resume.text).toContain("Design Director");
  expect(resume.text).toContain("Acme Studio");
  expect(resume.text).toContain("2021 - 2024");
  expect(resume.text).toContain("Central University");
  expect(resume.text).toContain("Figma · Prototyping");
  expect(resume.text).toContain("Product Design Certificate");
  expect(resume.text).not.toContain("Northline");
});

it("marks a profile with no professional sources as incomplete rather than fabricating a résumé",()=>{
  const resume=buildResume({...a,sources:[],evidence:[]});
  expect(resume.hasProfessionalContent).toBe(false);
  expect(resume.text).toBe("Taylor Example");
  expect(resume.sectionCount).toBe(0);
});
