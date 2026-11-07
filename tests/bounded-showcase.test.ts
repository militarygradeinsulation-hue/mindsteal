import { expect, it, vi } from "vitest";
import { boundedShowcase } from "../src/lib/mindprint/bounded-showcase";
it("does not let optional example requests block the homepage",async()=>{
  vi.useFakeTimers();
  const result=boundedShowcase(new Promise<string[]>(()=>{}));
  await vi.advanceTimersByTimeAsync(6000);
  expect(await result).toEqual([]);vi.useRealTimers();
});
it("preserves approved examples when available",async()=>{
  expect(await boundedShowcase(Promise.resolve(["approved"]))).toEqual(["approved"]);
});