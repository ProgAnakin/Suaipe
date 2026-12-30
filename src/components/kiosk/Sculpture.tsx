import { useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import low from "@/assets/kiosk/s-low.webp";
import top from "@/assets/kiosk/s-top.webp";
import { useGlide } from "@/hooks/useGlide";

/** How far apart the halves stood on the screen that has just left: the next one goes on from there. */
let gap = 0;

const at = (side: -1 | 1, open: number) => `translateX(${side * open}%)`;

interface SculptureProps {
  /** how far each half stands from its place, in % of the S. 0 = the logo */
  open?: number;
  /** each new value opens the S for a moment, lets something out, and closes it again */
  beat?: number;
}

/**
 * The logo as a glass sculpture, part of the showroom. It is made of its two halves, and between two screens it
 * travels. At rest it is always the logo: closed, and entirely on screen (each screen places it, .k-sculpture; e2e/kiosk-layout.spec.ts
 * checks it). In view it parts by 4 % at most, to let a product out: beyond that the S falls to pieces. During the questions the
 * halves are out of the room, and they come back together on the match.
 */
export const Sculpture = ({ open = 0, beat = 0 }: SculptureProps) => {
  const still = useReducedMotion();
  const whole = useRef<HTMLDivElement>(null);
  const upper = useRef<HTMLSpanElement>(null);
  const lower = useRef<HTMLSpanElement>(null);
  const core = useRef<HTMLElement>(null);
  const lastBeat = useRef(0);
  const shown = useRef<number | null>(null);

  useGlide(whole, "sculpture", "", () => whole.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }));

  useLayoutEffect(() => {
    const from = shown.current ?? gap;
    shown.current = open;
    if (still || from === open || !upper.current?.animate) return;
    const closing = open === 0;
    // closing, the halves come in fast, meet, and give a little: glass on glass. Opening, they just make room.
    for (const [el, side] of [[upper.current, -1], [lower.current, 1]] as const) {
      el?.animate(
        closing && from > 20
          ? [{ transform: at(side, from), easing: "cubic-bezier(.5,0,.75,.4)" }, { transform: at(side, 0), offset: 0.62, easing: "ease-out" }, { transform: at(side, 1.6), offset: 0.76, easing: "ease-in-out" }, { transform: at(side, 0) }]
          : [{ transform: at(side, from) }, { transform: at(side, open) }],
        { duration: closing && from > 20 ? 780 : 600, easing: "cubic-bezier(.3,.9,.3,1)" },
      );
    }
    if (closing && from > 20) core.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], { duration: 1100, easing: "ease-out" });
  }, [open, still]);
  useLayoutEffect(() => () => { gap = shown.current ?? 0; }, []);

  useLayoutEffect(() => {
    if (beat === lastBeat.current) return;
    lastBeat.current = beat;
    if (still || !upper.current?.animate) return;
    const wide = 4;
    for (const [el, side] of [[upper.current, -1], [lower.current, 1]] as const) {
      el?.animate(
        [{ transform: at(side, 0), easing: "cubic-bezier(.3,0,.2,1)" }, { transform: at(side, wide), offset: 0.34 }, { transform: at(side, wide), offset: 0.46, easing: "cubic-bezier(.55,0,.8,.5)" }, { transform: at(side, 0), offset: 0.78, easing: "ease-out" }, { transform: at(side, 1), offset: 0.88, easing: "ease-in-out" }, { transform: at(side, 0) }],
        { duration: 1500 },
      );
    }
    core.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.36 }, { opacity: 0.8, offset: 0.5 }, { opacity: 0, offset: 0.8 }, { opacity: 0 }], { duration: 1500 });
  }, [beat, still]);

  return (
    <div ref={whole} className="k-sculpture" aria-hidden>
      <i ref={core} className="k-core" />
      {([[upper, top, -1], [lower, low, 1]] as const).map(([ref, src, side]) => (
        <span key={side} ref={ref} className="k-half" style={{ transform: at(side, open) }}>
          <img src={src} alt="" draggable={false} />
          {/* light passes over the glass when the halves have met */}
          {!still && open === 0 && <span className={`k-shine ${side < 0 ? "is-top" : "is-low"}`}><i key={beat} /></span>}
        </span>
      ))}
    </div>
  );
};
