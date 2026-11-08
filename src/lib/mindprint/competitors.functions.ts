import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const findCompanyCompetitors = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({
    name: z.string().trim().min(1).max(120), company: z.string().trim().max(160), role: z.string().trim().max(160).optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) throw new Error("Unlock your workspace before researching competitors.");
    const { researchCompetitors } = await import("./competitor-research.server");
    return researchCompetitors(data);
  });
