import "./attract.css";
import { useEffect, useRef, useState, type RefObject, type SyntheticEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "framer-motion";
import { useGlide } from "@/hooks/useGlide";
import { warmArt } from "./art";
import { useLang } from "@/i18n/LanguageContext";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { Building } from "./Building";
import { CATEGORY_ORDER } from "./categories";
import { land } from "./land";
import { Brand, Languages, MainButton, Podium, Title } from "./parts";
import { Standing } from "./Standing";
import { Topic } from "./Topic";

const CHANGE_EVERY_MS = 6000;

/** The first product lands at once, the next ones after the last one has left. */
const LANDS_MS = 60, NEXT_LANDS_MS = 380;
const LEAVE: TargetAndTransition = { x: "-30%", y: "0%", scale: 0.92, opacity: 0, transition: { duration: 0.36, ease: [0.5, 0, 0.9, 0.5] } };

/** What stands on the floor goes the same way at the same moment, a little further: it is nearer. */
const NEAR_LEAVES: TargetAndTransition = { x: "-9vw", opacity: 0, transition: { duration: 0.3, ease: [0.5, 0, 0.9, 0.5] } };

/** Its own piece, so that the photo that is up when the visitor taps is the one that travels to the next screen. It lands like the match does. */
const Photo = ({ product, stand, delay, onLoad, onError }: { product: Shown; stand: RefObject<HTMLImageElement>; delay: number; onLoad: (e: SyntheticEvent<HTMLImageElement>) => void; onError: () => void }) => {
  const ref = useRef<HTMLImageElement>(null);
  useGlide(ref, "product", product.image, () => land(ref.current?.parentElement ?? null, stand.current, delay));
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
  const stand = useRef<HTMLImageElement>(null);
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
  /** what else the product that is up is for stands beside it; without a product the podium carries a topic already */
  const others = now?.tags.slice(1) ?? [];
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

  // no photo to show: the topic's object comes down in the same way
  const turning = useRef<HTMLDivElement>(null);
  const hasNow = !!now;
  useEffect(() => {
    if (!hasNow && !still) land(turning.current?.lastElementChild as HTMLElement | null, stand.current, NEXT_LANDS_MS);
  }, [hasNow, topic, still]);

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
      <div className="k-top"><Brand /></div>
      <div className="k-say">
        <Title lines={3}>{t.splash.headline}</Title>
        <p className="k-lead">{t.splash.sub}{hasDiscount && <> {t.splash.code}.</>}</p>
      </div>
      <div className="k-stage">
        <Building place="window" />
        <Podium stand={stand} />
        <div ref={turning} className="k-turn">
          <AnimatePresence>
            <motion.div key={now?.image ?? topic} className={`k-product ${now && !isCutOut(now.image) ? "is-framed" : ""}`}
              exit={still ? { opacity: 0 } : LEAVE}>
              {now
                ? <Photo product={now} stand={stand} delay={turn ? NEXT_LANDS_MS : LANDS_MS} onLoad={castShadow} onError={() => markBroken(now.image)} />
                : <Topic tag={topic} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence>
          <motion.div key={now?.image ?? topic} className="k-near" exit={still ? { opacity: 0 } : NEAR_LEAVES}>
            {others.slice(0, 2).map((tag, i) => <Standing key={tag} tag={tag} place={i} delay={1000} />)}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="k-foot">
        <MainButton label={t.splash.tap} ask={still ? undefined : turn} onClick={onComplete} />
        <Languages />
      </div>
    </main>
  );
};

export default Attract;
