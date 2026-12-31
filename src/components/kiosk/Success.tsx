import "./success.css";
import { useEffect, useState } from "react";
import type { Product } from "@/data/products";
import { useSound } from "@/hooks/useSound";
import { useLang } from "@/i18n/LanguageContext";
import type { EmailItem } from "@/lib/offer";
import { hasPhoto, isCutOut, kioskPhoto } from "@/lib/productPhoto";
import { splitProductName } from "@/lib/productText";
import { Address, Brand, Room, Title } from "./parts";
import { Topic } from "./Topic";

interface SuccessProps {
  email: string;
  userName: string;
  product: Product;
  /** what the e-mail really carries */
  items: EmailItem[];
  /** kept on this device, not delivered yet: the e-mail leaves when the connection is back */
  queued: boolean;
  onRestart: () => void;
}

const Success = ({ email, userName, product, items, queued, onRestart }: SuccessProps) => {
  const { t } = useLang();
  const { play } = useSound();
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => play("success"), 350);
    return () => clearTimeout(timer);
  // Mount-only: `play` is a stable useSound callback; re-running would replay the chime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const steps = [t.success.stepAsk, ...(items.includes("code") ? [t.success.stepCode] : [])];

  const photo = hasPhoto(product) && !broken;

  return (
    <main className={`k-screen k-success ${queued ? "is-queued" : ""}`}>
      {/* the shop's counter: out of its slot comes the ticket to walk away with */}
      <Room name="counter">
        <div className="k-slot">
          <div className="k-ticket">
            <div className={`k-item ${photo && !isCutOut(product.image) ? "is-framed" : ""}`}>
              {photo ? <img src={kioskPhoto(product.image)} alt="" draggable={false} onError={() => setBroken(true)} /> : <Topic tag={product.tags[0] ?? ""} />}
            </div>
            <div className="k-next">
              {/* the name to ask for: the first step is said to a person */}
              <h2 className="k-title">{splitProductName(product.name).title}</h2>
              <ol>{steps.map((step, i) => <li key={step}><b aria-hidden className="k-num">{i + 1}</b><span>{step}</span></li>)}</ol>
              <p className="k-inside"><span>{t.success.inEmail}</span> <b>{items.map((item) => t.result.items[item]).join(", ")}</b></p>
            </div>
          </div>
        </div>
      </Room>
      <div className="k-top"><Brand /></div>
      <section className="k-told">
        <Title lines={2}>{queued ? t.success.queuedTitle(userName) : t.success.title(userName)}</Title>
        <p className="k-lead">{queued ? t.success.queuedOnWay : t.success.productOnWay} <Address>{email}</Address></p>
        <p className="k-note k-hint">{queued ? t.success.queuedNote : t.success.spamNote}</p>
      </section>
      <div className="k-foot"><button type="button" className="k-again" onClick={onRestart}>{t.success.restart}</button></div>
    </main>
  );
};

export default Success;
