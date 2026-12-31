import type { CSSProperties, ReactNode } from "react";
import { boxOf, VIEWS, type PlaceName } from "./places";

/**
 * Every question happens somewhere: a track, a night sky, a lit desk. The place was rendered with its glass object standing in it (its
 * shadow and its reflection are in the picture), and the object by itself, in the same light: laid over each other they are one
 * scene, and the object can move. `places-boxes.json` says where it stands, in % of the picture; quiz.css puts that point where the screen wants it.
 */
export const Place = ({ name, children }: { name: PlaceName; children: ReactNode }) => {
  const [x, y, w, h] = boxOf(name);
  return (
    <div className="k-place" style={{ "--cx": (x + w / 2) / 100, "--cy": (y + h / 2) / 100 } as CSSProperties}>
      <img className="k-view" src={VIEWS.get(name)} alt="" aria-hidden draggable={false} />
      <div className="k-spot" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}>{children}</div>
    </div>
  );
};
