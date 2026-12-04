import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

describe("Security page", () => {
  it("is routed and uses the shared policy layout", () => {
    expect(read("client/src/App.tsx")).toContain('path="/security"');
    expect(read("client/src/pages/Security.tsx")).toContain("PolicyPage");
  });
  it("does not make absolute or unverifiable claims", () => {
    const page = read("client/src/pages/Security.tsx");
    for (const bad of ["100%", "military", "unhackable", "zero risk"]) {
      expect(page.toLowerCase()).not.toContain(bad);
    }
  });
  it("links the legal pages", () => {
    const page = read("client/src/pages/Security.tsx");
    for (const href of ["/terms", "/privacy", "/contact"]) expect(page).toContain(href);
  });
});
