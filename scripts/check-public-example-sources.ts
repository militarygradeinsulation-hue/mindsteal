import { PUBLIC_EXAMPLES } from "../src/lib/mindprint/public-examples";

const MAX_REVIEW_AGE_DAYS = 90;
const TIMEOUT_MS = 15_000;

type CheckResult = { person: string; label: string; url: string; status: string; ok: boolean };

async function checkUrl(person: string, label: string, url: string): Promise<CheckResult> {
  const request = async (method: "HEAD" | "GET") => fetch(url, {
    method,
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "Mindprint-public-source-monitor/1.0", ...(method === "GET" ? { range: "bytes=0-0" } : {}) },
  });

  try {
    let response = await request("HEAD");
    if (response.status === 405 || response.status === 501) response = await request("GET");

    // Some publishers block automated requests. Report these as inconclusive rather than broken.
    if ([401, 403, 429].includes(response.status)) {
      return { person, label, url, status: `BLOCKED / RATE-LIMITED (${response.status})`, ok: true };
    }

    return {
      person,
      label,
      url,
      status: `${response.status} ${response.statusText}`.trim(),
      ok: response.ok,
    };
  } catch (error) {
    return {
      person,
      label,
      url,
      status: error instanceof Error ? error.message : String(error),
      ok: false,
    };
  }
}

const now = Date.now();
let failed = false;
for (const person of PUBLIC_EXAMPLES) {
  const reviewedAt = Date.parse(`${person.reviewedOn}T00:00:00Z`);
  const ageDays = Number.isFinite(reviewedAt) ? Math.floor((now - reviewedAt) / 86_400_000) : Number.POSITIVE_INFINITY;
  console.log(`\n## ${person.name} — reviewed ${person.reviewedOn} (${ageDays} days ago)`);
  if (ageDays > MAX_REVIEW_AGE_DAYS) {
    console.error(`STALE REVIEW: ${person.name} has not had an editorial review in ${MAX_REVIEW_AGE_DAYS} days.`);
    failed = true;
  }

  const results = await Promise.all(person.sources.map(source => checkUrl(person.name, source.label, source.url)));
  for (const result of results) {
    const marker = result.ok ? "OK" : "FAIL";
    console.log(`[${marker}] ${result.label}: ${result.status} — ${result.url}`);
    if (!result.ok) failed = true;
  }
}

if (failed) {
  console.error("\nPublic example source monitoring found broken links or overdue editorial reviews.");
  process.exitCode = 1;
} else {
  console.log("\nAll public example source links responded successfully or were blocked from automated checks; all reviews are within the freshness window.");
}
