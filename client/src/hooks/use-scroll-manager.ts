import { useCallback, useEffect, useRef, useState } from "react";

const NEAR_BOTTOM_PX = 120;

/**
 * Only auto-scroll when the user is already near the bottom. Prevents the
 * classic "chat scrolls away while I'm reading history" bug.
 */
export function useScrollManager(dependency: unknown) {
  const containerRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      anchorRef.current?.scrollIntoView({ behavior, block: "end" });
    },
    [],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      setIsNearBottom(distance < NEAR_BOTTOM_PX);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (isNearBottom) scrollToBottom("smooth");
  }, [dependency, isNearBottom, scrollToBottom]);

  return { containerRef, anchorRef, isNearBottom, scrollToBottom };
}
