import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PUBLIC_ORIGIN, PUBLIC_NAME, homepageStructuredData, faqStructuredData,
  jsonLd, mindprintFAQ, publicPageHead,
} from "../src/lib/mindprint/public-seo";

const file = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("public Mindprint SEO and AEO", () => {
  it("uses one consistent public canonical site for sitemap, schema and FAQ", () => {
    const sitemap = file("public/sitemap.xml");
    expect(PUBLIC_ORIGIN).toBe("https://forensicai.technology");
    expect(sitemap).not.toContain("mindsteal.lovable.app");
    expect(sitemap.startsWith('<?xml version="1.0"')).toBe(true);
    for (const url of ["/", "/methodology", "/how-it-works", "/privacy", "/purchase-info"]) {
      expect(sitemap).toContain("<loc>" + PUBLIC_ORIGIN + url + "</loc>");
    }
    expect(sitemap).not.toContain("/api/");
    expect(sitemap).not.toContain("/reports/");
    expect(sitemap).not.toContain("/brief/");
    expect(sitemap).not.toContain("token=");
    for (const slug of ["stay-dry-roofing", "joe-degrandis", "joe-ciuni", "hamida-architects"]) {
      expect(sitemap).toContain("<loc>" + PUBLIC_ORIGIN + "/golden-preview/" + slug + "</loc>");
    }
  });
  it("exposes source-grounded application identity without outdated checkout offers", () => {
    const json = JSON.parse(jsonLd(homepageStructuredData)) as {
      "@graph": Array<{ "@type": string; name?: string; offers?: unknown; provider?: unknown; }>
    };
    const app = json["@graph"].find(node => node["@type"] === "SoftwareApplication");
    const service = json["@graph"].find(node => node["@type"] === "Service");
    expect(app?.name).toBe(PUBLIC_NAME);
    expect(service?.name).toContain("Golden Report");
    expect(app?.offers).toBeUndefined();
    expect(service?.offers).toBeUndefined();
    expect(json["@graph"].find(node => node["@type"] === "Organization")?.name).toBe("Aetheris Technology");
    expect(JSON.stringify(json)).not.toContain("aggregateRating");
    expect(JSON.stringify(json)).not.toContain('"/#try-mindprint"');
  });
  it("all FAQ answers in structured data come from the same visible content", () => {
    const faq = JSON.parse(jsonLd(faqStructuredData)) as {
      "@type": string; mainEntity: Array<{name: string; acceptedAnswer: {text:string}}>
    };
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity.length).toBe(mindprintFAQ.length);
    faq.mainEntity.forEach((item, i) => {
      expect(item.name).toBe(mindprintFAQ[i].question);
      expect(item.acceptedAnswer.text).toBe(mindprintFAQ[i].answer);
    });
    expect(mindprintFAQ.some(x => x.answer.includes("does not read thoughts"))).toBe(true);
    expect(mindprintFAQ.some(x => x.answer.includes("meeting"))).toBe(true);
    expect(mindprintFAQ.some(x => x.answer.includes("LinkedIn profile ranking"))).toBe(true);
  });
  it("publishes canonical, social and crawler metadata consistently", () => {
    const paths = ["/", "/how-it-works", "/methodology", "/privacy", "/purchase-info", "/golden-preview/stay-dry-roofing"];
    for (const path of paths) {
      const head = publicPageHead(path, "Example title", "Example description");
      expect(head.links).toEqual([{ rel: "canonical", href: PUBLIC_ORIGIN + path }]);
      expect(head.meta).toContainEqual({ name: "robots", content: "index, follow, max-image-preview:large" });
      expect(head.meta).toContainEqual({ property: "og:url", content: PUBLIC_ORIGIN + path });
      expect(head.meta).toContainEqual({ name: "twitter:title", content: "Example title" });
      expect(head.meta).toContainEqual({ property: "og:image", content: PUBLIC_ORIGIN + "/mindprint-proof-hero.webp" });
      expect(JSON.parse(head.scripts[0].children)["@graph"]).toBeDefined();
    }
  });
  it("makes public guides and report previews discoverable from the home page", () => {
    const home = file("src/routes/index.tsx");
    const llms = file("public/llms.txt");
    for (const path of ["/how-it-works", "/methodology", "/privacy", "/purchase-info"]) {
      expect(home).toContain('to="' + path + '"');
      expect(llms).toContain(PUBLIC_ORIGIN + path);
    }
    expect(home).toContain('to="/golden-preview/$slug"');
    expect(llms).not.toMatch(/https:\/\/[^\s)]+\/(?:reports|shared-intel|brief|examples)\//);
    const preview = file("src/routes/golden-preview.$slug.tsx");
    expect(preview).toContain("throw notFound()");
    expect(preview).toContain("modeled exposure is not a verified loss");
    expect(mindprintFAQ.some(x => x.question === "What is Mind Space?")).toBe(true);
  });
  it("links the existing public branded icon from the root and manifest", () => {
    const root = file("src/routes/__root.tsx");
    const manifest = JSON.parse(file("public/manifest.webmanifest")) as { icons: Array<{src: string}> };
    expect(root).toContain('href: "/favicon.svg"');
    expect(file("public/favicon.svg")).toContain("<svg");
    expect(manifest.icons.some(icon => icon.src === "/favicon.svg")).toBe(true);
    expect(file("src/routes/how-it-works.tsx")).not.toContain("$20 Report");
  });
  it("allows publicly useful content but discourages crawling confidential routes", () => {
    const robots = file("public/robots.txt");
    expect(robots).toContain("Sitemap: " + PUBLIC_ORIGIN + "/sitemap.xml");
    for (const restricted of ["/api/","/reports/","/brief/","/unlock","/overview","/shared-intel/","/brain-report","/godseye","/examples/","/resume-studio","/scan"]) {
      expect(robots).toContain("Disallow: " + restricted);
    }
    expect(robots).toContain("Allow: /");
    const app = file("src/routes/_app.tsx");
    const reports = file("src/routes/reports.$id.tsx");
    expect(app).toContain('name: "robots", content: "noindex');
    expect(reports).toContain('name: "robots", content: "noindex');
  });
});
