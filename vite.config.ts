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
 * Dev-only: TanStack's browser modules read process.env.TSS_* at runtime. Production builds
 * inline these, but in dev the browser can evaluate them before Vite's `process` shim exists,
 * crashing the preview with "process is not defined". Inline the known values here.
 */
function inlineTanstackClientDefines(): Plugin {
  const values: Record<string, string> = {
    "process.env.TSS_SERVER_FN_BASE": JSON.stringify("/_serverFn/"),
    "process.env.TSS_ROUTER_BASEPATH": JSON.stringify(""),
    "process.env.NODE_ENV": JSON.stringify("development"),
  };
  return {
    name: "mindprint:inline-tanstack-client-defines",
    apply: "serve",
    enforce: "post",
    transform(code, id, options) {
      if (options?.ssr) return null;
      if (!id.includes("@tanstack/")) return null;
      if (!code.includes("process.env.")) return null;
      let out = code;
      for (const [key, value] of Object.entries(values)) {
        out = out.split(key).join(value);
      }
      return out === code ? null : { code: out, map: null };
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
