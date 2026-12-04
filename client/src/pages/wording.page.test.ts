import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(process.cwd(), "client/src/pages");
const skip = /^(Admin|ReadOnlyPilot|PilotOAuthTests|AgentOperations)|\.test\./;
const banned = [
  "\u09ae\u09be\u09a8\u099a\u09bf\u09a4\u09cd\u09b0\u09c7 \u09a8\u09c7\u0987",
  "\u098f\u0996\u09a8\u09cb \u09aa\u09cd\u09b0\u0995\u09be\u09b6\u09bf\u09a4 \u09b9\u09af\u09bc\u09a8\u09bf",
  "\u09aa\u09cd\u09b0\u0995\u09be\u09b6\u09bf\u09a4 \u09b9\u09b2\u09c7 \u098f\u0987 \u09aa\u09c3\u09b7\u09cd\u09a0\u09be\u09af\u09bc",
  "\u099d\u09c1\u0981\u0995\u09bf\u09ae\u09c1\u0995\u09cd\u09a4 \u09a8\u09af\u09bc",
];

describe("public page wording", () => {
  it("avoids phrases that signal unfinished or unpublished service", () => {
    const hits: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".tsx") || skip.test(f)) continue;
      const text = readFileSync(resolve(dir, f), "utf-8").normalize("NFD");
      for (const b of banned) if (text.includes(b.normalize("NFD"))) hits.push(f + ": " + b);
    }
    expect(hits).toEqual([]);
  });
});
