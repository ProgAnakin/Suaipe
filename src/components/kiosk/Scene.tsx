import "./scene.css";
import type { CSSProperties, ReactNode } from "react";

/**
 * What happens behind the object of a question: pale lines that belong to the topic, and one light that moves over them, rests, and
 * comes again. The units are hundredths of the object's own square, so a line that starts at a pin of the chip starts there on every
 * iPad. Each thing that moves is an element of its own (never a part inside an SVG: Safari would paint the whole picture again).
 */

/** An SVG around x, y, w, h of the square; what is drawn in it uses the same units. */
const Bit = ({ at: [x, y, w, h], className, style, children }: { at: [number, number, number, number]; className: string; style?: CSSProperties; children: ReactNode }) => (
  <svg className={className} viewBox={`${x} ${y} ${w} ${h}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, ...style }}>{children}</svg>
);

/** All the lines that stand still, in one picture. */
const Trace = ({ d, children }: { d?: string; children?: ReactNode }) => <Bit at={[-12, 0, 150, 110]} className="k-trace">{d && <path d={d} />}{children}</Bit>;

const rad = (deg: number) => (deg * Math.PI) / 180;
/** a part of a circle; 0° = to the right, clockwise */
const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
  `M${cx + r * Math.cos(rad(from))} ${cy + r * Math.sin(rad(from))}A${r} ${r} 0 0 ${to > from ? 1 : 0} ${cx + r * Math.cos(rad(to))} ${cy + r * Math.sin(rad(to))}`;

/** a light that runs through a straight line, from its start to its end */
const Run = ({ x, y, long, turn, n = 0 }: { x: number; y: number; long: number; turn: number; n?: number }) => (
  <span className="k-run" style={{ left: `${x}%`, top: `${y}%`, width: `${long}%`, rotate: `${turn}deg`, "--n": n } as CSSProperties}><i /></span>
);
const along = (x: number, y: number, long: number, turn: number) => `M${x} ${y}l${long * Math.cos(rad(turn))} ${long * Math.sin(rad(turn))}`;

/** a flat ring on the ground, seen from the height the object is seen from */
const Ring = ({ cx, cy, rx, ry, n = 0 }: { cx: number; cy: number; rx: number; ry: number; n?: number }) => (
  <Bit at={[cx - rx - 1, cy - ry - 1, 2 * rx + 2, 2 * ry + 2]} className="k-lit" style={{ "--n": n } as CSSProperties}><ellipse cx={cx} cy={cy} rx={rx} ry={ry} /></Bit>
);
const oval = (cx: number, cy: number, rx: number, ry: number) => <ellipse key={rx} cx={cx} cy={cy} rx={rx} ry={ry} />;

/** Arcs one after the other; the light passes from the inner to the outer one. */
const Arcs = ({ cx, cy, radii, from, to, start = 0 }: { cx: number; cy: number; radii: number[]; from: number; to: number; start?: number }) => (
  <>{radii.map((r, i) => {
    const top = r * Math.sin(rad(from)), low = r * Math.sin(rad(to)), near = r * Math.min(Math.cos(rad(from)), Math.cos(rad(to)));
    return <Bit key={r} at={[cx + near - 1, cy + top - 1, r - near + 2, low - top + 2]} className="k-lit" style={{ "--n": start + i } as CSSProperties}><path d={arc(cx, cy, r, from, to)} /></Bit>;
  })}</>
);

const star = (x: number, y: number, r: number) => { const q = r * 0.13; return `M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z`; };

/** a point that turns around a centre: it travels along an arc without a path */
const Traveller = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <span className="k-arm" style={{ left: `${cx}%`, top: `${cy}%`, width: `${r}%` }}><i /></span>
);

const RAYS: [number, number][] = [[37, 25], [45, 30], [53, 25], [94, 25], [102, 30], [110, 25]], TICKS = [-32, 0, 32, 148, 180, 212];
const LEADS: [number, number][][] = [[[96, 23], [110, 23], [117, 30], [125, 30]], [[96, 42], [106, 42], [113, 49], [125, 49]], [[96, 61], [102, 61], [113, 72], [113, 84]]];
const STARS: [number, number, number][] = [[84, 40, 6.5], [99, 58, 4], [92, 22, 3]];
const TICK_FROM = [46, 40, 46, 46, 40, 46];

const SCENES: Record<string, () => ReactNode> = {
  /** the weight touches down and the ground answers */
  sport: () => <><Trace>{[38, 58].map((rx) => oval(57, 84, rx, rx * 0.22))}</Trace>{[0, 1].map((n) => <Ring key={n} cx={57} cy={84} rx={58} ry={58 * 0.22} n={n} />)}</>,
  /** sound goes through the listener's head, from one cup to the other and on */
  audio: () => (
    <>
      <Trace d={[25, 31, 37].flatMap((r) => [arc(19, 64, r, -30, 30), arc(94, 76, r, -30, 30)]).join("")} />
      <Arcs cx={19} cy={64} radii={[25, 31, 37]} from={-30} to={30} /><Arcs cx={94} cy={76} radii={[25, 31, 37]} from={-30} to={30} start={5} />
    </>
  ),
  /** the quick jump of a spark */
  productivity: () => (
    <>
      <Trace d={TICKS.map((a, i) => along(50 + TICK_FROM[i] * Math.cos(rad(a)), 52 + TICK_FROM[i] * Math.sin(rad(a)), 10, a)).join("")} />
      {TICKS.map((a, i) => <Run key={a} x={50 + TICK_FROM[i] * Math.cos(rad(a))} y={52 + TICK_FROM[i] * Math.sin(rad(a))} long={14} turn={a} n={i % 3} />)}
    </>
  ),
  /** the stem touches still water */
  wellness: () => <><Trace>{[10, 20, 30].map((rx) => oval(99, 86, rx, rx * 0.34))}</Trace>{[0, 1, 2].map((n) => <Ring key={n} cx={99} cy={86} rx={30} ry={30 * 0.34} n={n} />)}</>,
  /** a route, and somebody on it */
  travel: () => (
    <>
      <Trace><path className="is-dashed" d={arc(80, 38, 46, 80, -4)} /><circle cx={125.3} cy={30} r={3.4} /></Trace>
      <Traveller cx={80} cy={38} r={46} />
      <Bit at={[120.9, 25.6, 8.8, 8.8]} className="k-lit is-goal"><circle cx={125.3} cy={30} r={3.4} /></Bit>
    </>
  ),
  /** a signal leaves the chip and arrives */
  tech: () => (
    <>
      <Trace d={LEADS.map((p) => `M${p.map((q) => q.join(" ")).join("L")}`).join("")}>{LEADS.map((p, i) => <circle key={i} cx={p[3][0] + (i < 2 ? 2 : 0)} cy={p[3][1] + (i < 2 ? 0 : 2)} r={2} />)}</Trace>
      {LEADS.map((p, i) => (
        <i key={i} className="k-signal" style={{ "--n": i, ...Object.fromEntries(p.map(([x, y], k) => [`--p${k}`, `${((x - p[0][0]) / 2.2) * 100}% ${((y - p[0][1]) / 2.2) * 100}%`])), left: `${p[0][0]}%`, top: `${p[0][1]}%` } as CSSProperties} />
      ))}
      {LEADS.map((p, i) => { const x = p[3][0] + (i < 2 ? 2 : 0), y = p[3][1] + (i < 2 ? 0 : 2); return <Bit key={i} at={[x - 3, y - 3, 6, 6]} className="k-lit is-goal" style={{ "--n": i } as CSSProperties}><circle cx={x} cy={y} r={2} /></Bit>; })}
    </>
  ),
  /** light strikes the frame and falls through the two lenses */
  style: () => (
    <>
      <Trace d={RAYS.map(([x, long]) => along(x, 70, long, 62)).join("")} />
      {RAYS.map(([x, long], i) => <Run key={x} x={x} y={70} long={long} turn={62} n={i % 3} />)}
      <Bit at={[122, 17, 12, 12]} className="k-star"><path d={star(128, 23, 6)} /></Bit>
    </>
  ),
  /** the moon is whole, and breathes */
  recovery: () => (
    <>
      <Trace d={arc(58, 50, 50, -40, 52)} />
      <Arcs cx={58} cy={50} radii={[50, 57]} from={-36} to={46} />
      {STARS.map(([x, y, r], n) => <Bit key={n} at={[x - r, y - r, 2 * r, 2 * r]} className="k-star" style={{ "--n": n } as CSSProperties}><path d={star(x, y, r)} /></Bit>)}
    </>
  ),
};

const KNOWN = new Map(Object.entries(SCENES));

/** a tag of the manager's own, or a picture of theirs: something goes around it */
const Plain = () => <><Trace d={arc(50, 52, 60, -36, 46) + arc(50, 52, 68, -30, 40)} /><Traveller cx={50} cy={52} r={60} /></>;

export const Scene = ({ tag }: { tag?: string }) => {
  const draw = KNOWN.get(tag ?? "");
  return <div className={`k-scene-in is-${draw ? tag : "plain"}`} aria-hidden>{draw ? draw() : <Plain />}</div>;
};
