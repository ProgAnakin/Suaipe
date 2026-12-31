import { useState, useCallback, useRef } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Clock, MapPin } from "lucide-react";
import DiscoveryBackground from "./DiscoveryBackground";
import AdminPinOverlay from "./AdminPinOverlay";
import { PrivacyNotice } from "./PrivacyNotice";
import { SuaipeLogo } from "./SuaipeLogo";
import { useLang } from "@/i18n/LanguageContext";
import { LANGUAGES } from "@/i18n/translations";
import { getStoredStoreId, getStoreById } from "@/data/stores";
import { useSecretTaps } from "@/hooks/useSecretTaps";
import { SHARED_DEVICE, useWelcomeForm, type UserInfo } from "@/hooks/useWelcomeForm";

interface WelcomeScreenProps {
  onStart: (user: UserInfo) => void;
  settingsLoadFailed?: boolean;
  /** staff closed their panel: the store of this device may have changed */
  onStaffDone?: () => void;
}

// ─── Language Selector ───────────────────────────────────────────────────────────────────────
const LanguageSelector = () => {
  const { lang, setLang } = useLang();
  return (
    <div className="flex items-center gap-1.5">
      {LANGUAGES.map(({ code, flag, label }) => (
        <button
          key={code}
          onClick={() => setLang(code)}
          className={`flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-full px-3 text-base font-semibold transition-all ${
            lang === code
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card/80 text-muted-foreground border border-border/60 hover:bg-card"
          }`}
        >
          <span className="phone:hidden">{flag}</span>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
};

// ─── Welcome Form ───────────────────────────────────────────────────────────────────────────
const WelcomeForm = ({ onStart }: { onStart: (user: UserInfo) => void }) => {
  const { t } = useLang();
  const privacyDialog = useRef<HTMLDivElement>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false); // the same notice rendered at /privacy
  useFocusTrap(privacyDialog, () => setShowPrivacyModal(false), showPrivacyModal);
  const {
    nome, cognome, email, consent, setConsent, checking, cooldownHours, suggestion, completions,
    handleNome, handleCognome, handleEmail, handleEmailBlur, handleEmailFocus, handleStart, onKeyDown, completeDomain, acceptSuggestion,
    isNomeValid, isCognomeValid, showEmailError, showEmailOk, showNomeError, showCognomeError, showSuggestion, showConsentError,
    showEmailKeep, showNoStore,
  } = useWelcomeForm(onStart);

  const nomeClass = `w-full rounded-2xl border bg-card px-4 py-4 text-center text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 ${
    showNomeError ? "border-destructive focus:ring-destructive" : isNomeValid && nome.length > 0 ? "border-green-500 focus:ring-green-400" : "border-border focus:ring-primary"
  }`;
  const cognomeClass = `w-full rounded-2xl border bg-card px-4 py-4 text-center text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 ${
    showCognomeError ? "border-destructive focus:ring-destructive" : isCognomeValid && cognome.length > 0 ? "border-green-500 focus:ring-green-400" : "border-border focus:ring-primary"
  }`;
  const emailClass = `w-full rounded-2xl border bg-card px-14 py-4 text-center text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 ${
    cooldownHours !== null ? "border-amber-400 focus:ring-amber-400"
    : showEmailOk ? "border-green-500 focus:ring-green-400"
    : showEmailError ? "border-destructive focus:ring-destructive"
    : "border-border focus:ring-primary"
  }`;

  const scrollOnFocus = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
    setTimeout(() => e.target.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  }, []);

  return (
    <>
    <div className="w-full space-y-3" style={{ paddingBottom: "var(--keyboard-height, 0px)" }}>
      <div className="flex gap-3">
        <div className="flex-1">
          <input type="text" placeholder={t.welcome.firstName} value={nome}
            onChange={handleNome} onKeyDown={onKeyDown} onFocus={scrollOnFocus} {...SHARED_DEVICE} autoCapitalize="words" enterKeyHint="next" aria-label={t.welcome.firstName} aria-invalid={showNomeError} className={nomeClass} />
          {showNomeError && (
            <p className="mt-1.5 text-center text-base leading-tight text-destructive">{t.welcome.firstNameError}</p>
          )}
        </div>
        <div className="flex-1">
          <input type="text" placeholder={t.welcome.lastName} value={cognome}
            onChange={handleCognome} onKeyDown={onKeyDown} onFocus={scrollOnFocus} {...SHARED_DEVICE} autoCapitalize="words" enterKeyHint="next" aria-label={t.welcome.lastName} aria-invalid={showCognomeError} className={cognomeClass} />
          {showCognomeError && (
            <p className="mt-1.5 text-center text-base leading-tight text-destructive">{t.welcome.lastNameError}</p>
          )}
        </div>
      </div>

      <div className="relative">
        <input type="email" placeholder={t.welcome.emailPlaceholder}
          value={email} onChange={handleEmail}
          onBlur={handleEmailBlur}
          onFocus={(e) => { handleEmailFocus(); scrollOnFocus(e); }}
          onKeyDown={onKeyDown} {...SHARED_DEVICE} autoCapitalize="none" enterKeyHint="go"
          aria-label={t.welcome.emailPlaceholder} aria-invalid={showEmailError} className={emailClass} />
        {showEmailOk && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-green-500">
            <CheckCircle2 className="h-5 w-5" />
          </span>
        )}
        {showEmailError && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-destructive">
            <XCircle className="h-5 w-5" />
          </span>
        )}
        {cooldownHours !== null && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-amber-500">
            <Clock className="h-5 w-5" />
          </span>
        )}
      </div>
      {completions.length > 0 && (
        <div className="mx-auto flex max-w-xs flex-wrap justify-center gap-2">
          {completions.map((domain) => (
            <button
              key={domain}
              type="button"
              onPointerDown={(e) => e.preventDefault()} // keep the keyboard open and the field focused
              onClick={() => completeDomain(domain)}
              className="min-h-12 rounded-full border border-border bg-card px-4 text-base font-medium text-foreground active:scale-95"
            >
              @{domain}
            </button>
          ))}
        </div>
      )}
      {showEmailError && !showSuggestion && (
        <p role="alert" className="text-center text-base leading-tight text-destructive">{t.welcome.emailError}</p>
      )}
      {showSuggestion && (
        <div role="alert" className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={acceptSuggestion}
            className="min-h-12 max-w-full rounded-2xl border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-center text-base leading-snug text-amber-200 active:scale-[0.98]"
          >
            {t.welcome.emailSuggestion} <span className="font-bold underline [overflow-wrap:anywhere] underline-offset-2">{suggestion}</span>
          </button>
          {showEmailKeep && (
            <p className="text-center text-base leading-tight text-muted-foreground">{t.welcome.emailKeep}</p>
          )}
        </div>
      )}
      {cooldownHours !== null && (
        <motion.p
          className="text-center text-base leading-tight text-amber-600 font-medium"
          initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
        >
          {t.welcome.cooldownError(cooldownHours)}
        </motion.p>
      )}

      {/* GDPR consent — must be explicit before name/email leave the kiosk. */}
      <div className="flex flex-col items-start gap-1 pt-1">
        <div className="flex w-full items-center justify-between gap-2">
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="h-6 w-6 shrink-0 cursor-pointer accent-primary"
            />
            <span className="text-base leading-snug text-muted-foreground select-none">
              {t.welcome.consentLabel}
            </span>
          </label>
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            className="-mr-2.5 min-h-12 shrink-0 px-2.5 text-base font-semibold text-primary underline underline-offset-2"
          >
            {t.welcome.consentRead}
          </button>
        </div>
        {showConsentError && (
          <p className="pl-9 text-base leading-tight text-destructive">{t.welcome.consentRequired}</p>
        )}
      </div>

      <motion.button
        onClick={handleStart}
        disabled={checking}
        className="kiosk-cta w-full rounded-2xl px-8 py-5 text-xl font-bold text-white active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed"
        whileTap={{ scale: checking ? 1 : 0.97 }}
      >
        {checking ? "…" : t.welcome.cta}
      </motion.button>
      {showNoStore && (
        <p role="alert" className="text-balance text-center text-base font-medium text-destructive">{t.welcome.noStoreHint}</p>
      )}

      <p className="text-balance text-center text-base leading-snug text-muted-foreground">{t.welcome.emailUse}</p>
    </div>

    {/* Privacy notice modal — opened from the consent checkbox row */}
    <AnimatePresence>
      {showPrivacyModal && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={() => setShowPrivacyModal(false)}
        >
          <motion.div
            ref={privacyDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-title"
            className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl [&_.text-sm]:text-base [&_.text-sm]:leading-relaxed"
            initial={{ scale: 0.94, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowPrivacyModal(false)}
              aria-label={t.welcome.close}
              className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <XCircle className="h-5 w-5" />
            </button>
            <PrivacyNotice />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
};

// ─── Store Badge ────────────────────────────────────────────────────────────────────────────
const StoreBadge = ({ onTap, refreshKey }: { onTap: () => void; refreshKey: number }) => {
  const { t } = useLang();
  const storeId = getStoredStoreId();
  const store = storeId ? getStoreById(storeId) : null;
  void refreshKey;
  return (
    <button
      onClick={onTap}
      className="flex min-h-12 items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-4 text-base backdrop-blur-sm transition-colors hover:bg-card"
    >
      <MapPin aria-hidden className="h-4 w-4 text-muted-foreground" />
      {store ? (
        <span className="font-medium text-foreground">{store.shortName}</span>
      ) : (
        <span className="font-medium text-red-500">{t.welcome.noStore}</span>
      )}
    </button>
  );
};

// ─── Welcome Screen ────────────────────────────────────────────────────────────────────────────
const LOGO_TAPS_REQUIRED = 6;

const WelcomeScreen = ({ onStart, settingsLoadFailed = false, onStaffDone }: WelcomeScreenProps) => {
  const { t } = useLang();
  const [showPin, setShowPin] = useState(false);
  const [storeBadgeKey, setStoreBadgeKey] = useState(0);
  // `tapsVisible` drives a subtle dot indicator that gives new staff a cue they are on the right track.
  const { onTap: handleLogoTap, tapsVisible } = useSecretTaps(LOGO_TAPS_REQUIRED, () => setShowPin(true));

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 py-8 compact:py-3">
      <DiscoveryBackground />

      <div className="absolute right-4 top-[calc(1rem+var(--notice,0px))] z-10">
        <LanguageSelector />
      </div>

      <div className="absolute bottom-4 right-4 z-10 flex h-12 items-center">
        <span className="text-base text-muted-foreground/40 select-none">
          © {new Date().getFullYear()} Suaipe
        </span>
      </div>

      <div className="absolute bottom-4 left-4 z-10 flex flex-col items-start gap-1.5">
        <StoreBadge onTap={() => setShowPin(true)} refreshKey={storeBadgeKey} />
        {settingsLoadFailed && (
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-base font-semibold text-amber-400">
            {t.welcome.catalogOffline}
          </span>
        )}
      </div>

      <AnimatePresence>
        {showPin && (
          <AdminPinOverlay
            onClose={() => {
              setShowPin(false);
              setStoreBadgeKey((k) => k + 1);
              onStaffDone?.();
            }}
          />
        )}
      </AnimatePresence>

      <motion.div
        className="relative z-10 flex w-full max-w-md flex-col items-center gap-5 compact:gap-2"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      >
        <motion.div
          onClick={handleLogoTap}
          className="cursor-pointer"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          <SuaipeLogo size={96} />
        </motion.div>

        {/* Subtle dot progress — only shown from the 3rd tap onward so the
            easter-egg stays hidden from customers but new staff can see they
            are unlocking something. */}
        <AnimatePresence>
          {tapsVisible > 0 && (
            <motion.div
              key="taps-hint"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="-mt-3 flex items-center gap-1.5"
            >
              {Array.from({ length: LOGO_TAPS_REQUIRED }, (_, i) => (
                <span
                  key={i}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    i < tapsVisible ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          className="text-center"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <h1 className="-mr-[0.1em] mb-1 text-5xl font-bold uppercase tracking-widest">
            <span className="text-gradient">SUAIPE</span>
          </h1>
          <p className="mt-2 text-balance text-2xl font-bold text-foreground">{t.welcome.tagline}</p>
        </motion.div>

        <motion.div
          className="flex items-center gap-2 compact:hidden"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <div className="h-1.5 w-8 rounded-full" style={{ background: "hsl(217, 91%,55%)" }} />
          <div className="h-1 w-5 rounded-full bg-muted-foreground/25" />
          <div className="h-1 w-5 rounded-full bg-muted-foreground/25" />
          <span className="ml-1 text-base font-semibold leading-none text-muted-foreground/40">
            01
          </span>
        </motion.div>

        <motion.p
          className="text-balance text-center text-base text-muted-foreground leading-relaxed"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.38 }}
        >
          {t.welcome.subtitle}
        </motion.p>

        <WelcomeForm onStart={onStart} />
      </motion.div>
    </div>
  );
};

export default WelcomeScreen;
