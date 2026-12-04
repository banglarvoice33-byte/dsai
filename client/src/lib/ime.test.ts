import { describe, expect, it } from "vitest";
import { isImeComposing } from "./ime";

describe("isImeComposing", () => {
  it("returns true when nativeEvent.isComposing is true", () => {
    expect(
      isImeComposing({
        key: "Enter",
        nativeEvent: { isComposing: true },
      })
    ).toBe(true);
  });

  it("returns true when synthetic event.isComposing is true", () => {
    expect(
      isImeComposing({
        key: "Enter",
        isComposing: true,
        nativeEvent: { isComposing: false },
      })
    ).toBe(true);
  });

  it("returns true when legacy keyCode 229 is present", () => {
    expect(
      isImeComposing({
        key: "Enter",
        nativeEvent: { isComposing: false, keyCode: 229 },
      })
    ).toBe(true);
  });

  it("returns false for null, undefined, or a standard Enter press", () => {
    expect(isImeComposing(null)).toBe(false);
    expect(isImeComposing(undefined)).toBe(false);
    expect(
      isImeComposing({
        key: "Enter",
        nativeEvent: { isComposing: false, keyCode: 13 },
      })
    ).toBe(false);
  });
});
