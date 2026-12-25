import { Fragment, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import podium from "@/assets/kiosk/podium.webp";
import sculpture from "@/assets/kiosk/sculpture.webp";
import logo from "@/assets/suaipe-mark.webp";
import { useFitText } from "@/hooks/useFitText";
import { useLang } from "@/i18n/LanguageContext";
import { LANGUAGES } from "@/i18n/translations";
import { hasPhoto, isCutOut, kioskPhoto, type Shown } from "@/lib/productPhoto";
import { Topic } from "./Topic";

/** The signs that are not topics: yes, no, the store. */
const SIGNS = {
  yes: <path fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" d="M7 26l12 12L41 11" />,
  no: <path fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" d="M10 10l28 28M38 10L10 38" />,
  place: <path fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" d="M24 44S8 30 8 19a16 16 0 0 1 32 0c0 11-16 25-16 25Z" />,
};
export const Sign = ({ name }: { name: keyof typeof SIGNS }) => <svg aria-hidden viewBox="0 0 48 48">{SIGNS[name]}</svg>;

/** A headline that always fits (see useFitText). */
export const Title = ({ children, lines = 2, className = "" }: { children: string; lines?: number; className?: string }) => {
  const ref = useFitText<HTMLHeadingElement>(children, lines);
  return <h1 ref={ref} className={`k-title ${className}`}>{children}</h1>;
};

/** An address on one line for as long as it is readable; where it must break, it breaks before the "@". */
export const Address = ({ children }: { children: string }) => {
  const ref = useFitText<HTMLElement>(children, 1);
  return <strong ref={ref} className="k-address">{children.split(/(?=@)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</strong>;
};

interface MainButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { label: string; icon?: ReactNode }

/** The one main action of a screen: a glass bar cut at the logo's angle. */
export const MainButton = ({ label, icon, ...props }: MainButtonProps) => {
  const ref = useFitText<HTMLSpanElement>(label, 1);
  return (
    <button type="button" {...props} className="k-cta">
      {icon}
      <span ref={ref} className="k-label">{label}</span>
    </button>
  );
};

/** Logo, and the name beside it where there is room. Staff tap it six times: from the third on, dots tell them it counts. */
export const Brand = ({ wordmark = false, onTap, taps = 0, tapsNeeded = 6 }: { wordmark?: boolean; onTap?: () => void; taps?: number; tapsNeeded?: number }) => (
  <div className="k-brand k-title" onClick={onTap}>
    <img src={logo} alt="Suaipe" draggable={false} />
    {wordmark && <span aria-hidden>SUAIPE</span>}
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

/** The logo as a glass sculpture, part of the showroom. Each screen places it (.k-sculpture). */
export const Sculpture = () => <img className="k-sculpture" src={sculpture} alt="" aria-hidden draggable={false} />;

/** The product on its podium. A missing or broken photo becomes the object of its first topic — never a hole. */
export const Stage = ({ product, alt }: { product: Shown; alt: string }) => {
  const [broken, setBroken] = useState<string | null>(null);
  const ok = hasPhoto(product) && broken !== product.image;
  return (
    <div className="k-stage">
      <img className="k-podium" src={podium} alt="" aria-hidden draggable={false} />
      <div className={`k-product ${ok && !isCutOut(product.image) ? "is-framed" : ""}`}>
        {ok
          ? <img src={kioskPhoto(product.image)} alt={alt} draggable={false} onError={() => setBroken(product.image)} />
          : <Topic tag={product.tags[0] ?? ""} />}
      </div>
    </div>
  );
};
