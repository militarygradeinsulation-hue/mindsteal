import { Plugin } from "@opencode/plugin";
import {
  createPublicResearchProviderState,
  publicResearchProviderSummary,
  retrievePublicResearchPage,
} from "../../../src/lib/mindprint/public-research-provider.server";
import { htmlToReadableText } from "../../../src/lib/mindprint/scrapedo-reader.server";
import {
  buildScraperResearchPlan,
  triageAndExtractScrapedPages,
  type ScrapedPageInput,
} from "../../../src/lib/mindprint/scraper-ingest";

export default Plugin.define({
  id: "mindprint.scraper",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: "mindprint",
        description:
          "MINDPRINT by Aetheris web scraping, identity-corroborated source triage, evidence extraction, and vault ingestion tools.",
      });

      editor.add({
        name: "research_plan",
        description:
          "Build MINDPRINT multi-lane discovery search queries (LinkedIn footprint, biography/career, interviews/podcasts, articles, and platform lanes) for a person and company.",
        input: {
          type: "object",
          properties: {
            name: { type: "string", description: "Subject full name" },
            company: { type: "string", description: "Company or employer (e.g. 'MFR (mfr.io)')" },
            role: { type: "string", description: "Role or title" },
            headline: { type: "string", description: "LinkedIn headline" },
            linkedinUrl: { type: "string", description: "Exact LinkedIn profile URL" },
          },
          required: ["name"],
          additionalProperties: false,
        },
        options: { namespace: "mindprint", codemode: true },
        execute: async (input) => {
          const args = input as {
            name: string;
            company?: string;
            role?: string;
            headline?: string;
            linkedinUrl?: string;
          };
          const plan = buildScraperResearchPlan(args);
          return { content: JSON.stringify(plan, null, 2) };
        },
      });

      editor.add({
        name: "scrape_urls",
        description:
          "Read public URLs through MINDPRINT's retrieval cascade (r.jina.ai paced reader -> Firecrawl -> Scrape.do -> direct HTML readable extraction) and return validated markdown pages.",
        input: {
          type: "object",
          properties: {
            urls: {
              type: "array",
              items: { type: "string" },
              description: "HTTPS public URLs to scrape",
            },
          },
          required: ["urls"],
          additionalProperties: false,
        },
        options: { namespace: "mindprint", codemode: true },
        execute: async (input, toolCtx) => {
          const { urls } = input as { urls: string[] };
          const state = createPublicResearchProviderState();
          const pages: Array<{ url: string; title?: string; text: string; via: string }> = [];

          for (const rawUrl of urls.slice(0, 20)) {
            if (toolCtx.signal?.aborted) break;
            const cascaded = await retrievePublicResearchPage(rawUrl, state);
            if (cascaded?.markdown) {
              pages.push({
                url: cascaded.url,
                title: cascaded.title,
                text: cascaded.markdown,
                via: "mindprint_cascade",
              });
              continue;
            }
            try {
              const res = await fetch(rawUrl, {
                signal: toolCtx.signal,
                headers: {
                  "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                  Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
                },
              });
              if (res.ok) {
                const html = await res.text();
                const parsed = htmlToReadableText(html);
                if (parsed.text.length >= 170) {
                  pages.push({
                    url: rawUrl,
                    title: parsed.title,
                    text: parsed.text,
                    via: "direct_html_reader",
                  });
                }
              }
            } catch {
              // Unreachable URLs are reported in summary diagnostics
            }
          }

          return {
            content: JSON.stringify(
              {
                requested: urls.length,
                retrieved: pages.length,
                pages,
                providerSummary: publicResearchProviderSummary(state),
              },
              null,
              2,
            ),
          };
        },
      });

      editor.add({
        name: "triage_and_extract",
        description:
          "Run MINDPRINT's identity attribution triage, deterministic behavioral evidence extraction, and structured career/education/business fact recovery on scraped pages (including pages scraped via OpenCode's browser tool).",
        input: {
          type: "object",
          properties: {
            subject: {
              type: "object",
              properties: {
                name: { type: "string" },
                company: { type: "string" },
                role: { type: "string" },
                headline: { type: "string" },
                linkedinUrl: { type: "string" },
              },
              required: ["name"],
              additionalProperties: false,
            },
            pages: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  url: { type: "string" },
                  title: { type: "string" },
                  description: { type: "string" },
                  text: { type: "string" },
                  type: { type: "string" },
                  observationType: { type: "string", enum: ["observed", "user_provided"] },
                },
                required: ["url", "text"],
                additionalProperties: false,
              },
            },
            requireCorroboration: {
              type: "boolean",
              description: "Whether to enforce strict name+company/LinkedIn attribution triage (default true)",
            },
          },
          required: ["subject", "pages"],
          additionalProperties: false,
        },
        options: { namespace: "mindprint", codemode: true },
        execute: async (input) => {
          const args = input as {
            subject: {
              name: string;
              company?: string;
              role?: string;
              headline?: string;
              linkedinUrl?: string;
            };
            pages: ScrapedPageInput[];
            requireCorroboration?: boolean;
          };
          const result = await triageAndExtractScrapedPages(args);
          return { content: JSON.stringify(result, null, 2) };
        },
      });

      editor.add({
        name: "push_to_mindprint",
        description:
          "Push scraped and corroborated pages to the MINDPRINT /api/public/import endpoint (persists to mindprint_vault when a gateToken or MINDPRINT_GATE_TOKEN is provided).",
        input: {
          type: "object",
          properties: {
            endpointUrl: {
              type: "string",
              description: "Defaults to https://mindsteal.lovable.app/api/public/import",
            },
            gateToken: {
              type: "string",
              description: "Optional x-mp-gate token (or set MINDPRINT_GATE_TOKEN in env) to persist into your vault",
            },
            mindprintId: { type: "string" },
            subject: {
              type: "object",
              properties: {
                name: { type: "string" },
                company: { type: "string" },
                role: { type: "string" },
                headline: { type: "string" },
                profileUrl: { type: "string" },
              },
              required: ["name"],
              additionalProperties: false,
            },
            pages: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  url: { type: "string" },
                  title: { type: "string" },
                  description: { type: "string" },
                  text: { type: "string" },
                  type: { type: "string" },
                  observationType: { type: "string", enum: ["observed", "user_provided"] },
                },
                required: ["url", "text"],
                additionalProperties: false,
              },
            },
            requireCorroboration: { type: "boolean" },
          },
          required: ["subject", "pages"],
          additionalProperties: false,
        },
        options: { namespace: "mindprint", codemode: true },
        execute: async (input, toolCtx) => {
          const args = input as {
            endpointUrl?: string;
            gateToken?: string;
            mindprintId?: string;
            subject: {
              name: string;
              company?: string;
              role?: string;
              headline?: string;
              profileUrl?: string;
            };
            pages: ScrapedPageInput[];
            requireCorroboration?: boolean;
          };
          const url = args.endpointUrl || process.env.MINDPRINT_IMPORT_URL || "https://mindsteal.lovable.app/api/public/import";
          const token = args.gateToken || process.env.MINDPRINT_GATE_TOKEN;
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (token) headers["x-mp-gate"] = token;

          const res = await fetch(url, {
            method: "POST",
            headers,
            signal: toolCtx.signal,
            body: JSON.stringify({
              mindprintId: args.mindprintId,
              subject: args.subject,
              pages: args.pages,
              requireCorroboration: args.requireCorroboration ?? true,
              userConsent: true,
            }),
          });
          const body = await res.text();
          return { content: `HTTP ${res.status}\n${body}` };
        },
      });
    });
  },
});
