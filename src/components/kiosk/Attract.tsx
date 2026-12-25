import "./attract.css";
import { useEffect, useState, type SyntheticEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "framer-motion";
import podium from "@/assets/kiosk/podium.webp";
import { useLang } from "@/i18n/LanguageContext";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { CATEGORY_ORDER } from "./categories";
import { Brand, Languages, MainButton, Sculpture, Title } from "./parts";
import { Topic } from "./Topic";

const CHANGE_EVERY_MS = 6000;

/** The S and the podium stay: the product leaves to the left, the next one comes forward from behind the S. */
const ARRIVE = { x: "30%", scale: 0.8, opacity: 0 };
const STAND: TargetAndTransition = { x: "0%", scale: 1, opacity: 1, transition: { duration: 0.75, delay: 0.18, ease: [0.16, 1, 0.3, 1], opacity: { duration: 0.3, delay: 0.18 } } };
const LEAVE: TargetAndTransition = { x: "-26%", scale: 0.94, opacity: 0, transition: { duration: 0.34, ease: [0.5, 0, 0.9, 0.5] } };

interface AttractProps {
  onComplete: () => void;
  /** at least one product of this store has a discount: only then is a code promised */
  hasDiscount: boolean;
  /** this store's active products. Empty = not known yet: the topics are shown, never a demonstration product */
  products: Shown[];
}

const Attract = ({ onComplete, hasDiscount, products }: AttractProps) => {
  const { t } = useLang();
  const still = useReducedMotion();
  const [turn, setTurn] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  /** the shadow on the podium is as wide as the thing that casts it: a bottle's is not a speaker's */
  const castShadow = ({ currentTarget: img }: SyntheticEvent<HTMLImageElement>) =>
    img.parentElement?.style.setProperty("--ratio", `${img.naturalWidth / img.naturalHeight}`);
  const markBroken = (image: string) => setBroken((known) => new Set(known).add(image));

  const shown = products.filter((p) => hasPhoto(p) && !broken.has(p.image));
  const places = shown.length || CATEGORY_ORDER.length;
  const now = shown[turn % places];
  const topic = CATEGORY_ORDER[turn % CATEGORY_ORDER.length];
  const next = shown[(turn + 1) % places]?.image;

  useEffect(() => {
    if (still || places < 2) return;
    const timer = setInterval(() => setTurn((n) => n + 1), CHANGE_EVERY_MS);
    return () => clearInterval(timer);
  }, [still, places]);

  // The next product is fetched while this one stands there: it arrives whole, and a photo that does not load never gets its turn.
  useEffect(() => {
    if (!next) return;
    const photo = new Image();
    photo.onerror = () => markBroken(next);
    photo.src = kioskPhoto(next);
    return () => { photo.onerror = null; };
  }, [next]);

  return (
    <main className="k-screen k-attract">
      <Sculpture />
      {/* light passes over the glass each time a product arrives */}
      {!still && <div key={turn} className="k-glint" aria-hidden><i /></div>}
      <div className="k-top"><Brand /></div>
      <div className="k-say">
        <Title lines={3}>{t.splash.headline}</Title>
        <p className="k-lead">{t.splash.sub}{hasDiscount && <> {t.splash.code}.</>}</p>
      </div>
      <div className="k-stage">
        <img className="k-podium" src={podium} alt="" aria-hidden draggable={false} />
        <div className="k-turn">
          <AnimatePresence>
            <motion.div key={now?.image ?? topic} className={`k-product ${now && !isCutOut(now.image) ? "is-framed" : ""}`}
              initial={still ? false : ARRIVE} animate={STAND} exit={still ? { opacity: 0 } : LEAVE}>
              {now
                ? <img src={kioskPhoto(now.image)} alt={now.name} draggable={false} onLoad={castShadow} onError={() => markBroken(now.image)} />
                : <Topic tag={topic} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <div className="k-foot">
        <MainButton label={t.splash.tap} onClick={onComplete} />
        <Languages />
      </div>
    </main>
  );
};

export default Attract;
