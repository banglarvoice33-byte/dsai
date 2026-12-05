import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(fileURLToPath(new URL("./" + name, import.meta.url)), "utf8");
const composer = read("WorkDeskComposer.tsx");
const topBar = read("WorkDeskTopBar.tsx");
const workspace = read("../pages/Workspace.tsx");

describe("WorkDeskComposer", () => {
  it("sends on Enter but never while an input method is composing, and keeps Shift+Enter for a new line", () => {
    expect(composer).toContain("isImeComposing(event)");
    expect(composer).toContain("event.shiftKey");
    expect(composer).toContain('(pointer: coarse)');
  });

  it("offers the plus menu, the model picker, the microphone and send/stop with accessible names", () => {
    for (const label of ["কাজের অপশন যুক্ত করুন", "ভয়েসে লিখুন", "পাঠান", "থামান"]) expect(composer).toContain(label);
    expect(composer).toContain("DropdownMenuRadioGroup");
    expect(composer).toContain("onClick={triggerSubmit}");
    expect(composer).not.toContain("<form");
  });

  it("hides the microphone where the browser has no recognizer and appends dictation to the draft", () => {
    expect(composer).toContain("speech.supported &&");
    expect(composer).toContain("appendDictation(valueRef.current, text)");
  });

  it("keeps touch targets at least 44px", () => {
    expect(composer).not.toMatch(/h-(8|9|10) w-(8|9|10)/);
    expect(topBar).not.toMatch(/h-(8|9|10) w-(8|9|10)/);
  });
});

describe("WorkDeskTopBar", () => {
  it("has only a menu, the brand and a new-task button", () => {
    expect(topBar).toContain("মেনু খুলুন");
    expect(topBar).toContain("নতুন কাজ শুরু করুন");
    expect(topBar).toContain("onClick={onNewTask}");
    expect(topBar).toContain('item.id === "history" ? onOpenHistory');
    expect(topBar).not.toContain('item.id === "new-task"');
    expect((topBar.match(/<button/g) ?? []).length).toBe(2);
    expect(workspace).toContain("newChatRequestId={newChatRequestId}");
    expect(workspace).toContain("onNewChatRequestHandled={setNewChatRequestId}");
    expect(workspace).toContain("setNewChatRequestId(id => id + 1)");
    expect(workspace).not.toContain("key={panelKey}");
  });
});
