import { describe, expect, it } from "vitest";
import { factualDossier, recoverProfessionalFacts } from "./professional-facts";

const url = "https://www.linkedin.com/in/jane-example";
const doc = (text: string) => [{ url, title: "Jane Example | LinkedIn", text }];
const profile = `# Jane Example
## Experience
### Founder & CEO
[Example Company](https://www.linkedin.com/company/example-company/)
Jan 2020 - Present · 4 yrs
Built a team to replace a legacy system from 1999.
## Education
### [Example University](https://www.linkedin.com/school/example-university/)
Bachelor of Science, Operations
2010 - 2014
## Skills
Project management`;

describe("literal professional background recovery", () => {
  it("recovers exact school, degree, role, employer and dates from LinkedIn markdown", () => {
    const facts = recoverProfessionalFacts(doc(profile));
    expect(facts.education).toEqual([{ school: "Example University", detail: "Bachelor of Science, Operations", years: "2010 - 2014", sourceUrl: url }]);
    expect(facts.career).toEqual([{ organization: "Example Company", title: "Founder & CEO", years: "Jan 2020 - Present", sourceUrl: url }]);
    expect(facts.businesses).toEqual([{ name: "Example Company", relationship: "Founder & CEO", description: "", url: "https://www.linkedin.com/company/example-company/", sourceUrl: url }]);
  });

  it("supports explicit plain provider-record labels without assuming a role from a headline", () => {
    const facts = recoverProfessionalFacts(doc(`Jane Example, CEO of Unstated Company
Education
- School: Example University
- Degree: MSc Operations
- Years: 2013–2015
Experience
- Role: Director
- Company: Public Company
- Dates: 2018–2022
Businesses & affiliations
- Name: Example Foundation
- Relationship: Board member
- Description: Public service organization.
- Website: https://foundation.example.org/`));
    expect(facts.education).toEqual([{ school: "Example University", detail: "MSc Operations", years: "2013–2015", sourceUrl: url }]);
    expect(facts.career).toEqual([{ organization: "Public Company", title: "Director", years: "2018–2022", sourceUrl: url }]);
    expect(facts.businesses).toEqual([{ name: "Example Foundation", relationship: "Board member", description: "Public service organization.", url: "https://foundation.example.org/", sourceUrl: url }]);
  });

  it("reads company headings followed by explicit non-executive role fields", () => {
    const facts = recoverProfessionalFacts(doc("## Employment History\n### Example Engineering\n- **Title**: Executive Assistant\n- **Dates**: 2024 - Present\n- **Description**: Schedule and coordinate meetings.\n### Other Company\n- **Title**: Office Administrator\n- **Dates**: 2020 - 2024"));
    expect(facts.career).toEqual([
      {organization:"Example Engineering",title:"Executive Assistant",years:"2024 - Present",sourceUrl:url},
      {organization:"Other Company",title:"Office Administrator",years:"2020 - 2024",sourceUrl:url},
    ]);
  });

  it("supports an explicitly labelled inline education entry", () => {
    expect(recoverProfessionalFacts(doc("Education: Example University, MSc Operations, 2015.")).education)
      .toEqual([{ school: "Example University", detail: "MSc Operations", years: "2015", sourceUrl: url }]);
  });

  it("does not promote project headings or first-person mentions to schools", () => {
    const facts = recoverProfessionalFacts(doc(`## Education
### Example University
Bachelor of Science
2013 - 2017
#### Academic projects
Built a public archive in 2016.
I mentor students at Other University.`));
    expect(facts.education).toEqual([{ school: "Example University", detail: "Bachelor of Science", years: "2013 - 2017", sourceUrl: url }]);
  });

  it("does not carry an earlier company across a new unlinked peer heading", () => {
    const facts = recoverProfessionalFacts(doc(`## Experience
### [Acme Group](https://www.linkedin.com/company/acme-group/)
#### Senior Engineer
2018 - 2020
### Beta Group
#### Founder
2020 - Present`));
    expect(facts.career).toEqual([{ organization: "Acme Group", title: "Senior Engineer", years: "2018 - 2020", sourceUrl: url }]);
    expect(facts.businesses).toEqual([]);
  });

  it("uses an explicit company link even when its name includes a job-title word", () => {
    const facts = recoverProfessionalFacts(doc(`## Experience
### [Principal Financial Group](https://www.linkedin.com/company/principal-financial-group/)
#### Senior Engineer
Jan 2020 - Present`));
    expect(facts.career).toEqual([{ organization: "Principal Financial Group", title: "Senior Engineer", years: "Jan 2020 - Present", sourceUrl: url }]);
  });

  it("separates an explicit inline role/employer/date entry without inventing ownership for a CEO", () => {
    const facts = recoverProfessionalFacts(doc("## Experience\nCEO at Example Company, 2020 - Present"));
    expect(facts.career).toEqual([{ organization: "Example Company", title: "CEO", years: "2020 - Present", sourceUrl: url }]);
    expect(facts.businesses).toEqual([]);
  });

  it("returns no biography for headings alone, ordinary prose, or invalid citation URLs", () => {
    expect(factualDossier(doc("# Jane Example\nCEO of Example Company\nShe studied at Example University."))).toBeNull();
    expect(factualDossier(doc("## Education\n## Experience\n## Businesses"))).toBeNull();
    expect(factualDossier([{ url: "javascript:alert(1)", text: profile }])).toBeNull();
    expect(factualDossier([{ url: "http://127.0.0.1/profile", text: profile }])).toBeNull();
  });

  it("provides citations and a profile link without creating psychological interpretations", () => {
    const dossier = factualDossier(doc(profile), "2026-11-04T00:00:00Z")!;
    expect(dossier.generatedAt).toBe("2026-11-04T00:00:00Z");
    expect(dossier.links).toEqual([{ platform: "LinkedIn", url, note: "Provided profile source" }]);
    expect(dossier.sources).toEqual([{ url, title: "Jane Example | LinkedIn", kind: "" }]);
    expect(dossier.mbti).toBeNull();
    expect(dossier.inferences).toEqual([]);
    expect(dossier.psychology.workingStyle).toEqual([]);
    expect(recoverProfessionalFacts([...doc(profile), ...doc(profile)]).education).toHaveLength(1);
  });
});
