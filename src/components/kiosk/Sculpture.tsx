import low from "@/assets/kiosk/s-low.webp";
import top from "@/assets/kiosk/s-top.webp";

/** The logo, large, in glass: only on a locked kiosk, where nothing else is in the room. On every other screen the small mark in the
 *  corner is enough: a logo behind everything is a wallpaper, not an identity. Always closed and entirely on screen. */
export const Sculpture = () => (
  <div className="k-sculpture" aria-hidden>
    {[top, low].map((src) => <span key={src} className="k-half"><img src={src} alt="" draggable={false} /></span>)}
  </div>
);
