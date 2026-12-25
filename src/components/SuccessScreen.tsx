import { motion, useMotionValue, useTransform, animate, useReducedMotion } from "framer-motion";
import { useEffect } from "react";
import { useSound } from "@/hooks/useSound";
import { useLang } from "@/i18n/LanguageContext";

interface SuccessScreenProps {
  email: string;
  userName: string;
  productName: string;
  /** what the e-mail really carries, already in the visitor's language */
  itemsText: string;
  /** false = the e-mail carries no code: the step about the till is not shown */
  hasDiscount: boolean;
  /** kept on this device, not delivered yet: the e-mail leaves when the connection is back */
  queued?: boolean;
  onRestart: () => void;
}

// ── Paper airplane SVG — nose points RIGHT ───────────────────────────────────────────
const Plane = ({ size = 38, opacity = 1 }: { size?: number; opacity?: number }) => (
  <svg width={size} height={size} viewBox="0 0 38 38" fill="none" style={{ opacity }}>
    <path d="M2 19 L36 5 L24 35 L17 25 Z" fill="white" />
    <path d="M2 19 L17 25" stroke="rgba(0,0,0,0.18)" strokeWidth="0.9" />
    <path d="M17 25 L24 35" stroke="rgba(0,0,0,0.18)" strokeWidth="0.9" />
    <path d="M2 19 L17 25 L19 19 Z" fill="rgba(0,0,0,0.10)" />
    <path d="M19 19 L36 5" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
  </svg>
);

// Pre-computed star positions — stable across renders, orange + white only
const SPARKLES = Array.from({ length: 34 }, (_, i) => ({
  id:    i,
  left:  `${(4 + (i * 41)) % 96}%`,
  top:   `${(4 + (i * 59)) % 92}%`,
  size:  1 + (i % 3) * 0.9,
  delay: (i * 0.43) % 7,
  dur:   2.2 + (i % 5) * 0.6,
  tint:  i % 3 === 0 ? "hsla(217, 91%, 70%, 0.95)" : "hsla(0, 0%, 100%, 0.9)",
}));

// ── Minimal success background — consistent with quiz screen ─────────────────
const SuccessBackground = ({ skip }: { skip: boolean }) => (
  <div
    className="pointer-events-none fixed inset-0 overflow-hidden"
    style={{
      background:
        "radial-gradient(ellipse 120% 90% at 50% 30%, hsl(230, 55%, 22%) 0%, hsl(230, 60%, 12%) 60%, hsl(230, 65%, 8%) 100%)",
    }}
  >
    {/* Subtle brand accent — barely-there orange glow at top */}
    <div
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(ellipse 60% 35% at 50% -5%, hsla(217, 91%, 55%, 0.10) 0%, transparent 70%)",
      }}
    />

    {/* Stars — orange + white, pulsing */}
    {!skip && SPARKLES.map((s) => (
      <motion.div
        key={s.id}
        className="absolute rounded-full"
        style={{
          left: s.left, top: s.top,
          width: s.size, height: s.size,
          background: s.tint,
          boxShadow: `0 0 ${s.size * 3}px ${s.tint}`,
          willChange: "opacity, transform",
        }}
        animate={{ opacity: [0.15, 1, 0.15], scale: [0.7, 1.3, 0.7] }}
        transition={{ duration: s.dur, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
      />
    ))}

    {/* Edge vignette */}
    <div
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 38%, hsla(230, 65%, 6%, 0.65) 100%)",
      }}
    />

    {/* Grain */}
    <svg aria-hidden className="absolute inset-0 h-full w-full opacity-[0.025]">
      <filter id="ss-grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#ss-grain)" />
    </svg>
  </div>
);

// ── Airplane config ───────────────────────────────────────────────────────────────────────
const PLANES = [
  { startX: -280, startY: -220, midX: -120, midY: -160, rotA: 45,  rotB: 30,  size: 44, delay: 0.3,  dur: 1.8 },
  { startX:  300, startY: -200, midX:  130, midY: -140, rotA: 135, rotB: 150, size: 38, delay: 0.55, dur: 1.9 },
  { startX:  380, startY:  30,  midX:  160, midY: -20,  rotA: 180, rotB: 160, size: 50, delay: 0.8,  dur: 2.0 },
  { startX: -320, startY:  260, midX: -120, midY:  120, rotA: -45, rotB: -20, size: 52, delay: 1.1,  dur: 2.2 },
  { startX:   60, startY: -260, midX:   20, midY: -130, rotA: 90,  rotB: 75,  size: 30, delay: 1.4,  dur: 1.7 },
  { startX: -420, startY:  60,  midX: -180, midY:   0,  rotA: 0,   rotB: 10,  size: 34, delay: 2.0,  dur: 2.1 },
];

