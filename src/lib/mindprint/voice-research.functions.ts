import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// This endpoint never invokes the model gateway or a paid search provider.
// Only public professional identity fields leave the browser.
export const discoverVoice = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    name: z.string().trim().min(2).max(140),
    company: z.string().trim().max(120),
    linkedinUrl: z.string().trim().max(500),
  }).parse(value))
  .handler(async ({ data }) => {
    const { getGateUser } = await import("../gate.server");
    const owner = await getGateUser();
    if (!owner || process.env.MINDPRINT_FREE_LANES === "off") return null;
    const { researchVoice } = await import("./voice-research.server");
    return researchVoice(owner, data);
  });
