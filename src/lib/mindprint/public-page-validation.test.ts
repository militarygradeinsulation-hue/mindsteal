import { describe, expect, it } from "vitest";
import { publicPageEligible, validPublicPageText } from "./public-page-validation";

describe("pure public-page validation", () => {
  it("permits public profile/article targets and rejects private, credentialled and login targets", () => {
    expect(publicPageEligible("https://example.org/team/jane-example")).toBe(true);
    expect(publicPageEligible("https://www.linkedin.com/in/jane-example/")).toBe(true);
    for (const url of [
      "http://example.org/about", "https://127.0.0.1/private", "https://localhost/private",
      "https://www.linkedin.com/login", "https://www.linkedin.com/search/results/people",
      "https://facebook.com/person", "https://example.org/?access_token=private", "https://user:pass@example.org/",
    ]) expect(publicPageEligible(url)).toBe(false);
  });
  it("rejects blocked/thin content and preserves the explicit minimum-length option", () => {
    expect(validPublicPageText("403 Forbidden " + "cannot access page ".repeat(30))).toBe(false);
    expect(validPublicPageText("Very short preview.")).toBe(false);
    expect(validPublicPageText("A professional biography with career and education information. ".repeat(8))).toBe(true);
    expect(validPublicPageText("A public professional biography. ".repeat(4), 120)).toBe(true);
  });
  it("rejects HTTP200 login/authwall bodies", () => {
    const login = "Title: LinkedIn Login, Sign in | LinkedIn\nURL Source: https://www.linkedin.com/authwall\n" +
      "Sign in with your email or phone. Enter your password. Join LinkedIn to see this person's profile. ".repeat(5);
    expect(validPublicPageText(login)).toBe(false);
    expect(validPublicPageText("# Sign in\n" + login)).toBe(false);
  });
  it("does not let neutral metadata hide the actual login-page heading", () => {
    const fields = "Email or phone. Password. Forgot password? New to LinkedIn? Join now. ".repeat(5);
    const metadata = "Title: LinkedIn\nURL Source: https://www.linkedin.com/in/jane-example\nMarkdown Content:\n";
    expect(validPublicPageText(metadata + "# Sign in\n" + fields)).toBe(false);
    expect(validPublicPageText(metadata + "Sign in\n=======\n" + fields)).toBe(false);
    expect(validPublicPageText("Sign in\n=======\n" + fields)).toBe(false);
  });
  it("rejects error titles and provider error status text", () => {
    const explanation = "This request cannot be completed right now. Please retry later. ".repeat(6);
    for (const title of ["Access Denied", "Just a moment", "Too Many Requests", "Service Unavailable", "Page Not Found", "Internal Server Error"]) {
      expect(validPublicPageText("Title: " + title + "\n" + explanation, 120)).toBe(false);
    }
    expect(validPublicPageText("Title: LinkedIn\nWarning: Target URL returned error 999: Unknown Status Code\n" + explanation)).toBe(false);
  });
  it("retains genuine profile content with incidental join/sign-in navigation", () => {
    const profile = "Title: Jane Example - Operations Director | LinkedIn\nURL Source: https://www.linkedin.com/in/jane-example\n" +
      "Markdown Content:\nJoin now · Sign in\n# Jane Example\n" +
      "Jane Example leads operations and studied at Example University. ".repeat(6);
    expect(validPublicPageText(profile)).toBe(true);
  });
});
