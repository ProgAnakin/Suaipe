import "./building.css";
import { useRef } from "react";
import later from "@/assets/kiosk/b-window-b.webp";
import window_ from "@/assets/kiosk/b-window-a.webp";
import match from "@/assets/kiosk/b-match.webp";
import door from "@/assets/kiosk/b-door.webp";
import { useGlide } from "@/hooks/useGlide";

/** The corners of the building, one per moment: the round window that shows the product, the arch that reveals the match, the way out. */
const PLATES = { window: [window_, later], match: [match], door: [door] };

/**
 * The building behind the podium. The plates carry light and shade only (docs/design/vitrine/3d/building.py), so they lie on the page's own
 * colour and have no edge to show. Inside a .k-stage they share the podium's camera: wall, floor and podium stand together at any size.
 * The floor is one and the same on every screen: it travels to its new height (useGlide). `sun` (0–1) = how far the light has gone along the wall.
 */
export const Building = ({ place, sun }: { place?: keyof typeof PLATES | "wall" | "desk"; sun?: number }) => {
  const floor = useRef<HTMLElement>(null);
  useGlide(floor, "floor");
  return (
    <div className={`k-set ${place ? `is-${place}` : ""}`} aria-hidden>
      <i ref={floor} className="k-ground" />
      {(place === "wall" || place === "desk") && <span className="k-recess">{sun !== undefined && <span className="k-sun"><i style={{ transform: `translateX(${sun * 120}%)` }} /></span>}</span>}
      {place && place in PLATES && PLATES[place as keyof typeof PLATES].map((src) => <img key={src} src={src} alt="" draggable={false} />)}
    </div>
  );
};
