import "./result.css";
import type { Product } from "@/data/products";
import { useRef } from "react";
import { useFitText } from "@/hooks/useFitText";
import { useGlide } from "@/hooks/useGlide";
import { useResultActions } from "@/hooks/useResultActions";
import { useWholeLines } from "@/hooks/useWholeLines";
import { useLang } from "@/i18n/LanguageContext";
import { splitPrice, splitProductName } from "@/lib/productText";
import { Address, Brand, MainButton, Stage, Title } from "./parts";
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

/** The reason comes from the step where the visitor said yes to it. */
const Reason = ({ tag, place, children }: { tag: string; place: number; children: string }) => {
  const icon = useRef<HTMLSpanElement>(null);
  useGlide(icon, `topic-${tag}`, "", () => icon.current?.animate([{ opacity: 0, transform: "scale(.6)" }, {}], { duration: 400, delay: 400, fill: "backwards", easing: "ease-out" }),
    { delay: place * 90, duration: 620 }); // one after the other: where their ways cross they do not meet
  return <li className="k-chip"><span ref={icon} className="k-from"><Topic tag={tag} /></span><span className="k-word">{children}</span></li>;
};

/** What the code is worth. On the next screen it goes into the envelope. */
const Percent = ({ children }: { children: string }) => {
  const ref = useRef<HTMLElement>(null);
  useGlide(ref, "code");
  return <b ref={ref} className="k-num">{children}</b>;
};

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
  // "with the code, | for 24 hours": two short lines, broken where the sentence breathes
  const comma = t.result.withCode.indexOf(", ") + 1;
  const [condition, term] = comma ? [t.result.withCode.slice(0, comma + 1), t.result.withCode.slice(comma + 1)] : [t.result.withCode, ""];
  const refusal = a.invalidEmail ? t.changeEmail.emailInvalid : claimError ? t.changeEmail.connectionError : null;

  return (
    <main className="k-screen k-result">
      {/* the words first, then the match comes down */}
      <Stage product={product} alt={product.name} delay={300} place="match" around={reasons} />
      <div className="k-top"><Brand /></div>
      <div className="k-copy">
        <section className="k-offer">
          <p className="k-lead">{t.result.forYou(userName)}</p>
          <Title lines={window.innerWidth > window.innerHeight ? 2 : 3}>{title}</Title>
          <div className="k-about">{kind && <b>{kind}</b>}<span ref={description}>{firstSentence(product.description)}</span></div>
          <div className="k-cost">
            <p ref={priceFit} className="k-price k-num">{price.main}{price.cents && <sup>{price.cents}</sup>}</p>
            {discount > 0 && <p className="k-off"><Percent>{`−${discount}%`}</Percent><span>{condition}{term && <br />}{term}</span></p>}
          </div>
        </section>

        {/* a refusal takes the place of the reasons, right above the button: nothing moves under the visitor's finger */}
        <div className={`k-why ${refusal ? "is-hidden" : ""}`}>
          {reasons.length > 0 ? (
            <>
              <p className="k-note">{t.result.because}</p>
              <ul ref={chips}>{reasons.slice(0, 3).map((tag, i) => <Reason key={tag} tag={tag} place={i}>{t.categories[tag] ?? tag}</Reason>)}</ul>
            </>
          ) : <p className="k-none">{t.result.noneMatched}</p>}
        </div>
        {refusal && <p className="k-refusal k-msg" role="alert">{refusal}</p>}

        <MainButton label={claiming ? "…" : cta} aria-label={cta} aria-busy={claiming} disabled={claiming} onClick={a.claim} />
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
