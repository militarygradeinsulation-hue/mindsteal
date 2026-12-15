import { z } from "zod";

export const requestedResearchInput = z.object({
  company: z.string().trim().min(2).max(120),
  request: z.string().trim().min(1).max(500),
});
export type RequestedResearchResult = {
  ok: boolean;
  findings: { title: string; url: string; excerpt: string }[];
  error?: string;
};

/** Optional appendix failures must not abort the completed profile research. */
export async function optionalRequestedResearch(
  input: { company: string; request: string },
  research: (args: { data: { company: string; request: string } }) => Promise<RequestedResearchResult>,
): Promise<RequestedResearchResult | null> {
  if (!input.request.trim()) return null;
  try {
    const data = requestedResearchInput.parse(input);
    return await research({ data });
  } catch {
    return { ok: false, findings: [], error: "The additional topic could not be researched. Other completed public research is retained." };
  }
}