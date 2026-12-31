import { useReducedMotion } from "framer-motion";
import low from "@/assets/kiosk/s-low.webp";
import top from "@/assets/kiosk/s-top.webp";

/**
 * The logo, large, in glass: only where nothing else is in the room (a locked kiosk, the wait for the questions). Everywhere else the small
 * mark in the corner is enough: a logo behind every screen is a wallpaper, not an identity. Always closed and entirely on screen.
 */
export const Sculpture = () => {
  const still = useReducedMotion();
  return (
    <div className="k-sculpture" aria-hidden>
      {([[top, "is-top"], [low, "is-low"]] as const).map(([src, half]) => (
        <span key={half} className="k-half">
          <img src={src} alt="" draggable={false} />
          {!still && <span className={`k-shine ${half}`}><i /></span>}
        </span>
      ))}
    </div>
  );
};

/** The match, once: the halves come in from both sides, meet in a flash, and are gone in the light. Nothing of it stays on the screen. */
export const Meeting = () => useReducedMotion() ? null : (
  <div className="k-meeting" aria-hidden><i /><img src={top} alt="" draggable={false} /><img src={low} alt="" draggable={false} /></div>
);
