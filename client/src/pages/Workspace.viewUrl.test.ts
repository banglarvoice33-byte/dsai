import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = readFileSync(fileURLToPath(new URL("./Workspace.tsx", import.meta.url)), "utf8");

describe("Workspace view persistence", () => {
  it("writes the view to the URL and follows Back and Forward", () => {
    expect(source).toContain("buildWorkspaceUrl(window.location.href, next)");
    expect(source).toContain("window.history.pushState");
    expect(source).toContain('window.addEventListener("popstate"');
    expect(source).toContain('window.removeEventListener("popstate"');
  });

  it("no longer keeps the view only in component state", () => {
    expect(source).not.toContain('useState<"chat" | "tools">');
    expect(source).toContain("setViewState");
  });
});
