import { describe, expect, it } from "vitest";
import { getBuildCommit } from "./buildInfo";

describe("getBuildCommit", () => {
  it("returns a 12-char lowercase prefix for a valid SHA", () => {
    expect(getBuildCommit({ VERCEL_GIT_COMMIT_SHA: "FA1EADE47B73733D6312D5ABFAD33CE9E4068081" })).toBe("fa1eade47b73");
  });
  it.each([undefined, "", "not-a-sha", "<script>"])("returns null for %s", value => {
    expect(getBuildCommit({ VERCEL_GIT_COMMIT_SHA: value })).toBeNull();
  });
});
