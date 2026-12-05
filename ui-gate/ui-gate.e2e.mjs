import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { LEAK_RE, overflowPx, slug, smallBengaliText } from "./checks.mjs";

const ROUTES = (process.env.UI_GATE_ROUTES || "/,/plans").split(",").map(r => r.trim()).filter(Boolean);
const VIEWPORTS = [
  { name: "mobile", width: 360, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];
const MIN_FONT_PX = Number(process.env.UI_GATE_MIN_FONT_PX || 12);
const STRICT_FONT = process.env.UI_GATE_STRICT_FONT === "1"; // ratchet: advisory first
const VISUAL = process.env.UI_GATE_VISUAL === "1";
const IGNORED = new RegExp(["ResizeObserver loop", process.env.UI_GATE_IGNORE_CONSOLE].filter(Boolean).join("|"), "i");
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    test(`${route} @ ${vp.name}`, async ({ page }) => {
      const pageErrors = [];
      const consoleErrors = [];
      page.on("pageerror", e => pageErrors.push(e.message));
      page.on("console", m => { if (m.type() === "error" && !IGNORED.test(m.text())) consoleErrors.push(m.text()); });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      const res = await page.goto(route, { waitUntil: "load" });
      expect(res?.ok(), `HTTP status for ${route}`).toBeTruthy();
      await page.waitForTimeout(500); // settle hydration; networkidle never fires with polling/SSE

      expect.soft(await overflowPx(page), "horizontal overflow (px)").toBeLessThanOrEqual(1);

      const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      const blocking = axe.violations.filter(v => v.impact === "serious" || v.impact === "critical");
      expect.soft(blocking.map(v => `${v.id} x${v.nodes.length}`), "axe serious/critical").toEqual([]);

      const text = await page.locator("body").innerText();
      expect.soft(text.match(LEAK_RE)?.[0] ?? null, "raw code or placeholder in visible text").toBeNull();

      const small = await smallBengaliText(page, MIN_FONT_PX);
      if (STRICT_FONT) expect.soft(small, `Bengali text under ${MIN_FONT_PX}px`).toEqual([]);
      else test.info().annotations.push({ type: "small-bengali-text", description: `${small.length} under ${MIN_FONT_PX}px: ${small.slice(0, 5).join(" | ")}` });

      expect.soft(pageErrors, "uncaught page errors").toEqual([]);
      expect.soft(consoleErrors, "console.error output").toEqual([]);

      if (VISUAL) await expect(page).toHaveScreenshot(`${slug(route)}-${vp.name}.png`, { fullPage: true, animations: "disabled" });
    });
  }
}
