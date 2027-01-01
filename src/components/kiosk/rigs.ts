/**
 * The skeletons of the topic objects: what bends, on which bone it hangs, and what each object does while it waits for an answer.
 *
 * Shared physics: nothing is animated by hand. A `beat` only tells springs where to go; the springs give the anticipation, the follow-through and the
 * wobble that dies down, and a spring that `follow`s another one is dragged by its acceleration (plates by the bar, a tip by its stem, all of
 * it by the card under the finger). Every beat ends at rest, on the still picture, and the simulation runs on: the loop has no seam.
 *
 * Space: bones live in the model's own space (docs/design/vitrine/3d/assets.py: x right, y away from the eye, z up; ~1 = half the object); `root` is in the
 * picture's (x right, y up, 1 = half the picture). Turns are in radians.
 */
export type V3 = [number, number, number];
export interface Pose { move: V3; turn: V3; size: V3 }
export interface Root { x: number; y: number; lean: number; nod: number; squash: number }
interface Bone { at: V3; under?: number }
/** A part of the object (rig-data.json, back to front): the bones it follows, each point the nearest most; `soft` = how gradually one takes over from the next. */
interface Skin { bones: number[]; soft?: number }

export interface Rig<S extends string = string> {
  every: number;
  /** what the object stands on or turns about, in the picture */
  foot: [number, number];
  /** Hz, damping (1 = no wobble) */
  springs: Record<S, [number, number]>;
  follow?: Partial<Record<NoInfer<S>, Partial<Record<NoInfer<S> | "card", number>>>>;
  /** at this second the spring heads for this value */
  beat: [number, NoInfer<S>, number][];
  bones: Bone[];
  skins: Skin[];
  pose: (s: Record<S, number>, bones: Pose[], root: Root) => void;
}
const rig = <S extends string>(r: Rig<S>) => r as unknown as Rig;
/** a push: there and back */
const push = <S extends string>(at: number, name: S, to: number, hold = 0.12): [number, S, number][] => [[at, name, to], [at + hold, name, 0]];
/** scale along one axis (0 x, 1 y, 2 z), the volume stays */
const stretch = (b: Pose, axis: number, by: number) => { const thin = 1 / Math.sqrt(1 + by); b.size = [thin, thin, thin]; b.size[axis] = 1 + by; };
const chain = (points: V3[]): Bone[] => points.map((at, i) => ({ at, under: i ? i - 1 : undefined }));

/** Lifted, the plates hang back and the bar bends; put down, it gives under its own weight. */
const sport = rig({
  every: 4.4, foot: [0, -0.45],
  springs: { lift: [1.5, 0.4], sag: [3.4, 0.16], sway: [2.6, 0.2] },
  follow: { sag: { lift: -3 }, sway: { card: -1 } },
  beat: [[0, "lift", -0.055], [0.32, "lift", 0.17], [1.25, "lift", 0]],
  bones: [{ at: [0, 0, 0] }, { at: [-0.62, 0, 0], under: 0 }, { at: [-0.98, 0, 0], under: 1 }, { at: [0.62, 0, 0], under: 0 }, { at: [0.98, 0, 0], under: 3 }],
  skins: [{ bones: [4] }, { bones: [3] }, { bones: [1, 0, 3], soft: 0.2 }, { bones: [1] }, { bones: [2] }],
  pose: (s, b, root) => {
    root.y = Math.max(0, s.lift); root.squash = Math.min(0, s.lift) * 1.9; root.lean = -0.35 * root.y + s.sway * 0.5;
    for (const [i, side, k] of [[1, -1, 1], [2, -1, 0.7], [3, 1, 1], [4, 1, 0.7]]) {
      b[i].turn = [0, -side * s.sag * k * 1.5, side * s.sag * k * 0.6]; // about the bar's own horizontal
      b[i].move = [side * Math.abs(s.sag) * -0.1, 0, s.sag * 0.35 * k];
      stretch(b[i], 0, -s.sag * 0.6);
    }
  },
});

/** Two beats of a bass: the cups swell, the band gives and closes again. */
const audio = rig({
  every: 3.8, foot: [0, -0.2],
  springs: { bass: [2.9, 0.22], band: [2.1, 0.22], sway: [2.2, 0.2] },
  follow: { band: { bass: -0.35 }, sway: { card: -1 } },
  beat: [...push(0, "bass", 1), ...push(0.62, "bass", 0.8)],
  bones: [
    { at: [0, 0, 1] }, { at: [-0.64, 0, 0.74], under: 0 }, { at: [-0.9, 0, 0.1], under: 1 }, { at: [-0.86, 0, -0.4], under: 2 },
    { at: [0.64, 0, 0.74], under: 0 }, { at: [0.9, 0, 0.1], under: 4 }, { at: [0.86, 0, -0.4], under: 5 },
  ],
  skins: [{ bones: [2, 1, 0, 4, 5], soft: 0.3 }, { bones: [3] }, { bones: [3] }, { bones: [6] }, { bones: [6] }],
  pose: (s, b, root) => {
    root.lean = s.sway * 0.4;
    b[0].move[2] = s.band * 0.05;
    for (const [i, side] of [[1, -1], [4, 1]]) {
      b[i].turn[1] = side * (s.bass * -0.055 + s.band * 0.08) + s.sway * 0.25;
      b[i + 1].turn[1] = side * s.bass * -0.04 + s.sway * 0.35;
      b[i + 2].size = [1 + s.bass * 0.2, 1 + s.bass * 0.06, 1 + s.bass * 0.06];
    }
  },
});

