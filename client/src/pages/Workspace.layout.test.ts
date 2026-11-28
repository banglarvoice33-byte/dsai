import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const workspace = readFileSync(new URL("./Workspace.tsx", import.meta.url), "utf8");

describe("Authenticated Work Desk dashboard shell", () => {
  it("provides a responsive desktop workspace navigation with real routes", () => {
    expect(workspace).toContain('lg:grid-cols-[224px_minmax(0,1fr)]');
    expect(workspace).toContain('aria-label="Work Desk navigation"');
    expect(workspace).toContain('href="/documents"');
    expect(workspace).toContain('href="/ai-hub"');
    expect(workspace).toContain('href="/creative-studio"');
    expect(workspace).toContain('href="/plans"');
    expect(workspace).toContain('href="/learn"');
  });

  it("avoids duplicate navigation by using the existing mobile Work Desk header", () => {
    expect(workspace).toContain('hidden border-b border-[#e2e8e2] bg-white/95 backdrop-blur md:block');
    expect(workspace).toContain('hidden items-center gap-1 md:flex lg:hidden');
  });

  it("links the current workspace to its real composer and task-history anchors", () => {
    expect(workspace).toContain('href="#workdesk-title"');
    expect(workspace).toContain('href="#workdesk-history"');
    expect(workspace).toContain('id="workdesk-tools"');
    expect(workspace).toContain('initialShowFiles={window.location.pathname === "/documents"');
  });

  it("preserves authentication and real marketplace task actions", () => {
    expect(workspace).toContain('if (!user || user.loginMethod === "supabase-anonymous") return null;');
    expect(workspace).toContain("saveGovernmentService.mutate({");
    expect(workspace).toContain("onUseGovernmentService={useGovernmentService}");
    expect(workspace).toContain("onUseSkill={useSkill}");
  });
});
