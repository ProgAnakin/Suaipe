import { memo } from "react";
import { SILHOUETTES, type Silhouette } from "./silhouettes";

const ICONS: { x: number; dur: number; delay: string; product: Silhouette; size: number }[] = [
  { x:  4, dur: 12, delay:  "-2s", product: "headphones",  size: 40 },
  { x: 12, dur: 15, delay:  "-8s", product: "airtag",      size: 34 },
  { x: 20, dur: 11, delay:  "-4s", product: "smartwatch",  size: 42 },
  { x: 28, dur: 13, delay: "-11s", product: "massageGun",  size: 36 },
  { x: 36, dur: 14, delay:  "-6s", product: "miniSpeaker", size: 44 },
  { x: 44, dur: 10, delay:  "-1s", product: "bigSpeaker",  size: 38 },
  { x: 52, dur: 16, delay: "-13s", product: "ledMask",     size: 46 },
  { x: 60, dur: 12, delay:  "-3s", product: "projector",   size: 40 },
  { x: 68, dur: 11, delay:  "-9s", product: "powerbank",   size: 36 },
  { x: 76, dur: 14, delay:  "-5s", product: "airtag",      size: 34 },
  { x: 84, dur: 13, delay:  "-7s", product: "headphones",  size: 42 },
  { x: 92, dur: 10, delay:  "-2s", product: "smartwatch",  size: 38 },
  { x:  8, dur: 13, delay: "-10s", product: "projector",   size: 36 },
  { x: 16, dur: 11, delay:  "-3s", product: "bigSpeaker",  size: 44 },
  { x: 24, dur: 15, delay:  "-7s", product: "powerbank",   size: 38 },
  { x: 32, dur: 12, delay:  "-5s", product: "ledMask",     size: 40 },
  { x: 48, dur: 14, delay: "-12s", product: "airtag",      size: 32 },
  { x: 56, dur: 10, delay:  "-4s", product: "massageGun",  size: 46 },
  { x: 72, dur: 16, delay:  "-9s", product: "miniSpeaker", size: 36 },
  { x: 88, dur: 11, delay:  "-6s", product: "smartwatch",  size: 42 },
];

const ORANGE = "hsla(217, 91%,68%,1)";

export const AttractBackground = memo(() => (
  <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 0 }}>

    {/* Deep space gradient */}
    <div style={{
      position: "absolute", inset: 0,
      background: "radial-gradient(ellipse 120% 80% at 50% 40%, hsl(225,50%,11%) 0%, hsl(225,60%,6%) 100%)",
    }} />

    {/* Tech grid */}
    <div style={{
      position: "absolute", inset: 0,
      backgroundImage: [
        "linear-gradient(hsla(230,60%,70%,0.06) 1px, transparent 1px)",
        "linear-gradient(90deg, hsla(230,60%,70%,0.06) 1px, transparent 1px)",
      ].join(","),
      backgroundSize: "72px 72px",
      animation: "at-grid-pulse 5s ease-in-out infinite",
      willChange: "opacity",
    }} />

    {/* Vivid ambient orbs */}
    <div style={{ position:"absolute", left:"-12%", top:"-10%", width:"max(520px,42vw)", height:"max(520px,42vw)", borderRadius:"50%", background:"radial-gradient(circle,hsla(217, 91%,55%,0.9) 0%,transparent 70%)", filter:"blur(max(80px,7vw))", opacity:0.25, animation:"at-orb-a 18s ease-in-out infinite", willChange:"transform" }} />
    <div style={{ position:"absolute", right:"-14%", top:"5%", width:"max(460px,36vw)", height:"max(460px,36vw)", borderRadius:"50%", background:"radial-gradient(circle,hsla(188, 86%,50%,0.9) 0%,transparent 70%)", filter:"blur(max(90px,7vw))", opacity:0.20, animation:"at-orb-b 22s ease-in-out infinite", willChange:"transform" }} />
    <div style={{ position:"absolute", left:"30%", bottom:"-8%", width:"max(380px,32vw)", height:"max(380px,32vw)", borderRadius:"50%", background:"radial-gradient(circle,hsla(217, 91%,60%,0.9) 0%,transparent 70%)", filter:"blur(max(85px,7vw))", opacity:0.18, animation:"at-orb-c 20s ease-in-out infinite", willChange:"transform" }} />

    {/* Product icons floating upward */}
    {ICONS.map((icon, i) => (
      <div
        key={i}
        style={{
          position: "absolute",
          left: `${icon.x}%`,
          bottom: "0px",
          animation: `at-float-up ${icon.dur}s ease-in-out ${icon.delay} infinite`,
          willChange: "opacity, transform",
        }}
      >
        <svg width={icon.size} height={icon.size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d={SILHOUETTES[icon.product]} stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ))}

    {/* Vignette */}
    <div style={{
      position: "absolute", inset: 0,
      background: "radial-gradient(ellipse 90% 90% at 50% 50%, transparent 40%, hsl(225,60%,5%) 100%)",
    }} />
  </div>
));
