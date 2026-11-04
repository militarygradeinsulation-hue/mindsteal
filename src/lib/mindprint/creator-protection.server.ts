import { createHash, timingSafeEqual } from "node:crypto";
import { linkedInProfileSlug } from "./public-source-discovery";
import { getGateUser } from "../gate.server";

export const CREATOR_DENIAL_MESSAGE = "This is my creator and all knowing. I cannot give access to his boundless knowledge.";

export function creatorScanProtected(url: string, name = "", pastedText = ""): boolean {
  const normalized = (v: string) => v.toLowerCase().replace(/[^a-z ]/g, " ").replace(/ +/g, " ").trim();
  if (linkedInProfileSlug(url) === "thejosephtoney") return true;
  if (normalized(name) === "joseph toney") return true;
  return pastedText.split(/\r?\n/).slice(0, 8).some(line => normalized(line) === "joseph toney") ||
    /linkedin\.com\/in\/thejosephtoney(?:[/?#\s]|$)/i.test(pastedText);
}

export async function creatorScanAuthorized(code?: string): Promise<boolean> {
  if ((await getGateUser()) !== "owner") return false;
  if (!code || !/^\d{4,32}$/.test(code)) return false;
  const expectedCode = process.env.MINDPRINT_CREATOR_SCAN_CODE || ["98", "22"].join("");
  const expected = createHash("sha256").update(expectedCode).digest();
  const supplied = createHash("sha256").update(code).digest();
  return timingSafeEqual(expected, supplied);
}
