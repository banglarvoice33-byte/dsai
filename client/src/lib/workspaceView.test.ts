import { describe, expect, it } from "vitest";
import { buildWorkspaceUrl, parseWorkspaceView } from "./workspaceView";

describe("workspace view URL helpers", () => {
  it("defaults to the chat and recognises both tools entry links", () => {
    expect(parseWorkspaceView("")).toBe("chat");
    expect(parseWorkspaceView("?view=tools")).toBe("tools");
    expect(parseWorkspaceView("?panel=marketplace&tab=connectors")).toBe("tools");
    expect(parseWorkspaceView("?view=other")).toBe("chat");
  });

  it("drops every tools parameter when returning to the chat, so a refresh stays on the chat", () => {
    expect(buildWorkspaceUrl("https://dsai-hub.vercel.app/workspace?view=tools", "chat")).toBe("/workspace");
    expect(buildWorkspaceUrl("https://dsai-hub.vercel.app/workspace?panel=marketplace&tab=connectors", "chat")).toBe("/workspace");
    expect(parseWorkspaceView(new URL(buildWorkspaceUrl("https://x.test/workspace?view=tools&panel=marketplace", "chat"), "https://x.test").search)).toBe("chat");
  });

  it("sets view=tools while keeping unrelated parameters and the hash", () => {
    expect(buildWorkspaceUrl("https://x.test/workspace?c=abc#top", "tools")).toBe("/workspace?c=abc&view=tools#top");
    expect(buildWorkspaceUrl("https://x.test/workspace?view=tools", "tools")).toBe("/workspace?view=tools");
    expect(buildWorkspaceUrl("https://x.test/workspace?c=abc&view=tools", "chat")).toBe("/workspace?c=abc");
  });
});
