import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "../gate.server";

const GATEWAY = "https://connector-gateway.lovable.dev/linkedin";

// The linked LinkedIn connection is Joseph's personal account, so only the
// owner vault session may read from or post to it.
async function ownerHeaders() {
  if ((await getGateUser()) !== "owner") throw new Error("LinkedIn is available to the workspace owner only.");
  const lovable = process.env["LOVABLE_API_KEY"];
  const key = process.env["LINKEDIN_API_KEY"];
  if (!lovable || !key) throw new Error("LinkedIn is not connected.");
  return { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": key };
}

async function userinfo(headers: Record<string, string>) {
  const res = await fetch(`${GATEWAY}/v2/userinfo`, { headers });
  if (!res.ok) {
    const body = await res.text();
    console.error(`LinkedIn userinfo failed [${res.status}]: ${body}`);
    throw new Error(`LinkedIn profile request failed (${res.status}).`);
  }
  const u = (await res.json()) as { sub?: string; name?: string; email?: string; picture?: string };
  if (!u.sub) throw new Error("LinkedIn did not return a profile ID.");
  return { sub: u.sub, name: (u.name ?? "").replace(/\s+/g, " ").trim(), email: u.email ?? "", picture: u.picture ?? "" };
}

export const getLinkedInProfile = createServerFn({ method: "POST" }).handler(async () => {
  const p = await userinfo(await ownerHeaders());
  return { name: p.name, email: p.email, picture: p.picture };
});

export const postToLinkedIn = createServerFn({ method: "POST" })
  .inputValidator((d: { text: string }) => ({ text: z.string().trim().min(1).max(2900).parse(d.text) }))
  .handler(async ({ data }) => {
    const headers = await ownerHeaders();
    const { sub } = await userinfo(headers);
    const res = await fetch(`${GATEWAY}/v2/ugcPosts`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", "X-Restli-Protocol-Version": "2.0.0" },
      body: JSON.stringify({
        author: `urn:li:person:${sub}`,
        lifecycleState: "PUBLISHED",
        specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text: data.text }, shareMediaCategory: "NONE" } },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`LinkedIn post failed [${res.status}]: ${body}`);
      throw new Error(`LinkedIn post failed (${res.status}).`);
    }
    return { ok: true, id: res.headers.get("x-restli-id") ?? "" };
  });
