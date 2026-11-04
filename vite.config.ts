// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import type { Plugin } from "vite";

/**
 * Dev-only: Vite serves client defines (e.g. process.env.TSS_SERVER_FN_BASE) as globals set by
 * /@vite/env, which TanStack's dev entry never imports up front. Safari can evaluate a server-fn
 * module first and crash with "Can't find variable: process". Inline the TSS_* values instead.
 */
function inlineTanstackClientDefines(): Plugin {
  const defines: Record<string, string> = {};
  return {
    name: "mindprint:inline-tanstack-client-defines",
    apply: "serve",
    configResolved(config) {
      for (const [key, value] of Object.entries(config.define ?? {})) {
        if (key.startsWith("process.env.TSS_")) defines[key] = typeof value === "string" ? value : JSON.stringify(value);
      }
    },
    transform(code, _id, options) {
      if (options?.ssr || !code.includes("process.env.TSS_")) return;
      const next = code.replace(/process\.env\.TSS_[A-Z0-9_]+/g, (match) => defines[match] ?? match);
      return next === code ? undefined : { code: next, map: null };
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  plugins: [mcpPlugin(), inlineTanstackClientDefines()],
});
