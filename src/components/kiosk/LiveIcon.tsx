import { useEffect, useRef } from "react";
import { useReducedMotion, type MotionValue } from "framer-motion";
import { Topic } from "./Topic";
import { Stage } from "./live-icon";
import { RIGS } from "./rigs";

const FIRST_BEAT = 1; // s after the card came up: what happens behind the object (scene.css) counts from the same moment
const ARRIVED = 700; // ms: the card has landed and the still picture stands where the live one takes over
const parts = import.meta.glob<string>("@/assets/kiosk/rig-*.webp", { eager: true, import: "default" });
const partsOf = (tag: string) => Object.entries(parts).find(([path]) => path.endsWith(`/rig-${tag}.webp`))?.[1];

/** One stage for the whole kiosk, made at the first card. A device that cannot do it, or not fast enough, keeps the still picture. */
let stage: Stage | undefined;
let trouble = 0;
const GIVE_UP = 3;

/** Where the still picture lies in the box that casts its shadow (quiz.css moves and scales some of them). */
const placeOf = (still: HTMLElement, box: HTMLElement) => {
  const css = getComputedStyle(still), m = new DOMMatrixReadOnly(css.transform), [ox, oy] = css.transformOrigin.split(" ").map(parseFloat);
  return { x: still.offsetLeft + m.e + ox * (1 - m.a), y: still.offsetTop + m.f + oy * (1 - m.d), size: still.offsetWidth * m.a, width: box.offsetWidth, height: box.offsetHeight };
};

/** A topic's object on its card: the still picture at once, and while the card is the one to answer (`live`) the same object on its skeleton. */
export const LiveIcon = ({ tag, live, x }: { tag: string; live: boolean; x: MotionValue<number> }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotion();

  useEffect(() => {
    const own = ref.current, box = own?.querySelector<HTMLElement>(".k-shade"), still = own?.querySelector("img"), src = partsOf(tag);
    if (!live || !own || !box || !still) return; // a card that is leaving goes as it is, stopped
    const back = () => own.classList.remove("is-rigged");
    back();
    if (calm || !src || !RIGS.has(tag) || trouble >= GIVE_UP) return;
    const up = performance.now();
    let frame = 0, gone = false, slow = 0, last = 0, mine: Stage | undefined;
    const art = new Image();
    art.src = src;

    const stop = () => {
      gone = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resized.disconnect();
      mine?.canvas.removeEventListener("webglcontextlost", fail);
    };
    const fail = () => { trouble++; stage = undefined; stop(); back(); }; // the next card asks for a new one
    const resized = new ResizeObserver(() => { mine?.lay(placeOf(still, box)); mine?.draw(); });
    const run = (now: number) => {
      const passed = last ? now - last : 0;
      last = now;
      if (passed > 50 && passed < 500 && ++slow > 40) { trouble = GIVE_UP; stop(); back(); return; } // under 20 pictures a second, for two seconds
      mine!.step(Math.min(passed, 50) / 1000, x.get());
      if (Math.abs(x.get()) < 50) mine!.draw(); // further out the answer has taken the object's place
      frame = requestAnimationFrame(run);
    };
    const timer = setTimeout(() => {
      void art.decode().then(() => {
        if (gone) return;
        mine = stage ??= new Stage();
        mine.canvas.addEventListener("webglcontextlost", fail);
        mine.load(tag, art, Math.max(0.1, FIRST_BEAT - (performance.now() - up) / 1000));
        mine.lay(placeOf(still, box));
        mine.draw();
        box.append(mine.canvas);
        own.classList.add("is-rigged"); // the still and its filter go in the same frame
        resized.observe(box);
        frame = requestAnimationFrame(run);
      }).catch(() => { if (!gone) fail(); });
    }, ARRIVED);
    return stop;
  }, [tag, live, calm, x]);

  return <span ref={ref} className="k-live"><span className="k-shade"><Topic tag={tag} className={`k-fig is-${tag}`} /></span></span>;
};
