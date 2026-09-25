import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const RequestSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  company: z.string().max(160).optional().or(z.literal("")),
  role: z.string().max(160).optional().or(z.literal("")),
  message: z.string().max(4000).optional().or(z.literal("")),
  // Honeypot — real users never fill this in.
  website: z.string().max(0).optional().or(z.literal("")),
});

const DESTINATION = "Aetheris.technology@outlook.com";

export const submitAccessRequest = createServerFn({ method: "POST" })
  .inputValidator((data) => RequestSchema.parse(data))
  .handler(async ({ data }) => {
    if (data.website) {
      // Bot caught by honeypot — pretend success.
      return { ok: true as const };
    }

    const res = await fetch(`https://formsubmit.co/ajax/${DESTINATION}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        _subject: `Digital You — Access Request from ${data.name}`,
        _template: "table",
        _replyto: data.email,
        _captcha: "false",
        name: data.name,
        email: data.email,
        company: data.company || "—",
        role: data.role || "—",
        message: data.message || "—",
      }),
    });

    if (!res.ok) {
      return { ok: false as const, error: "Could not send your request right now. Please try again." };
    }
    return { ok: true as const };
  });
