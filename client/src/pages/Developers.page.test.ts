import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

describe("Developers page", () => {
  it("is routed with the shared policy layout", () => {
    expect(read("client/src/App.tsx")).toContain('path="/developers"');
    expect(read("client/src/pages/Developers.tsx")).toContain("PolicyPage");
  });
  it("announces API access as coming soon", () => {
    expect(read("client/src/pages/Developers.tsx")).toContain("শীঘ্রই আসছে");
  });
  it("shows no endpoint, key or code samples until the API is live", () => {
    const text = read("client/src/pages/Developers.tsx");
    for (const bad of ["curl ", "Bearer", "Authorization", "https://api", "sk-"]) expect(text).not.toContain(bad);
  });
});
