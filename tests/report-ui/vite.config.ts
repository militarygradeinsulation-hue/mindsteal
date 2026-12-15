import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const src = fileURLToPath(new URL("../../src", import.meta.url));
export default defineConfig({
  root: here, plugins: [react(), tailwindcss()],
  resolve: { alias: [
    { find: "@/lib/mindprint/qualification.functions", replacement: here + "server-stub.ts" },
    { find: "@/lib/mindprint/store", replacement: here + "store-stub.ts" },
    { find: "@tanstack/react-start", replacement: here + "server-stub.ts" },
    { find: "@", replacement: src },
  ] },
  server: { host: "127.0.0.1", port: 4174, strictPort: true, fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] } },
});