/** Winds up, lets go, and trembles until it stands. */
const productivity = rig({
  every: 4.2, foot: [0, -0.9],
  springs: { twist: [2.4, 0.17], pull: [3.1, 0.2], sway: [2.2, 0.2] },
  follow: { sway: { card: -1 } },
  beat: [[0, "twist", -0.24], [0, "pull", -0.05], [0.55, "twist", 0.1], [0.55, "pull", 0.09], [0.72, "twist", 0], [0.72, "pull", 0]],
  bones: [{ at: [0, 0, 0] }, { at: [0.2, 0, 0.5], under: 0 }, { at: [0.5, 0, 1.15], under: 1 }, { at: [-0.15, 0, -0.5], under: 0 }, { at: [-0.45, 0, -1.15], under: 3 }],
  skins: [{ bones: [0, 1, 2, 3, 4], soft: 0.42 }],
  pose: (s, b, root) => {
    root.squash = s.pull * 1.1; root.lean = s.sway * 0.35 - s.pull * 0.4;
    for (const [i, side] of [[1, 1], [2, 1], [3, -1], [4, -1]]) b[i].turn = [side * s.twist * 0.35, side * s.sway * 0.25 + s.twist * 0.08, side * s.twist * 0.6]; // about its long axis
  },
});

/** A breath of air: the blade bends along its midrib, the tip arrives last. */
const wellness = rig({
  every: 5, foot: [0.7, -0.75],
  springs: { wind: [0.8, 0.42], tip: [1.3, 0.2], sway: [1.8, 0.2] },
  follow: { tip: { wind: -1.1 }, sway: { card: -1 } },
  beat: [[0, "wind", 0.8], [1.25, "wind", -0.3], [2, "wind", 0]],
  bones: chain([[1.1, 0, 0], [0.6, 0, 0], [0.1, 0, 0], [-0.4, 0, 0], [-0.95, 0, 0]]),
  skins: [{ bones: [0, 1, 2, 3, 4], soft: 0.5 }],
  pose: (s, b) => b.forEach((bone, i) => {
    const bend = s.wind * 0.035 + (i > 1 ? s.tip * 0.05 : 0) + s.sway * 0.1;
    bone.turn = [s.wind * 0.04, bend, s.wind * 0.06 + s.tip * 0.055];
  }),
});

/** The handle comes up, it leans, rolls a little, stops, and everything soft in it goes on for a moment. */
const travel = rig({
  every: 5, foot: [0.3, -0.92],
  springs: { go: [0.95, 0.62], lean: [1.5, 0.4], handle: [2.4, 0.3], jelly: [2.7, 0.17], sway: [2.4, 0.2] },
  follow: { jelly: { go: -1.1, card: -0.8 }, sway: { card: -0.4 } },
  beat: [[0, "handle", 1], [0.3, "lean", 1], [0.42, "go", 1], [1.15, "lean", 0], [1.9, "go", 0], [1.9, "lean", -0.4], [2.35, "lean", 0], [2.5, "handle", 0]],
  bones: [{ at: [0, 0, -1.1] }, { at: [0, 0, -0.3], under: 0 }, { at: [0, 0, 0.6], under: 1 }, { at: [0, 0, 0.45], under: 2 }],
  skins: [{ bones: [0] }, { bones: [3] }, { bones: [0, 1, 2], soft: 0.4 }],
  pose: (s, b, root) => {
    root.x = s.go * 0.09; root.lean = -0.075 * s.lean + s.sway * 0.4;
    b[1].turn[1] = b[2].turn[1] = s.jelly * 0.6;
    stretch(b[1], 2, -Math.abs(s.jelly) * 0.25);
    b[3].size[2] = 1 + s.handle * 0.17; b[3].turn[1] = s.jelly * 0.4; // its foot stays in the case
  },
});

