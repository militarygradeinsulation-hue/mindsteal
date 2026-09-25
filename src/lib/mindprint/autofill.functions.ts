import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type AutofillSource = { url: string; title: string; kind: "linkedin" | "company_bio" | "article" | "website" | "podcast_transcript" | "video_transcript"; excerpts: string[] };
export type AutofillResult = {
  ok: boolean; error?: string;
  name: string; role: string; company: string; headline: string; about: string;
  posts: string[]; sources: AutofillSource[]; searched: number;
};

const FC = "https://api.firecrawl.dev/v2";
const empty = (error: string, searched = 0): AutofillResult => ({ ok: false, error, name: "", role: "", company: "", headline: "", about: "", posts: [], sources: [], searched });

async function fc(path: string, body: unknown, key: string) {
  const r = await fetch(`${FC}/${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) { console.error(`Firecrawl ${path} [${r.status}]: ${text}`); return { failed: r.status, body: text }; }
  try { return JSON.parse(text); } catch { return null; }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["name", "role", "company", "headline", "about", "posts", "sources"],
  properties: {
    name: { type: "string" }, role: { type: "string" }, company: { type: "string" }, headline: { type: "string" }, about: { type: "string" },
    posts: { type: "array", items: { type: "string" } },
    sources: { type: "array", items: { type: "object", additionalProperties: false, required: ["index", "kind", "excerpts"], properties: {
      index: { type: "integer" }, kind: { type: "string", enum: ["linkedin", "company_bio", "article", "website", "podcast_transcript", "video_transcript"] },
      excerpts: { type: "array", items: { type: "string" } } } } },
  },
};

async function extract(docs: { url: string; title: string; text: string }[], url: string, apiKey: string) {
  const corpus = docs.map((d, i) => `### SOURCE ${i}\nURL: ${d.url}\nTITLE: ${d.title}\n${d.text.slice(0, 4000)}`).join("\n\n");
  const instructions = `You extract professional profile facts about the person behind this LinkedIn URL: ${url}
Rules:
- Use ONLY the sources given. Never guess. Leave a field "" if not stated.
- Ignore sources that are clearly about a different person with a similar name.
- "about" and "posts" and "excerpts" must be copied VERBATIM (exact sentences) from the sources, written or said by this person where possible. No paraphrasing.
- Excerpts: up to 6 per source, each 1-3 sentences, showing how the person communicates, decides, or what they prioritize. Skip navigation/boilerplate.
- Never include protected or sensitive traits (health, religion, politics, ethnicity, orientation, family).
Keep the response under 1500 words.`;
  const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra", stream: true, store: false,
      reasoning: { effort: "low", summary: "auto" }, include: ["reasoning.encrypted_content"],
      instructions, input: corpus,
      text: { format: { type: "json_schema", name: "profile", strict: true, schema: SCHEMA } },
    }),
  });
  if (!r.ok || !r.body) {
    const t = await r.text();
    console.error(`AI gateway [${r.status}]: ${t}`);
    throw new Error(r.status === 402 ? "AI credits are used up. Add credits in Settings → Plans & credits." : r.status === 429 ? "Too many requests right now. Try again in a minute." : `AI analysis failed (${r.status}).`);
  }
  const reader = r.body.getReader(); const dec = new TextDecoder();
  let buf = "", out = "", refused = false;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const d = line.slice(5).trim(); if (!d || d === "[DONE]") continue;
      try {
        const ev = JSON.parse(d);
        if (ev.type === "response.output_text.delta") out += ev.delta;
        else if (ev.type === "response.refusal.delta") refused = true;
        else if (ev.type === "error" || ev.type === "response.failed") throw new Error("AI analysis failed.");
      } catch (e) { if (e instanceof Error && e.message.startsWith("AI")) throw e; }
    }
  }
  if (refused || !out) throw new Error("The AI couldn't analyze these sources.");
  return JSON.parse(out) as { name: string; role: string; company: string; headline: string; about: string; posts: string[]; sources: { index: number; kind: AutofillSource["kind"]; excerpts: string[] }[] };
}

export const autofillFromLinkedIn = createServerFn({ method: "POST" })
  .validator((d) => z.object({ url: z.string().trim().url().max(500) }).parse(d))
  .handler(async ({ data }): Promise<AutofillResult> => {
    const fcKey = process.env["FIRECRAWL_API_KEY"]; const aiKey = process.env["LOVABLE_API_KEY"];
    if (!fcKey || !aiKey) return empty("Web search isn't configured.");
    const m = data.url.match(/linkedin\.com\/in\/([^/?#]+)/i);
    if (!m) return empty("That doesn't look like a LinkedIn profile link (linkedin.com/in/…).");
    const slug = decodeURIComponent(m[1]);
    const nameGuess = slug.replace(/-[0-9a-f]{5,}$/i, "").replace(/[-_]+/g, " ").replace(/\d+/g, "").trim();

    const t0 = Date.now();
    const [direct, s1, s2] = await Promise.all([
      Promise.resolve(null),
      fc("search", { query: `site:linkedin.com ${nameGuess} ${slug}`, limit: 5 }, fcKey),
      fc("search", { query: `"${nameGuess}" interview OR podcast OR bio`, limit: 4, timeout: 30000, scrapeOptions: { formats: ["markdown"], onlyMainContent: true } }, fcKey),
    ]);
    if ([direct, s1, s2].every((x) => x && "failed" in x && x.failed === 402)) return empty("Your Firecrawl account is out of credits. Top up at firecrawl.dev.");

    console.log(`[autofill] search ${Date.now() - t0}ms`);
    const docs: { url: string; title: string; text: string }[] = [];
    const seen = new Set<string>();
    const add = (url: string, title: string, text: string) => { if (!url || seen.has(url) || !text || text.trim().length < 40) return; seen.add(url); docs.push({ url, title: title || url, text }); };
    const dmd = direct?.data?.markdown ?? direct?.markdown;
    if (dmd && !/sign in|join linkedin|authwall/i.test(dmd.slice(0, 400))) add(data.url, direct?.data?.metadata?.title ?? "LinkedIn profile", dmd);
    const results = [...((s1?.data?.web ?? s1?.data) || []), ...((s2?.data?.web ?? s2?.data) || [])] as { url: string; title?: string; description?: string; markdown?: string }[];
    for (const r of results) add(r.url, r.title ?? "", [r.description, r.markdown].filter(Boolean).join("\n\n"));
    if (!docs.length) return empty("No public information was found for this profile. Paste their profile text instead.");

    try {
      const t1 = Date.now();
      const x = await extract(docs.slice(0, 8), data.url, aiKey);
      console.log(`[autofill] ai ${Date.now() - t1}ms`);
      // Keep only quotes that actually appear in the retrieved source.
      const allText = norm(docs.map((d) => d.text).join(" "));
      const real = (q: string) => q.trim().length > 15 && allText.includes(norm(q).slice(0, 120));
      const sources: AutofillSource[] = x.sources
        .filter((s) => docs[s.index])
        .map((s) => ({ url: docs[s.index].url, title: docs[s.index].title, kind: s.kind, excerpts: s.excerpts.filter((q) => norm(docs[s.index].text).includes(norm(q).slice(0, 120)) && q.trim().length > 15) }))
        .filter((s) => s.excerpts.length);
      return { ok: true, name: x.name, role: x.role, company: x.company, headline: x.headline, about: real(x.about) ? x.about : "", posts: x.posts.filter(real), sources, searched: docs.length };
    } catch (e) {
      return empty(e instanceof Error ? e.message : "AI analysis failed.", docs.length);
    }
  });
