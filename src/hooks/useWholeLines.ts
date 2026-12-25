import { useLayoutEffect, useRef } from "react";

/** Clamps a text to the lines that fit whole in its container (`--lines`), at most `max`: never half a line, never under what follows. */
export function useWholeLines<T extends HTMLElement>(text: string, max: number) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const measure = () => {
      const room = box.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
      const lines = Math.min(max, Math.floor((room + 2) / parseFloat(getComputedStyle(el).lineHeight)));
      el.style.visibility = lines < 1 ? "hidden" : "";
      el.style.setProperty("--lines", String(Math.max(1, lines)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (box.firstElementChild && box.firstElementChild !== el) observer.observe(box.firstElementChild); // the line above may wrap when the font arrives
    return () => observer.disconnect();
  }, [text, max]);
  return ref;
}
