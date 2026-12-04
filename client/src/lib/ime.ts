import type { KeyboardEvent as ReactKeyboardEvent } from "react";

/**
 * Structural keyboard event interface supporting React synthetic events,
 * native DOM KeyboardEvent instances, and lightweight unit-test objects.
 */
export interface CompositionAwareKeyboardEvent {
  key?: string;
  keyCode?: number;
  which?: number;
  isComposing?: boolean;
  nativeEvent?: {
    isComposing?: boolean;
    keyCode?: number;
    which?: number;
  };
}

/**
 * Returns true when a keyboard event occurs during an active Input Method Editor (IME)
 * composition session (e.g., Bangla/Avro/Gboard, CJK, or mobile keyboards).
 *
 * Checks `isComposing` on both the event and `nativeEvent`, and falls back to
 * `keyCode === 229` / `which === 229` (`VK_PROCESSKEY`) for legacy/mobile WebViews.
 */
export function isImeComposing(
  event:
    | ReactKeyboardEvent<Element>
    | CompositionAwareKeyboardEvent
    | null
    | undefined
): boolean {
  if (!event) {
    return false;
  }

  const candidate = event as CompositionAwareKeyboardEvent;
  const native = candidate.nativeEvent;

  if (candidate.isComposing === true || native?.isComposing === true) {
    return true;
  }

  const keyCode =
    candidate.keyCode ?? native?.keyCode ?? candidate.which ?? native?.which;

  return keyCode === 229;
}
