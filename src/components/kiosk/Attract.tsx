import "./attract.css";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "framer-motion";
import { useGlide } from "@/hooks/useGlide";
import { warmArt } from "./art";
import { useLang } from "@/i18n/LanguageContext";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { CATEGORY_ORDER } from "./categories";
import { Brand, Languages, MainButton, Podium, Sculpture, Title } from "./parts";
import { Topic } from "./Topic";

const CHANGE_EVERY_MS = 6000;

/** The S opens, the next product comes out from between its halves and lands on the podium, the S closes behind it. */
const arrive = () => {
  const { innerWidth: w, innerHeight: h } = window;
  return { x: w > h ? "10%" : w < 600 ? "14%" : "52%", y: "-68%", scale: 0.36, opacity: 0 }; // the middle of the S, seen from the podium
};
const STAND: TargetAndTransition = {
  x: "0%", y: "0%", scale: 1, opacity: 1,
  transition: { delay: 0.42, duration: 0.9, ease: [0.2, 0.9, 0.25, 1], y: { delay: 0.42, duration: 0.9, ease: [0.55, -0.35, 0.3, 1] }, opacity: { delay: 0.42, duration: 0.18 } },
};
const LEAVE: TargetAndTransition = { x: "-30%", y: "0%", scale: 0.92, opacity: 0, transition: { duration: 0.36, ease: [0.5, 0, 0.9, 0.5] } };

/** Its own piece, so that the photo that is up when the visitor taps is the one that travels to the next screen. */
const Photo = ({ product, onLoad, onError }: { product: Shown; onLoad: (e: SyntheticEvent<HTMLImageElement>) => void; onError: () => void }) => {
  const ref = useRef<HTMLImageElement>(null);
  useGlide(ref, "product", product.image);
  return <img ref={ref} src={kioskPhoto(product.image)} alt={product.name} draggable={false} onLoad={onLoad} onError={onError} />;
};

interface AttractProps {
  onComplete: () => void;
  /** at least one product of this store has a discount: only then is a code promised */
  hasDiscount: boolean;
  /** this store's active products. Empty = not known yet: the topics are shown, never a demonstration product */
  products: Shown[];
  /** the product that is up: it goes along to the next screen */
  onShow: (product: Shown | undefined) => void;
}

const Attract = ({ onComplete, hasDiscount, products, onShow }: AttractProps) => {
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

  // `now` is a new object on every render of the page; the picture says whether it is another product.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onShow(now), [now?.image]);

  useEffect(warmArt, []);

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
      <Sculpture beat={turn + 1} />
      <div className="k-top"><Brand /></div>
      <div className="k-say">
        <Title lines={3}>{t.splash.headline}</Title>
        <p className="k-lead">{t.splash.sub}{hasDiscount && <> {t.splash.code}.</>}</p>
      </div>
      <div className="k-stage">
        <Podium />
        <div className="k-turn">
          <AnimatePresence>
            <motion.div key={now?.image ?? topic} className={`k-product ${now && !isCutOut(now.image) ? "is-framed" : ""}`}
              initial={still ? false : arrive()} animate={STAND} exit={still ? { opacity: 0 } : LEAVE}>
              {now
                ? <Photo product={now} onLoad={castShadow} onError={() => markBroken(now.image)} />
                : <Topic tag={topic} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <div className="k-foot">
        <MainButton label={t.splash.tap} sheen={still ? undefined : turn} onClick={onComplete} />
        <Languages />
      </div>
    </main>
  );
};

export default Attract;