const FlyingAirplane = ({ cfg }: { cfg: typeof PLANES[0] }) => {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <motion.div
      className="pointer-events-none absolute"
      style={{ left: "50%", top: "50%", marginLeft: -cfg.size / 2, marginTop: -cfg.size / 2 }}
      initial={{ x: cfg.startX, y: cfg.startY, opacity: 0, scale: 0.6, rotate: cfg.rotA }}
      animate={{
        x:       [cfg.startX, cfg.midX, 0],
        y:       [cfg.startY, cfg.midY, 0],
        opacity: [0, 1, 1, 0],
        scale:   [0.6, 1.05, 0.22],
        rotate:  [cfg.rotA, (cfg.rotA + cfg.rotB) / 2, cfg.rotB],
      }}
      transition={{
        duration: cfg.dur,
        delay: cfg.delay,
        times: [0, 0.55, 0.88, 1],
        ease: [0.25, 0.46, 0.45, 0.94],
        repeat: 2,
        repeatDelay: 9,
      }}
    >
      <Plane size={cfg.size} />
    </motion.div>
  );
};

// ── Envelope ────────────────────────────────────────────────────────────────────────────
const EnvelopeIcon = () => (
  <svg width="148" height="112" viewBox="0 0 148 112" fill="none">
    <defs>
      <linearGradient id="env-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="hsl(225,50%,22%)" />
        <stop offset="100%" stopColor="hsl(225,50%,16%)" />
      </linearGradient>
      <linearGradient id="env-flap" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="hsl(225,50%,26%)" />
        <stop offset="100%" stopColor="hsl(225,50%,18%)" />
      </linearGradient>
    </defs>
    <ellipse cx="74" cy="108" rx="52" ry="5" fill="black" opacity="0.22" />
    <rect x="4" y="10" width="140" height="92" rx="10" fill="url(#env-body)" stroke="hsl(var(--border))" strokeWidth="1.8" />
    <rect x="5" y="11" width="138" height="30" rx="9" fill="white" opacity="0.04" />
    <path d="M4 20 L74 66 L144 20" stroke="hsl(var(--border))" strokeWidth="1.8" strokeLinejoin="round" fill="url(#env-flap)" />
    <path d="M4 20 L74 66 L144 20" stroke="white" strokeWidth="0.6" strokeLinejoin="round" fill="none" opacity="0.08" />
    <path d="M4 102 L50 60" stroke="hsl(var(--border))" strokeWidth="1" opacity="0.5" />
    <path d="M144 102 L98 60" stroke="hsl(var(--border))" strokeWidth="1" opacity="0.5" />
    <circle cx="74" cy="68" r="16" fill="hsl(var(--primary))" />
    <circle cx="74" cy="68" r="16" fill="white" opacity="0.12" />
    <path d="M66 68L71 73L82 62" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="74" cy="68" r="16" stroke="white" strokeWidth="1" opacity="0.25" />
  </svg>
);

