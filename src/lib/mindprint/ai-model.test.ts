import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MINDPRINT_TEXT_AI_MODEL } from "./ai-model";

const here = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const TEXT_SERVICES = [
  "./autofill.functions.ts",
  "./chat.server.ts",
  "./reply.server.ts",
  "./report-chat.server.ts",
  "./simulate.server.ts",
  "./resume-studio.server.ts",
  "./detective-engage.server.ts",
] as const;

describe("Lovable AI costs and compatibility", () => {
  it("uses the verified least-expensive Mindprint text model everywhere", () => {
    expect(MINDPRINT_TEXT_AI_MODEL).toBe("openai/gpt-6-luna");
    for (const file of TEXT_SERVICES) {
      const source = here(file);
      expect(source, file).toContain("MINDPRINT_TEXT_AI_MODEL");
      expect(source, file).not.toContain("openai/gpt-6-astra");
      expect(source, file).not.toContain("google/gemini-2.5-flash");
    }
  });

  it("preserves attribution and strict schema for deep scans", () => {
    const scan = here("./autofill.functions.ts");
    expect(scan).toContain("buildBalancedDossierCorpus");
    expect(scan).toContain("readDossierResponse");
    expect(scan).toContain("json_schema");
    expect(scan).toContain("strict: true");
    expect(scan).toContain('reasoning: { effort: "low"');
    expect(scan).toContain("MINDPRINT_TEXT_AI_MODEL");
  });

  it("uses Luna in Lovable Edge Function text calls without replacing image generation", () => {
    const router = here("../../../supabase/functions/_shared/ai-router.ts");
    expect(router).toContain('lovable: "openai/gpt-6-luna"');
    expect(router).toContain('reasoning_effort: "none"');
    for (const path of [
      "../../../supabase/functions/generate-friction-audit/index.ts",
      "../../../supabase/functions/generate-brand-contradictions/index.ts",
    ]) {
      expect(here(path)).toContain('model: "openai/gpt-6-luna"');
    }
    const website = here("../../../supabase/functions/scan-website/index.ts");
    expect(website).toContain('id: "openai/gpt-6-luna"');
    expect(website).toContain("buildDeterministicAnalysis");
    expect(here("../../../supabase/functions/forensic-scan-all/index.ts"))
      .toContain('model: "google/gemini-2.5-flash-image"');
  });
});
