import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const home = readFileSync(resolve(process.cwd(), "client/src/pages/Home.tsx"), "utf-8");

describe("Home lead link", () => {
  it("links Lead Composer in both language menus", () => {
    expect(home).toContain('["গ্রাহক খুঁজুন", "/lead-composer"]');
    expect(home).toContain('["Find customers", "/lead-composer"]');
  });
});
