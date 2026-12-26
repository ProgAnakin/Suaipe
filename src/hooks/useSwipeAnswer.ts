import { useCallback, useRef, type PointerEvent as Press } from "react";
import type { PanInfo } from "framer-motion";

type Direction = "left" | "right";

/** px of finger that make an answer; less for a fast one */
const FAR = 85;
const FAR_WHEN_FAST = 55;
const FAST = 400;

const answerOf = (dx: number, /** px per second */ speed: number): Direction | null => {
  const far = Math.abs(speed) > FAST ? FAR_WHEN_FAST : FAR;
  return dx > far ? "right" : dx < -far ? "left" : null;
};

/**
 * What a push of the card says, for a framer-motion element with `drag="x"`.
 *
 * framer-motion looks at the finger once per painted frame. When the iPad is stuck for a moment and the whole gesture falls between
 * two frames, it never sees it begin and never reports its end: the customer pushed the card and nothing happened. The same finger is
 * followed here from its first touch, and where the library stays silent the distance decides. One answer per gesture, whoever gives it.
 */
export function useSwipeAnswer(onAnswer: (d: Direction) => void, listening = true) {
  const latest = useRef(onAnswer);
  latest.current = onAnswer;
  const gesture = useRef({ over: true });

  const onPointerDown = useCallback((down: Press) => {
    if (!listening || !down.isPrimary) return;
    const mine: { over: boolean } = { over: false };
    gesture.current = mine;
    const { pointerId, clientX, timeStamp } = down;
    const stop = () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      stop();
      const dx = e.clientX - clientX;
      const said = answerOf(dx, (dx / Math.max(1, e.timeStamp - timeStamp)) * 1000);
      if (!said) return;
      // the library reports the end of a drag it saw on the next frame: only after that is it known to have missed this one
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (mine.over) return;
        mine.over = true;
        latest.current(said);
      }));
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  }, [listening]);

  const onDragEnd = useCallback((_: unknown, info: PanInfo) => {
    if (gesture.current.over) return;
    gesture.current.over = true;
    const said = answerOf(info.offset.x, info.velocity.x);
    if (said) latest.current(said);
  }, []);

  return { onPointerDown, onDragEnd };
}
