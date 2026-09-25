import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const startInput = z.object({
  url: z.string().min(3),
  company: z.string().optional(),
  contact_name: z.string().optional(),
  contact_email: z.string().optional(),
});

async function call(path: string, init: RequestInit) {
  const base = process.env["PARTNER_API_URL"]!;
  const key = process.env["PARTNER_API_KEY"]!;
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { error: text };
  }
  if (!res.ok) {
    const message =
      (body as { error?: string })?.error ?? `Scan service returned ${res.status}`;
    throw new Error(message);
  }
  return body as Record<string, unknown>;
}

export const startScan = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => startInput.parse(data))
  .handler(async ({ data }) => {
    const result = await call("/scan", { method: "POST", body: JSON.stringify(data) });
    return {
      scan_id: String(result["scan_id"] ?? ""),
      report_url: (result["report_url"] as string | undefined) ?? null,
      embed_url: (result["embed_url"] as string | undefined) ?? null,
    };
  });

export const getScan = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ id: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const result = await call(`/scan?id=${encodeURIComponent(data.id)}`, { method: "GET" });
    return {
      status: (result["status"] as string | undefined) ?? "unknown",
      progress:
        typeof result["progress"] === "number" ? (result["progress"] as number) : null,
      report_url: (result["report_url"] as string | undefined) ?? null,
      embed_url: (result["embed_url"] as string | undefined) ?? null,
    };
  });
