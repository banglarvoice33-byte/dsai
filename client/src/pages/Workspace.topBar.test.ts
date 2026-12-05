import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const page = readFileSync(fileURLToPath(new URL("./Workspace.tsx", import.meta.url)), "utf8");
const bar = readFileSync(fileURLToPath(new URL("../components/WorkDeskTopBar.tsx", import.meta.url)), "utf8");

describe("Workspace shell", () => {
  it("uses one top bar and no side column", () => {
    expect(page).toContain("<WorkDeskTopBar");
    expect(page).not.toContain("<aside");
    expect(page).not.toContain("<header");
    expect(page).not.toContain("lg:grid-cols-[224px");
  });

  it("shows the bar from tablet width up, because phones already have the panel's own mobile header", () => {
    expect(bar).toContain("hidden h-14");
    expect(bar).toContain("md:flex");
  });

  it("keeps every destination of the old sidebar reachable from the menu", () => {
    for (const href of ["/documents", "/ai-hub", "/creative-studio", "/plans", "/learn", "/lead-composer", "#workdesk-history"]) {
      expect(page).toContain('href: "' + href + '"');
    }
    expect(bar).toContain('startsWith("#")');
    expect(bar).toContain('item.id === "history" ? onOpenHistory : undefined');
    expect(bar).toContain("onClick={onNewTask}");
  });

  it("opens the tools from the composer menu and starts a clean task from the top bar", () => {
    expect(page).toContain("onOpenTools={");
    expect(page).toContain("onNewTask={startNewTask}");
    expect(page).toContain("newChatRequestId={newChatRequestId}");
    expect(page).toContain("onNewChatRequestHandled={setNewChatRequestId}");
    expect(page).not.toContain("key={panelKey}");
  });
});
