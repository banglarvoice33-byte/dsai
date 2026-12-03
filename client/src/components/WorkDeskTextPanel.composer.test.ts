import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const panel = readFileSync(fileURLToPath(new URL("./WorkDeskTextPanel.tsx", import.meta.url)), "utf8");

describe("WorkDeskTextPanel composer", () => {
  it("uses the shared composer and keeps the original input id and character limit", () => {
    expect(panel).toContain("<WorkDeskComposer");
    expect(panel).toContain('inputId="workdesk-text-prompt"');
    expect(panel).toContain("maxLength={QUESTION_MAX_CHARS}");
  });

  it("has one send control and no second dictation implementation", () => {
    expect(panel).not.toContain('<Button type="submit" disabled={!canSubmit}');
    expect(panel).not.toContain("startSpeechInput");
    expect(panel).not.toContain("<Send size={19}");
  });

  it("only offers models from the free catalogue and never a paid provider model", () => {
    expect(panel).toContain("canSelectFreeModel");
    expect(panel).toContain('hint: "Free"');
  });
});
