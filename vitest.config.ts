import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // These older suites use node:test. Keep them out of Vitest's collection;
    // the public scan, funnel and attribution Vitest suites must run in CI.
    exclude: [
      "tests/architecture.test.ts",
      "tests/assistant-resilience.test.ts",
      "tests/collaboration.test.ts",
      "tests/photo.test.ts",
      "tests/quick-report.test.ts",
      "tests/reports.test.ts",
    ],
    environment: "node",
  },
});
