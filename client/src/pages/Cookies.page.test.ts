import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");
const page = () => read("client/src/pages/Cookies.tsx");
const constant = (file: string, name: string) => {
  const m = read(file).match(new RegExp(name + '\\s*=\\s*"([^"]+)"'));
  if (!m) throw new Error("missing constant " + name);
  return m[1];
};

describe("Cookies page", () => {
  it("is routed and uses the shared policy layout", () => {
    expect(read("client/src/App.tsx")).toContain('path="/cookies"');
    expect(page()).toContain("PolicyPage");
  });
  it("lists the cookie names actually defined in code", () => {
    const names = [
      constant("shared/const.ts", "COOKIE_NAME"),
      constant("shared/const.ts", "OAUTH_STATE_COOKIE"),
      constant("client/src/components/ui/sidebar.tsx", "SIDEBAR_COOKIE_NAME"),
    ];
    for (const n of names) expect(page()).toContain(n);
    expect(page()).toContain("theme");
  });
  it("mentions the captcha provider and avoids absolute claims", () => {
    expect(page()).toContain("Turnstile");
    for (const bad of ["100%", "unhackable", "zero risk"]) expect(page().toLowerCase()).not.toContain(bad);
  });
});
