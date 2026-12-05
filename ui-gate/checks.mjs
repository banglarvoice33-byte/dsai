/** Pure helpers for the UI gate. */
export const LEAK_RE = /ai_provider|fallback_failed|rate_limited|TRPCClientError|\[object Object\]|\bundefined\b|\bNaN\b|\b[a-z]+(?:_[a-z0-9]+){2,}\b/;

/** Horizontal overflow in px (more than 1 means the page scrolls sideways). */
export const overflowPx = page =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Visible Bengali text rendered below `minPx`. Unrendered nodes are skipped. */
export const smallBengaliText = (page, minPx) =>
  page.evaluate(min => {
    const bn = /[\u0980-\u09FF]/;
    const out = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const text = (n.textContent ?? "").trim();
      if (!el || !text || !bn.test(text) || el.getClientRects().length === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || parseFloat(cs.fontSize) >= min) continue;
      out.add(text.slice(0, 40));
    }
    return [...out].slice(0, 20);
  }, minPx);

/** Screenshot file slug: "/" becomes "home", "/plans" becomes "plans". */
export const slug = route => (route === "/" ? "home" : route.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "page");
