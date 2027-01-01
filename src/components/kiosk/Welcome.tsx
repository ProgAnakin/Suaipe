import { useFocusTrap } from "@/hooks/useFocusTrap";
import "./welcome.css";
import { useId, useState, useRef, type KeyboardEvent } from "react";
import AdminPinOverlay from "@/components/AdminPinOverlay";
import { PrivacyNotice } from "@/components/PrivacyNotice";
import { getStoreById, getStoredStoreId } from "@/data/stores";
import { useSecretTaps } from "@/hooks/useSecretTaps";
import { SHARED_DEVICE, useWelcomeForm, type UserInfo } from "@/hooks/useWelcomeForm";
import { useLang } from "@/i18n/LanguageContext";
import type { Shown } from "@/lib/productPhoto";
import { Building } from "./Building";
import { Brand, Languages, MainButton, PlaceSign, Stage, Title } from "./parts";
import { Standing } from "./Standing";

interface WelcomeProps {
  onStart: (user: UserInfo) => void;
  settingsLoadFailed: boolean;
  /** at least one product of this store has a discount: only then is a code promised */
  hasDiscount: boolean;
  /** staff closed their panel: the store of this device may have changed */
  onStaffDone: () => void;
  /** one of this store's products: it stands beside the form */
  product?: Shown;
  /** the topics of the questions to come, in their order */
  topics: string[];
}

const LOGO_TAPS = 6;

