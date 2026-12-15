import { describe, expect, it, vi } from "vitest";
import { fetchDataFuelPage } from "./datafuel-reader.server";
const sample = "Public company evidence and operating information. ".repeat(8);
describe("DataFuel public page fallback", () => {
  it("uses Basic markdown and sends the secret only in the provider header", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({status:"completed",result:{status_code:200,blocked:false,data:sample}})));
    const result = await fetchDataFuelPage("https://example.com/about", "dummy-test-key", fetcher as unknown as typeof fetch);
    expect(result.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://scraping-api.datafuel.ai/api/v1/task", expect.objectContaining({headers:expect.objectContaining({"X-API-Key":"dummy-test-key"}),body:expect.stringContaining('"proxy_type":"Basic"')}));
  });
  it("rejects blocked content and does not retry throttling", async () => {
    const fetcher = vi.fn(async () => new Response("{}",{status:429}));
    expect(await fetchDataFuelPage("https://example.com", "test", fetcher as unknown as typeof fetch)).toMatchObject({ok:false,reason:"rate_limited"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await fetchDataFuelPage("https://linkedin.com/in/example","test",fetcher as unknown as typeof fetch)).toMatchObject({ok:false,reason:"blocked"});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects a successful HTTP envelope with a failed target", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({status:"completed",result:{status_code:404,data:sample}})));
    expect(await fetchDataFuelPage("https://example.com","test",fetcher as unknown as typeof fetch)).toMatchObject({ok:false});
  });
});
