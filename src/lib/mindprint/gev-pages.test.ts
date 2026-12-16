import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

// Every Omni View screen must parse. A single bracket error leaves the screen blank in the app.
describe("Omni View screen scripts", () => {
  const dir = "public/gev/";
  for (const f of readdirSync(dir).filter(n => n.endsWith(".html"))) {
    it(f + " parses", () => {
      const s = readFileSync(dir + f, "utf8");
      const i = s.indexOf("data-dc-script");
      expect(i).toBeGreaterThan(-1);
      const code = s.slice(s.indexOf(">", i) + 1, s.indexOf("</script>", i));
      expect(() => new Function("DCLogic", code)).not.toThrow();
    });
  }
});
