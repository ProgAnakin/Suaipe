import { useLayoutEffect, type RefObject } from "react";
import { useReducedMotion } from "framer-motion";

/** Where each thing stood when its screen left: the next screen's own copy starts from there. */
const left = new Map<string, { box: DOMRect; what: string; at: number }>();
const STILL_WARM_MS = 400;

/**
 * One and the same thing on two screens in a row (the S, the podium, the product) travels from its old place to the new one
 * instead of vanishing and coming back. `what` tells two things in the same role apart: another product does not travel, it arrives
 * (`onArrive`).
 */
export function useGlide(ref: RefObject<HTMLElement | null>, name: string, what = "", onArrive?: () => void, { delay = 0, duration = 850 } = {}) {
  const still = useReducedMotion();
  useLayoutEffect(() => {
    const el = ref.current;
    const from = left.get(name);
    left.delete(name);
    if (!still && typeof Element.prototype.animate === "function") {
      const to = el?.getBoundingClientRect();
      if (el && to && from && from.what === what && performance.now() - from.at < STILL_WARM_MS && from.box.width > 0 && to.width > 0) {
        const own = getComputedStyle(el).transform.replace("none", "");
        const origin = "0 0";
        el.animate(
          [{ transformOrigin: origin, transform: `translate(${from.box.x - to.x}px,${from.box.y - to.y}px) scale(${from.box.width / to.width}) ${own}` }, { transformOrigin: origin, transform: `translate(0,0) scale(1) ${own}` }],
          { delay, duration, easing: "cubic-bezier(.6,0,.12,1)", fill: "backwards" },
        );
      } else onArrive?.();
    }
    return () => { if (el) left.set(name, { box: el.getBoundingClientRect(), what, at: performance.now() }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one journey per screen: `onArrive` is not part of it
  }, [name, what, still]);
}
