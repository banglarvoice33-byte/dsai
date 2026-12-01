import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tokens = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

describe("DSAI design tokens", () => {
  it("defines the semantic surface, text, border and status colors", () => {
    for (const token of [
      "--dsai-color-surface",
      "--dsai-color-surface-raised",
      "--dsai-color-text-primary",
      "--dsai-color-text-secondary",
      "--dsai-color-border",
      "--dsai-color-success",
      "--dsai-color-warning",
      "--dsai-color-danger",
    ]) expect(tokens).toContain(token);
  });

  it("defines the complete 1–24 spacing scale", () => {
    for (let step = 1; step <= 24; step += 1) {
      expect(tokens).toMatch(new RegExp(`--dsai-space-${step}:\\s*\\d+(?:\\.\\d+)?rem`));
    }
  });

  it("provides light and dark semantic themes", () => {
    expect(tokens).toContain(":root {");
    expect(tokens).toContain(".dark {");
    expect(tokens).toContain("--background:");
    expect(tokens).toContain("--foreground:");
  });

  it("defines radius, typography, elevation, motion and responsive tokens", () => {
    for (const token of [
      "--dsai-radius-sm", "--dsai-radius-md", "--dsai-radius-lg", "--dsai-radius-full",
      "--dsai-font-size-md", "--dsai-font-weight-semibold", "--dsai-line-height-normal",
      "--dsai-shadow-level1", "--dsai-shadow-level2", "--dsai-shadow-level3",
      "--dsai-motion-duration-fast", "--dsai-motion-duration-normal", "--dsai-motion-duration-slow",
      "--dsai-breakpoint-mobile", "--dsai-breakpoint-tablet", "--dsai-breakpoint-desktop",
    ]) expect(tokens).toContain(token);
  });
});
