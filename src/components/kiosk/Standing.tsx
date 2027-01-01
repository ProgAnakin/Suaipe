import "./standing.css";
import { useEffect, useRef } from "react";

/* The topics as things in the building (docs/design/vitrine): small, clear pieces that always STAND on something: the floor, the podium,
   a ledge, the edge of a card. A tag a manager invented has the shopping bag. */
const files = import.meta.glob<string>("@/assets/kiosk/r-*.webp", { eager: true, import: "default" });
const pictures = new Map(Object.entries(files).map(([path, src]) => [/r-(\w+)\.webp$/.exec(path)?.[1] ?? "", src]));

/** `place` counts the pieces of a screen: it says where one stands and when it is put there. */
export const Standing = ({ tag, place = 0, delay = 0 }: { tag: string; place?: number; /** ms before the first one is put down */ delay?: number }) => {
  const ref = useRef<HTMLImageElement>(null);
  const src = pictures.get(tag) ?? pictures.get("plain");
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    // it is set down, gives a little, and stays: nothing that stands on the ground floats afterwards
    const put = ref.current?.animate?.([
      { transformOrigin: "50% 82%", opacity: 0, transform: "translateY(-26%)", easing: "cubic-bezier(.5,0,.8,.5)" },
      { transformOrigin: "50% 82%", opacity: 1, transform: "none", offset: 0.5, easing: "ease-out" },
      { transformOrigin: "50% 82%", transform: "scale(1.04,.94)", offset: 0.66, easing: "ease-in-out" },
      { transformOrigin: "50% 82%", transform: "none" },
    ], { duration: 520, delay: delay + place * 90, fill: "backwards" });
    return () => put?.cancel();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it comes in
  }, []);
  return src ? <span className={`k-standing at-${place} is-${tag}`} aria-hidden><img ref={ref} src={src} alt="" draggable={false} /></span> : null;
};
