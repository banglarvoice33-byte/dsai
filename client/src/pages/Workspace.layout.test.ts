import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const workspace = readFileSync(new URL("./Workspace.tsx", import.meta.url), "utf8");
const topBar = readFileSync(new URL("../components/WorkDeskTopBar.tsx", import.meta.url), "utf8");

describe("Authenticated Work Desk dashboard shell", () => {
  it("provides responsive desktop navigation with real product routes", () => {
    expect(workspace).toContain("<WorkDeskTopBar");
    expect(workspace).toContain('label="Work Desk navigation"');
    expect(workspace).toContain('href: "/documents"');
    expect(workspace).toContain('href: "/ai-hub"');
    expect(workspace).toContain('href: "/creative-studio"');
    expect(workspace).toContain('href: "/plans"');
    expect(workspace).toContain('href: "/learn"');
  });

  it("avoids duplicate navigation by using the existing mobile Work Desk header", () => {
    expect(topBar).toContain('hidden h-14 items-center justify-between border-b border-[#e2e8e2] bg-white/95 px-3 backdrop-blur md:flex');
    expect(workspace).not.toContain("<aside");
  });

  it("links the workspace to real composer, task-history and tools anchors", () => {
    expect(workspace).toContain('href: "#workdesk-title"');
    expect(workspace).toContain('href: "#workdesk-history"');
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
