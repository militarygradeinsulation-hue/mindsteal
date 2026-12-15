import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  localResearchGraph, mergeResearchGraph,
  type ResearchGraphDocument, type ResearchGraphResult,
} from "./scrapegraph-evidence";

type GraphCandidate = { kind?: string; quote?: string; sourceUrl?: string };
const MAX_TIMEOUT = 15_000;
const MAX_STDOUT = 64_000;
const localOllama = (): boolean => {
  const host = process.env.OLLAMA_HOST?.trim();
  if (!host) return false;
  try {
    const url = new URL(/^https?:\/\//.test(host) ? host : "http://" + host);
    return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(url.hostname) &&
      ["http:", "https:"].includes(url.protocol);
  } catch { return false; }
};

/** ScrapeGraphAI is additive. No new service required: it runs only when
 * the existing host has Python, the open-source package and local Ollama.
 * It operates on identity-approved local source copies, not arbitrary URLs.
 * If unavailable, the deterministic local graph remains fully functional.
 */
export async function extractResearchGraph(
  documents: readonly ResearchGraphDocument[],
): Promise<ResearchGraphResult> {
  const baseline = localResearchGraph(documents);
  if (process.env.SCRAPEGRAPHAI_ENABLED !== "on" || !localOllama()) return baseline;
  const script = resolve(process.cwd(), "tools", "scrapegraphai_worker.py");
  if (!existsSync(script)) return baseline;
  const docs = documents.filter(doc => doc.evidenceClass !== "search_excerpt" && doc.text.trim().length >= 120)
    .slice(0, 2).map(doc => ({ url: doc.url, title: doc.title, text: doc.text.slice(0, 16000) }));
  if (!docs.length) return baseline;
  try {
    const candidates = await new Promise<GraphCandidate[]>((done) => {
      let result = "";
      let completed = false;
      const finish = (value: GraphCandidate[]) => { if (completed) return; completed = true; done(value); };
      const child = spawn(process.env.SCRAPEGRAPHAI_PYTHON || "python3", ["-I", script], {
        cwd: process.cwd(), stdio: ["pipe", "pipe", "ignore"],
        env: {
          PATH: process.env.PATH || "/usr/bin:/bin",
          HOME: process.env.HOME || "/tmp",
          OLLAMA_HOST: process.env.OLLAMA_HOST || "",
          SCRAPEGRAPHAI_MODEL: process.env.SCRAPEGRAPHAI_MODEL || "ollama/llama3.2",
        },
      });
      if (!child.stdout || !child.stdin) { child.kill(); finish([]); return; }
      const timer = setTimeout(() => { child.kill("SIGKILL"); finish([]); }, MAX_TIMEOUT);
      child.on("error", () => { clearTimeout(timer); finish([]); });
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        result += chunk;
        if (result.length > MAX_STDOUT) { child.kill("SIGKILL"); clearTimeout(timer); finish([]); }
      });
      child.on("close", code => {
        clearTimeout(timer);
        if (completed || code !== 0) return finish([]);
        try {
          const data: unknown = JSON.parse(result);
          const payload = data as { facts?: GraphCandidate[] };
          finish(Array.isArray(payload.facts) ? payload.facts.slice(0, 30) : []);
        } catch { finish([]); }
      });
      child.stdin.on("error", () => undefined);
      child.stdin.end(JSON.stringify({ documents: docs }));
    });
    return mergeResearchGraph(baseline, candidates, documents);
  } catch {
    return baseline;
  }
}