/** One slow breath, and a signal runs once around the pins. */
const PINS: V3[] = [[-0.5, 0, 1], [0, 0, 1], [0.5, 0, 1], [1, 0, 0.5], [1, 0, 0], [1, 0, -0.5], [0.5, 0, -1], [0, 0, -1], [-0.5, 0, -1], [-1, 0, -0.5], [-1, 0, 0], [-1, 0, 0.5]];
type Pin = `pin${number}`;
const tech = rig<"breath" | "core" | "sway" | Pin>({
  every: 4.6, foot: [0, 0],
  springs: { breath: [0.8, 0.5], core: [1.9, 0.25], sway: [2.2, 0.2], ...Object.fromEntries(PINS.map((_, i) => [`pin${i}`, [2.8, 0.24]])) } as Record<"breath" | "core" | "sway" | Pin, [number, number]>,
  follow: { sway: { card: -1 } },
  beat: [[0, "breath", 1], ...push(0.1, "core", 1, 0.25), ...PINS.flatMap((_, i) => push<Pin>(0.35 + i * 0.075, `pin${i}`, 1)), [1.5, "breath", 0]],
  bones: [{ at: [0, 0, 0] }, { at: [0, -0.3, 0], under: 0 }, ...PINS.map((at) => ({ at: at.map((v) => v * 0.76) as V3, under: 0 }))],
  skins: [{ bones: PINS.map((_, i) => i + 2), soft: 0.08 }, { bones: [0] }, { bones: [1] }],
  pose: (s, b, root) => {
    root.lean = s.sway * 0.45; b[0].turn[2] = s.sway * 0.5;
    b[0].size = [1 + s.breath * 0.03, 1 + s.breath * 0.12, 1 + s.breath * 0.03];
    b[1].move[1] = -0.07 * s.breath - 0.08 * s.core; b[1].size = [1 + s.core * 0.05, 1, 1 + s.core * 0.05];
    PINS.forEach((at, i) => { const along = at[0] === 1 || at[0] === -1 ? 0 : 2; b[i + 2].size[along] = 1 + 0.3 * s[`pin${i}`]; });
  },
});

/** The temples close a little and spring open; the frame flexes at the bridge. */
const style = rig({
  every: 4.4, foot: [0, 0.1],
  springs: { fold: [1.7, 0.22], bow: [2.5, 0.2], sway: [2.2, 0.2] },
  follow: { bow: { fold: -0.3 }, sway: { card: -1 } },
  beat: [[0, "fold", 1], [0.6, "fold", 0]],
  bones: [
    { at: [0, 0, 0.2] }, { at: [-0.3, 0, 0.1], under: 0 }, { at: [-1.34, 0, 0.34], under: 1 }, { at: [-1.34, 1.3, 0.34], under: 2 },
    { at: [0.3, 0, 0.1], under: 0 }, { at: [1.34, 0, 0.34], under: 4 }, { at: [1.34, 1.3, 0.34], under: 5 },
  ],
  skins: [{ bones: [2, 3], soft: 0.45 }, { bones: [5, 6], soft: 0.45 }, { bones: [1, 0, 4], soft: 0.14 }, { bones: [1] }, { bones: [4] }],
  pose: (s, b, root) => {
    root.lean = s.sway * 0.3; root.nod = s.fold * 0.1;
    for (const [i, side] of [[1, -1], [4, 1]]) {
      b[i].turn = [0, side * s.bow * 0.35, side * (s.fold * -0.13 + s.bow * 0.5) + s.sway * 0.4];
      b[i + 1].turn[2] = side * s.fold * 0.2; b[i + 2].turn[2] = side * s.bow * 0.35;
    }
  },
});

/** A cradle: it rocks on its back, slowly, and the horns come after. */
const horn = (degrees: number, r: number): V3 => [Math.cos(degrees * Math.PI / 180) * r, 0, Math.sin(degrees * Math.PI / 180) * r];
const recovery = rig({
  every: 5, foot: [-0.1, -0.95],
  springs: { rock: [0.62, 0.36], horns: [1.25, 0.2], sway: [1.6, 0.2] },
  follow: { horns: { rock: -0.9 }, sway: { card: -1 } },
  beat: [[0, "rock", 1], [1.15, "rock", -0.6], [2.3, "rock", 0]],
  bones: [{ at: horn(214, 0.7) }, { at: horn(166, 0.8), under: 0 }, { at: horn(120, 0.95), under: 1 }, { at: horn(262, 0.8), under: 0 }, { at: horn(308, 0.95), under: 3 }],
  skins: [{ bones: [0, 1, 2, 3, 4], soft: 0.32 }],
  pose: (s, b, root) => {
    root.lean = s.rock * 0.085 + s.sway * 0.4; root.x = -s.rock * 0.05;
    for (const i of [1, 2, 3, 4]) b[i].turn = [0, -s.horns * 0.2 - s.sway * 0.25, s.rock * 0.05];
  },
});

export const RIGS = new Map(Object.entries({ sport, audio, productivity, wellness, travel, tech, style, recovery }));
