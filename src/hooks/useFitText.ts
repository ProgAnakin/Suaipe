import { useLayoutEffect, useRef } from "react";

/**
 * Makes a text fit in `lines` lines (and, inside a [data-fit-box], in the height of that box). The kiosk speaks five
 * languages and names come in every length: the letters get smaller, down to 55 % (`--sz`, which the stylesheet multiplies
 * the font size by). Runs when the text, the space or the font changes — never while dragging.
 */
export function useFitText<T extends HTMLElement>(text: string, lines: number) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = el.closest<HTMLElement>("[data-fit-box]");
    const fit = () => {
      let size = 1;
      const apply = () => el.style.setProperty("--sz", size.toFixed(2));
      const fits = () => el.scrollWidth <= el.clientWidth + 1
        && el.offsetHeight <= lines * parseFloat(getComputedStyle(el).lineHeight) + 2
        && (!box || box.scrollHeight <= box.clientHeight + 1);
      apply();
      while (size > 0.55 && !fits()) { size -= 0.03; apply(); }
    };
    fit();
    let alive = true;
    const refit = () => { if (alive) fit(); };
    void document.fonts?.ready.then(refit);
    document.fonts?.addEventListener?.("loadingdone", refit);
    window.addEventListener("resize", refit);
    return () => {
      alive = false;
      document.fonts?.removeEventListener?.("loadingdone", refit);
      window.removeEventListener("resize", refit);
    };
  }, [text, lines]);
  return ref;
}
