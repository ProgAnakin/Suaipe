import "./success.css";
import { useEffect, useRef } from "react";
import type { Product } from "@/data/products";
import mail from "@/assets/kiosk/mail.webp";
import { useGlide } from "@/hooks/useGlide";
import { useSound } from "@/hooks/useSound";
import { useLang } from "@/i18n/LanguageContext";
import type { EmailItem } from "@/lib/offer";
import { splitProductName } from "@/lib/productText";
import { Address, Brand, MainButton, Stage, Title } from "./parts";
import { Standing } from "./Standing";

/** The code the visitor asked for goes from the price into the envelope. Only to be seen: the words beside it say the same. */
const Code = ({ percent }: { percent: number }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useGlide(ref, "code", "", undefined, { delay: 100, duration: 700 });
  return <span ref={ref} className="k-code" aria-hidden><b className="k-num">−{percent}%</b></span>;
};

interface SuccessProps {
  email: string;
  userName: string;
  product: Product;
  /** what the e-mail really carries */
  items: EmailItem[];
  /** the product's topics the visitor said yes to */
  reasons: string[];
  /** kept on this device, not delivered yet: the e-mail leaves when the connection is back */
  queued: boolean;
  /** the percent the code is worth; 0 = none */
  discount: number;
  onRestart: () => void;
}

const Success = ({ email, userName, product, items, reasons, queued, discount, onRestart }: SuccessProps) => {
  const { t } = useLang();
  const { play } = useSound();
  useEffect(() => {
    const timer = setTimeout(() => play("success"), 350);
    return () => clearTimeout(timer);
  // Mount-only: `play` is a stable useSound callback; re-running would replay the chime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const steps = [t.success.stepAsk, ...(items.includes("code") ? [t.success.stepCode] : [])];

  return (
    <main className={`k-screen k-success ${queued ? "is-queued" : ""}`}>
      {/* the visitor leaves with two things: the e-mail and the product to go and touch */}
      <div className="k-hand">
        <Stage product={product} alt="" place="door" />
        <div className="k-mail">{discount > 0 && !queued && <Code percent={discount} />}<img src={mail} alt="" aria-hidden draggable={false} /></div>
      </div>
      <div className="k-top"><Brand /></div>
      <div className="k-copy">
        <section className="k-told">
          <Title lines={2}>{queued ? t.success.queuedTitle(userName) : t.success.title(userName)}</Title>
          <p className="k-lead">{queued ? t.success.queuedOnWay : t.success.productOnWay} <Address>{email}</Address></p>
          <p className="k-inside"><span>{t.success.inEmail}</span> <b>{items.map((item) => t.result.items[item]).join(", ")}</b></p>
          <div className="k-settled">{reasons.slice(0, 3).map((tag, i) => <Standing key={tag} tag={tag} place={i} delay={900} />)}</div>
        </section>
        <div className="k-next">
          {/* the name to ask for: the first step is said to a person */}
          <h2 className="k-title">{splitProductName(product.name).title}</h2>
          <ol>{steps.map((step, i) => <li key={step}><b aria-hidden className="k-num">{i + 1}</b><span>{step}</span></li>)}</ol>
        </div>
        <MainButton label={t.success.restart} onClick={onRestart} />
        <p className="k-note k-hint">{queued ? t.success.queuedNote : t.success.spamNote}</p>
      </div>
    </main>
  );
};

export default Success;