const Welcome = ({ onStart, settingsLoadFailed, hasDiscount, onStaffDone, product, topics }: WelcomeProps) => {
  const { t } = useLang();
  const id = useId();
  const form = useWelcomeForm(onStart);
  /** START was pressed and something is missing: that thing moves once, every time START is pressed. Decided at the press, not while typing */
  const [asked, setAsked] = useState({ times: 0, missing: "" });
  const ask = () => {
    const missing = [!form.isNomeValid && "nome", !form.isCognomeValid && "cognome", !form.showEmailOk && "email"].filter(Boolean);
    setAsked((a) => ({ times: a.times + 1, missing: missing.join(" ") || (form.consent ? "" : "consent") }));
  };
  const points = (what: string) => (asked.missing.split(" ").includes(what) ? `is-missing-${asked.times % 2}` : "");
  const onKeyDown = (e: KeyboardEvent) => { form.onKeyDown(e); if (e.key === "Enter") ask(); };
  const [showPrivacy, setShowPrivacy] = useState(false);
  const privacyDialog = useRef<HTMLDivElement>(null);
  useFocusTrap(privacyDialog, () => setShowPrivacy(false), showPrivacy);
  const [showStaff, setShowStaff] = useState(false);
  const { onTap, tapsVisible } = useSecretTaps(LOGO_TAPS, () => setShowStaff(true));
  const store = getStoreById(getStoredStoreId() ?? "");

  // Everything the form may have to say has its place kept: START never moves under a finger.
  const emailMessage = form.cooldownHours !== null ? <span role="alert">{t.welcome.cooldownError(form.cooldownHours)}</span>
    : form.completions.length > 0 ? form.completions.map((domain) => (
        // keep the keyboard open and the field focused
        <button key={domain} type="button" className="k-chip" onPointerDown={(e) => e.preventDefault()} onClick={() => form.completeDomain(domain)}>@{domain}</button>
      ))
    : form.showSuggestion ? (
        <>
          <div role="alert"><button type="button" className="k-chip k-chip-wide" onClick={form.acceptSuggestion}>{t.welcome.emailSuggestion} <b>{form.suggestion}</b></button></div>
          {form.showEmailKeep && <span>{t.welcome.emailKeep}</span>}
        </>
      )
    : form.showEmailError ? <span role="alert">{t.welcome.emailError}</span>
    : null;

  return (
    <main className="k-screen k-welcome">
      <Building place="desk" />
      <div className="k-top"><Brand onTap={onTap} taps={tapsVisible} tapsNeeded={LOGO_TAPS} /></div>
      <section className="k-say">
        <Title lines={3}>{hasDiscount ? t.welcome.tagline : t.welcome.taglineNoCode}</Title>
        <p className="k-lead">{t.welcome.subtitle}</p>
      </section>
      {product && <Stage product={product} alt="" />}

      {/* the form is the top card of the deck of questions */}
      <section className="k-form">
        <div className="k-deck" aria-hidden><i /><i /></div>
        <div className="k-two">
          <div className={`k-field ${points("nome")}`}>
            <label htmlFor={`${id}n`}>{t.welcome.firstName}</label>
            <input id={`${id}n`} type="text" placeholder={t.welcome.firstName} value={form.nome} onChange={form.handleNome} onKeyDown={onKeyDown}
              {...SHARED_DEVICE} autoCapitalize="words" enterKeyHint="next" aria-invalid={form.showNomeError} />
            <p className="k-msg">{form.showNomeError && t.welcome.firstNameError}</p>
          </div>
          <div className={`k-field ${points("cognome")}`}>
            <label htmlFor={`${id}c`}>{t.welcome.lastName}</label>
            <input id={`${id}c`} type="text" placeholder={t.welcome.lastName} value={form.cognome} onChange={form.handleCognome} onKeyDown={onKeyDown}
              {...SHARED_DEVICE} autoCapitalize="words" enterKeyHint="next" aria-invalid={form.showCognomeError} />
            <p className="k-msg">{form.showCognomeError && t.welcome.lastNameError}</p>
          </div>
        </div>
        <div className={`k-field ${points("email")}`}>
          <label htmlFor={`${id}e`}>{t.welcome.emailPlaceholder}</label>
          <input id={`${id}e`} type="email" placeholder={t.welcome.emailPlaceholder} value={form.email} onChange={form.handleEmail}
            onFocus={form.handleEmailFocus} onBlur={form.handleEmailBlur} onKeyDown={onKeyDown}
            {...SHARED_DEVICE} autoCapitalize="none" enterKeyHint="go" aria-invalid={form.showEmailError} />
        </div>
        <div className={`k-msg k-msg-email ${form.completions.length > 0 && form.cooldownHours === null ? "is-chips" : ""}`}>{emailMessage ?? <span className="k-note">{hasDiscount ? t.welcome.emailUse : t.welcome.emailUseNoCode}</span>}</div>
        {/* GDPR consent — unticked, and explicit before name and e-mail leave the kiosk */}
        <div className={`k-consent ${points("consent")}`}>
          <label>
            <input type="checkbox" checked={form.consent} onChange={(e) => form.setConsent(e.target.checked)} />
            <span>{t.welcome.consentLabel}</span>
          </label>
          <button type="button" className="k-link" onClick={() => setShowPrivacy(true)}>{t.welcome.consentRead}</button>
        </div>
        <p className="k-msg k-msg-consent" role="alert">{form.showConsentError ? t.welcome.consentRequired : form.showNoStore && t.welcome.noStoreHint}</p>
      </section>

      <div className="k-go">
        <MainButton label={form.checking ? "…" : t.welcome.cta} disabled={form.checking} onClick={() => { ask(); void form.handleStart(); }} />
        <div className="k-ahead" aria-hidden>{topics.map((tag, i) => <i key={i}><Standing tag={tag} place={i} delay={450} /></i>)}</div>
      </div>

      <div className="k-foot">
        <button type="button" className="k-store k-note" onClick={() => setShowStaff(true)}>
          <PlaceSign />
          <span>{store ? store.shortName : t.welcome.noStore}{settingsLoadFailed && <small>{t.welcome.catalogOffline}</small>}</span>
        </button>
        <Languages />
      </div>

      {showStaff && <AdminPinOverlay onClose={() => { setShowStaff(false); onStaffDone(); }} />}
      {showPrivacy && (
        <div className="k-panel-back" onClick={() => setShowPrivacy(false)}>
          <div ref={privacyDialog} role="dialog" aria-modal="true" aria-labelledby="privacy-title" className="k-paper flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl bg-card" onClick={(e) => e.stopPropagation()}>
            <div className="overflow-y-auto p-8 pb-4"><PrivacyNotice /></div>
            <button type="button" className="k-link shrink-0" onClick={() => setShowPrivacy(false)}>{t.welcome.close}</button>
          </div>
        </div>
      )}
    </main>
  );
};

export default Welcome;
