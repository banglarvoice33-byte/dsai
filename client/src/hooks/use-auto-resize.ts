import { useCallback, type RefObject } from "react";

/**
 * Dynamically resizes a textarea up to `maxHeightPx` and enables internal
 * scrolling once the content exceeds that maximum height.
 */
export function useAutoResize(
  ref: RefObject<HTMLTextAreaElement | null>,
  maxHeightPx = 150
): () => void {
  return useCallback(() => {
    const el = ref.current;
    if (!el) return;

    el.style.height = "auto";
    const ceiling =
      Number.isFinite(maxHeightPx) && maxHeightPx > 0 ? maxHeightPx : 150;
    const targetHeight = Math.min(el.scrollHeight, ceiling);

    el.style.height = `${targetHeight}px`;
    el.style.overflowY = el.scrollHeight > ceiling ? "auto" : "hidden";
  }, [ref, maxHeightPx]);
}
