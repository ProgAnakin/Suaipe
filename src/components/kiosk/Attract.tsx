import "./attract.css";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { useReducedMotion } from "framer-motion";
import blue from "@/assets/kiosk/niche-blue.webp";
import coral from "@/assets/kiosk/niche-coral.webp";
import ice from "@/assets/kiosk/niche-ice.webp";
import mint from "@/assets/kiosk/niche-mint.webp";
import sun from "@/assets/kiosk/niche-sun.webp";
import { useFitText } from "@/hooks/useFitText";
import { useGlide } from "@/hooks/useGlide";
import { warmArt } from "./art";
import { useLang } from "@/i18n/LanguageContext";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { CATEGORY_ORDER } from "./categories";
import { Brand, Languages, Title } from "./parts";
import { Topic } from "./Topic";

const CHANGE_EVERY_MS = 3600;

/** The windows of the shop front, in the order their lamps come on. The colour is the wall behind the product. */
const NICHES = [ice, coral, blue, sun, mint];

/** Its own piece, so that the photo that is lit when the visitor taps is the one that travels to the next screen. */
const Photo = ({ product, lit, onLoad, onError }: { product: Shown; lit: boolean; onLoad: (e: SyntheticEvent<HTMLImageElement>) => void; onError: () => void }) => {
  const ref = useRef<HTMLImageElement>(null);
  useGlide(ref, lit ? "product" : "waiting", product.image);
  return <img ref={ref} src={kioskPhoto(product.image)} alt={product.name} draggable={false} onLoad={onLoad} onError={onError} />;
};

/** a finger that taps */
const Finger = () => <svg viewBox="0 0 48 48"><path fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" d="M19 27V11.500a3.500 3.500 0 0 1 7 0V22l9.500 2.300a4 4 0 0 1 3 4.600L37 37a7 7 0 0 1-7 6h-5a8 8 0 0 1-6.300-3.100L11 30a3.300 3.300 0 0 1 5-4.300l3 2.800M12 14a10.500 10.500 0 0 1 21 0" /></svg>;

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
  const bell = useFitText<HTMLSpanElement>(t.splash.tap, 2);
  const still = useReducedMotion();
  const [turn, setTurn] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  /** the shadow on the floor is as wide as the thing that casts it: a bottle's is not a speaker's */
  const castShadow = ({ currentTarget: img }: SyntheticEvent<HTMLImageElement>) =>
    img.parentElement?.style.setProperty("--ratio", `${img.naturalWidth / img.naturalHeight}`);
  const markBroken = (image: string) => setBroken((known) => new Set(known).add(image));

  const shown = products.filter((p) => hasPhoto(p) && !broken.has(p.image));
  const places = shown.length || CATEGORY_ORDER.length;
  const now = shown[turn % places];
  // Fewer products than windows: only the products' windows are lit in turn, topics stand in the others.
  const lamps = Math.min(places, NICHES.length);
  const lit = turn % lamps;
  /** what stands in a window: the thing whose turn comes next there. It changes while the lamp is off, never in the light. */
  const inWindow = (i: number) => {
    const at = shown.length ? shown.length : CATEGORY_ORDER.length;
    if (i >= lamps) return { topic: CATEGORY_ORDER[i] };
    const n = at > lamps ? (turn + ((i - lit + lamps) % lamps)) % at : i;
    return shown.length ? { product: shown[n] } : { topic: CATEGORY_ORDER[n] };
  };

  useEffect(() => {
    if (still || places < 2) return;
    const timer = setInterval(() => setTurn((n) => n + 1), CHANGE_EVERY_MS);
    return () => clearInterval(timer);
  }, [still, places]);

  // `now` is a new object on every render of the page; the picture says whether it is another product.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onShow(now), [now?.image]);

  useEffect(warmArt, []);

  return (
    <main className="k-screen k-attract">
      <div className="k-top"><Brand /></div>
      {/* the shop window after dark: one lamp comes on after the other */}
      <div className="k-front">
        {NICHES.map((wall, i) => {
          const { product, topic } = inWindow(i);
          return (
            <div key={wall} className={`k-niche ${i === lit ? "is-lit" : ""}`} aria-hidden={i !== lit}>
              <img className="k-wall" src={wall} alt="" draggable={false} />
              <div key={product?.image ?? topic} className={`k-item ${product && !isCutOut(product.image) ? "is-framed" : ""}`}>
                {product
                  ? <Photo product={product} lit={i === lit} onLoad={castShadow} onError={() => markBroken(product.image)} />
                  : <Topic tag={topic!} />}
              </div>
              <i className="k-dark" />
            </div>
          );
        })}
      </div>
      <div className="k-say">
        <Title lines={3}>{t.splash.headline}</Title>
        <p className="k-lead">{t.splash.sub}{hasDiscount && <> {t.splash.code}.</>}</p>
      </div>
      <div className="k-foot">
        {/* the bell of the shop: big, round, and it breathes */}
        <button type="button" className="k-bell" onClick={onComplete}><i aria-hidden /><b aria-hidden><Finger /></b><span ref={bell} className="k-label">{t.splash.tap}</span></button>
        <Languages />
      </div>
    </main>
  );
};

export default Attract;
