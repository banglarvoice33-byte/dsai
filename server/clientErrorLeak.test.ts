import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CLIENT_SRC = fileURLToPath(new URL("../client/src", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("client never surfaces raw server errors", () => {
  const files = walk(CLIENT_SRC);
  it("has no provider failure codes in client sources", () => {
    const offenders = files.filter(f => /ai_provider_fallback_failed/i.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
  it("has no toast.error(error.message ...) calls", () => {
    const offenders = files.filter(f => /toast\.error\(\s*error\.message/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