// ── Main component ───────────────────────────────────────────────────────────────────────────
const SuccessScreen = ({ email, userName, productName, itemsText, hasDiscount, queued = false, onRestart }: SuccessScreenProps) => {
  const checkScale = useMotionValue(0);
  const checkOpacity = useTransform(checkScale, [0, 1], [0, 1]);
  const { play } = useSound();
  const { t } = useLang();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    animate(checkScale, 1, { type: "spring", stiffness: 200, damping: 15, delay: 0.5 });
    const timer = setTimeout(() => play("success"), 350);
    return () => clearTimeout(timer);
  // Mount-only: the success animation and sound fire once when the screen
  // first appears; checkScale is a stable motion value, play is a stable
  // useSound callback. Re-running on dep changes would replay the chime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steps = [t.success.stepAsk, ...(hasDiscount ? [t.success.stepCode] : [])];

  return (
    // Scrolls inside itself when the screen is short (an iPad mini in landscape): the page is locked
    // against scrolling on the kiosk, so a taller screen used to push "Play again" out of reach.
    <div className="relative flex h-dvh flex-col items-center overflow-y-auto overflow-x-hidden px-6 py-10">

      <SuccessBackground skip={!!reduceMotion} />

      <motion.div
        className="relative z-10 my-auto flex w-full max-w-md flex-col items-center gap-5"
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 20 }}
      >

        {/* ── Envelope + airplanes ── */}
        <div className="relative flex items-center justify-center" style={{ width: 220, height: 180 }}>
          {!reduceMotion && [0, 0.6, 1.2].map((d, i) => (
            <motion.div key={i}
              className="pointer-events-none absolute rounded-2xl border border-primary/50"
              style={{ inset: -8 - i * 12 }}
              animate={{ scale: [1, 1.22, 1.44], opacity: [0.5, 0.15, 0] }}
              transition={{ duration: 2.2, repeat: 3, delay: 1.0 + d, ease: "easeOut" }}
            />
          ))}

          {PLANES.map((cfg, i) => (
            <FlyingAirplane key={i} cfg={cfg} />
          ))}

          <motion.div
            className="relative z-10"
            initial={{ scale: 0, rotate: -12, y: 20 }}
            animate={{ scale: 1, rotate: 0, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.15 }}
            style={{
              filter: "drop-shadow(0 0 28px hsl(217 91% 60% / 0.45)) drop-shadow(0 8px 24px rgba(0,0,0,0.35))",
            }}
          >
            <EnvelopeIcon />
          </motion.div>
        </div>

        {/* ── Title ── */}
        <motion.div className="text-center"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 18, delay: 0.55 }}
        >
          <h2 className="text-3xl font-bold text-foreground leading-tight">
            {queued ? t.success.queuedTitle(userName) : t.success.title(userName)}
          </h2>
          <motion.p
            className="mt-1 text-xl font-semibold text-foreground"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
          >
            {productName}
          </motion.p>
          <motion.p
            className="mt-1.5 text-lg text-muted-foreground"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.85 }}
          >
            {queued ? t.success.queuedOnWay : t.success.productOnWay}
          </motion.p>
        </motion.div>

        {/* ── Email card ── */}
        <motion.div
          className="w-full overflow-hidden rounded-2xl border border-primary/40 bg-card/80 backdrop-blur-sm"
          style={{ boxShadow: "0 0 0 1px hsl(var(--primary)/0.15), 0 4px 24px hsl(var(--primary)/0.12)" }}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 180, damping: 18, delay: 0.75 }}
        >
          <p className="break-all px-4 py-4 text-center text-xl font-bold text-foreground">{email}</p>
        </motion.div>

        {/* ── What to do next: the visitor is still in the store ── */}
        <motion.div className="w-full space-y-3 rounded-2xl border border-border bg-card p-5"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95 }}>
          <ol className="space-y-3">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-3 text-lg leading-snug text-foreground">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-base font-bold text-[#001e60]">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
          <p className="text-base text-muted-foreground">{t.success.inEmail}: {itemsText}</p>
        </motion.div>

        {/* ── Spam note ── */}
        <motion.p className="text-center text-base text-muted-foreground"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.35 }}>
          {queued ? t.success.queuedNote : t.success.spamNote}
        </motion.p>

        {/* ── Restart button — sticky: always on screen ── */}
        <div className="sticky bottom-0 z-20 -mx-6 w-[calc(100%+3rem)] bg-gradient-to-t from-background via-background/90 to-transparent px-6 pb-2 pt-4">
        <motion.button
          onClick={onRestart}
          className="kiosk-cta w-full rounded-2xl px-8 py-5 text-2xl font-bold text-white active:scale-95"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.45 }}
        >
          {t.success.restart}
        </motion.button>
        </div>

        <motion.p className="text-[10px] text-muted-foreground/40 select-none"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }}>
          © {new Date().getFullYear()} Suaipe
        </motion.p>
      </motion.div>
    </div>
  );
};

export default SuccessScreen;
