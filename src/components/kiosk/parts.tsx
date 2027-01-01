import { Fragment, useEffect, useRef, useState, type ButtonHTMLAttributes, type RefObject } from "react";
import podium from "@/assets/kiosk/podium.webp";
import logo from "@/assets/suaipe-mark.webp";
import { useFitText } from "@/hooks/useFitText";
import { useGlide } from "@/hooks/useGlide";
import { useLang } from "@/i18n/LanguageContext";
import { LANGUAGES } from "@/i18n/translations";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { Building } from "./Building";
import { land } from "./land";
import { Standing } from "./Standing";
import { Topic } from "./Topic";

export { Sculpture } from "./Sculpture";

/** The sign of the store. */
export const PlaceSign = () => <svg aria-hidden viewBox="0 0 48 48"><path fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" d="M24 44S8 30 8 19a16 16 0 0 1 32 0c0 11-16 25-16 25Z" /></svg>;

/** A headline that always fits (see useFitText). */
export const Title = ({ children, lines = 2 }: { children: string; lines?: number }) => {
  const ref = useFitText<HTMLHeadingElement>(children, lines);
  return <h1 ref={ref} className="k-title">{children}</h1>;
};

/** An address on one line for as long as it is readable; where it must break, it breaks before the "@". */
export const Address = ({ children }: { children: string }) => {
  const ref = useFitText<HTMLElement>(children, 1);
  return <strong ref={ref} className="k-address">{children.split(/(?=@)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</strong>;
};

interface MainButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  /** nobody is touching: each new value lets the button go down by itself and send its own outline out, to say that it can be pressed */
  ask?: number;
}

/** The one main action of a screen: a glass bar cut at the logo's angle. */
export const MainButton = ({ label, ask, ...props }: MainButtonProps) => {
  const ref = useFitText<HTMLSpanElement>(label, 1);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ask === undefined) return;
    // not `transform`, so that a real press (:active) still shows; not a scale, which opens hairlines between the plate's slices
    const dip = button.current?.animate?.([{ translate: "0 0", easing: "ease-in" }, { translate: "0 4px", offset: 0.32, easing: "ease-out" }, { translate: "0 0" }], { delay: 1500, duration: 500 });
    return () => dip?.cancel();
  }, [ask]);
  return (
    <button ref={button} type="button" {...props} className="k-cta">
      {ask !== undefined && <i key={ask} className="k-echo" aria-hidden />}
      <span ref={ref} className="k-label">{label}</span>
    </button>
  );
};

/** The logo. Staff tap it six times: from the third on, dots tell them it counts. */
export const Brand = ({ onTap, taps = 0, tapsNeeded = 6 }: { onTap?: () => void; taps?: number; tapsNeeded?: number }) => (
  <div className="k-brand k-title" onClick={onTap}>
    <img src={logo} alt="Suaipe" draggable={false} />
    {taps > 0 && <span className="k-taps">{Array.from({ length: tapsNeeded }, (_, i) => <i key={i} className={i < taps ? "is-in" : ""} />)}</span>}
  </div>
);

export const Languages = () => {
  const { t, lang, setLang } = useLang();
  return (
    <div className="k-langs" role="group" aria-label={t.splash.chooseLang}>
      {LANGUAGES.map(({ code, label, name }) => (
        <button key={code} type="button" lang={code} aria-label={name} aria-pressed={lang === code} onClick={() => setLang(code)}>
          <span className="k-long">{name}</span><span className="k-short">{label}</span>
        </button>
      ))}
    </div>
  );
};

export const Podium = ({ stand }: { stand?: RefObject<HTMLImageElement> }) => {
  const own = useRef<HTMLImageElement>(null);
  const ref = stand ?? own;
  useGlide(ref, "podium");
  return <img ref={ref} className="k-podium" src={podium} alt="" aria-hidden draggable={false} />;
};

/** The product on its podium. A missing or broken photo becomes the object of its first topic — never a hole. */
export const Stage = ({ product, alt, place, around = [], delay = 100 }: {
  product: Shown; alt: string;
  /** the corner of the building it stands in; on the match the podium answers with a ring of light */
  place?: "match" | "door";
  /** topics that stand beside it */
  around?: string[];
  /** ms before a product that was not here yet comes down */
  delay?: number;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const stand = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const ok = hasPhoto(product) && broken !== product.image;
  useGlide(photo, "product", product.image, () => land(box.current, stand.current, delay));
  return (
    <div className="k-stage">
      {place && <Building place={place} />}
      <Podium stand={stand} />
      {place === "match" && <svg className="k-chosen" viewBox="0 0 1320 434" aria-hidden><ellipse cx="620" cy="70" rx="520" ry="50" /></svg>}
      <div ref={box} className={`k-product ${ok && !isCutOut(product.image) ? "is-framed" : ""}`}>
        {ok
          ? <img ref={photo} src={kioskPhoto(product.image)} alt={alt} draggable={false} onError={() => setBroken(product.image)} />
          : <Topic tag={product.tags[0] ?? ""} />}
      </div>
      {around.slice(0, 3).map((tag, i) => <Standing key={tag} tag={tag} place={i} delay={850} />)}
    </div>
  );
};
