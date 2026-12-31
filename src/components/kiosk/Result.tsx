import "./result.css";
import type { Product } from "@/data/products";
import { useFitText } from "@/hooks/useFitText";
import { useResultActions } from "@/hooks/useResultActions";
import { useWholeLines } from "@/hooks/useWholeLines";
import { useLang } from "@/i18n/LanguageContext";
import { splitPrice, splitProductName } from "@/lib/productText";
import { Address, Brand, MainButton, Meeting, Room, Stage, Title } from "./parts";
import { StaffPin } from "./StaffPin";
import { Topic } from "./Topic";

interface ResultProps {
  product: Product;
  /** the percent this store gives with the code; 0 = none, and then no code is mentioned */
  discount: number;
  /** what the e-mail really carries, already in the visitor's language */
  itemsText: string;
  /** the product's topics the visitor said yes to */
  reasons: string[];
  userName: string;
  userEmail: string;
  onClaim: () => void;
  onChangeEmail: (email: string) => void;
  claiming: boolean;
  claimError: boolean;
}

/** The showroom has room for one thought: the first sentence of the catalogue's description, whole. */
const firstSentence = (text: string) => /^.{20,}?[.!?](?=\s)/s.exec(text.trim())?.[0] ?? text;

const Result = ({ product, discount, itemsText, reasons, userName, userEmail, onClaim, onChangeEmail, claiming, claimError }: ResultProps) => {
  const { t } = useLang();
  const a = useResultActions({ userEmail, claiming, onClaim, onChangeEmail });
  const { title, kind } = splitProductName(product.name);
  const price = splitPrice(product.price);
  const priceFit = useFitText<HTMLParagraphElement>(product.price, 1);
  // one row, whatever the language: the letters shrink before a topic drops to a second line
  const chips = useFitText<HTMLUListElement>(reasons.map((tag) => t.categories[tag] ?? tag).join(), 9);
  const description = useWholeLines<HTMLSpanElement>(product.description, 5);
  const cta = discount > 0 ? t.result.cta : t.result.ctaNoDiscount;
  const get = useFitText<HTMLSpanElement>(cta, 1);
  const refusal = a.invalidEmail ? t.changeEmail.emailInvalid : claimError ? t.changeEmail.connectionError : null;

  return (
    <main className="k-screen k-result">
      {/* the two halves of the logo meet (0.5 s); the light they give opens the door, and the match stands in it */}
      <Room name="door"><Stage product={product} alt={product.name} delay={430} /></Room>
      <Meeting />
      <div className="k-top"><Brand /></div>
      <div className="k-copy">
        <section className="k-offer">
          <p className="k-lead">{t.result.forYou(userName)}</p>
          <Title lines={window.innerWidth > window.innerHeight ? 2 : 3}>{title}</Title>
          <div className="k-about">{kind && <b>{kind}</b>}<span ref={description}>{firstSentence(product.description)}</span></div>
          <p ref={priceFit} className="k-price k-num">{price.main}{price.cents && <sup>{price.cents}</sup>}</p>
        </section>

        {/* a refusal takes the place of the reasons, right above the button: nothing moves under the visitor's finger */}
        <div className={`k-why ${refusal ? "is-hidden" : ""}`}>
          {reasons.length > 0 ? (
            <>
              <p className="k-note">{t.result.because}</p>
              <ul ref={chips}>{reasons.slice(0, 3).map((tag) => <li key={tag} className="k-chip"><Topic tag={tag} />{t.categories[tag] ?? tag}</li>)}</ul>
            </>
          ) : <p className="k-none">{t.result.noneMatched}</p>}
        </div>
        {refusal && <p className="k-refusal k-msg" role="alert">{refusal}</p>}

        {/* the button is what it gives: a coupon to tear off */}
        <button type="button" className={`k-coupon ${discount > 0 ? "" : "is-plain"}`} aria-label={cta} aria-describedby={discount > 0 ? "k-off" : undefined} aria-busy={claiming} disabled={claiming} onClick={a.claim}>
          {discount > 0 && <b className="k-off k-num">−{discount}%</b>}
          <span className="k-get"><span ref={get} className="k-label">{claiming ? "…" : cta}</span>{discount > 0 && <small id="k-off"><span className="sr-only">−{discount}% </span>{t.result.withCode}</small>}</span>
        </button>
        <div className="k-sends">
          {/* five taps on the address, then the PIN: staff can correct it */}
          <p className="k-note" onClick={a.onEmailTap}>{t.result.sendsTo(itemsText)} <Address>{userEmail}</Address></p>
          <p className="k-note">{t.result.wrongEmail}</p>
        </div>
      </div>

      {a.correcting && !a.pinVerified && (
        <StaffPin title={t.changeEmail.accessTitle} subtitle={t.changeEmail.pinPrompt} cancelLabel={t.changeEmail.cancel} onValid={a.onPinValid} onCancel={a.closeCorrection} />
      )}
      {a.correcting && a.pinVerified && (
        <div className="k-panel-back" onClick={a.closeCorrection}>
          <div role="dialog" aria-modal="true" aria-label={t.changeEmail.editTitle} className="k-paper w-full max-w-xl rounded-3xl bg-card p-8" onClick={(e) => e.stopPropagation()}>
            <h2 className="k-title text-4xl">{t.changeEmail.editTitle}</h2>
            <p className="k-note mt-4">{t.changeEmail.currentEmail} <b className="break-all">{userEmail}</b></p>
            <div className="k-field mt-4">
              <input type="email" autoFocus autoComplete="off" autoCapitalize="none" value={a.newEmail} aria-label={t.changeEmail.editTitle} aria-invalid={a.newEmailInvalid}
                onChange={(e) => a.setNewEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && a.saveEmail()} />
              <p className="k-msg" role="alert">{a.newEmailInvalid && t.changeEmail.emailInvalid}</p>
            </div>
            <MainButton label={t.changeEmail.save} onClick={a.saveEmail} />
            <button type="button" className="k-link mx-auto mt-3 block" onClick={a.closeCorrection}>{t.changeEmail.cancel}</button>
          </div>
        </div>
      )}
    </main>
  );
};

export default Result;
