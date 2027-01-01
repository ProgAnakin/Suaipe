import { useCallback, useEffect, useRef, useState } from "react";
import { COOLDOWN_BYPASS_EMAILS } from "@/config/staffEmails";
import { COOLDOWN_CHECK_TIMEOUT_MS } from "@/config/timings";
import { getStoreById, getStoredStoreId } from "@/data/stores";
import { useSound } from "@/hooks/useSound";
import { useViewportKeyboard } from "@/hooks/useViewportKeyboard";
import { useLang } from "@/i18n/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { domainCompletions, suggestEmail } from "@/lib/emailSuggestion";
import { EMAIL_MAX_LENGTH, isValidEmail, isValidName, sanitizeName } from "@/lib/validators";
import { withTimeout } from "@/lib/withTimeout";

export interface UserInfo {
  nome: string;
  cognome: string;
  email: string;
  /** ISO timestamp captured the moment the customer ticked the consent
   *  checkbox and started the flow — written to quiz_sessions for GDPR
   *  Art. 7(1) "demonstrate consent" compliance. */
  consentGivenAt: string;
}

/** Every customer types on the same iPad: the browser must neither remember nor offer anybody's name or address. */
export const SHARED_DEVICE = { autoComplete: "off", autoCorrect: "off", spellCheck: false } as const;

/** how long an empty form has to be on the screen before its consent can be ticked */
const CONSENT_NOT_BEFORE_MS = 1_500;

/** Everything the sign-up form decides — validation, "did you mean…?", consent, the one-hour limit. Both looks of the kiosk use it. */
export function useWelcomeForm(onStart: (user: UserInfo) => void) {
  const { lang } = useLang();
  useViewportKeyboard();
  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  /** the address START was already pressed with once, after a "did you mean…?": the customer insists, so it stands */
  const [insistedEmail, setInsistedEmail] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldownHours, setCooldownHours] = useState<number | null>(null);
  // GDPR consent: must be explicitly granted before the customer's email is captured.
  // A tick nobody meant is no consent: a second tap on "Tap to start", or one on a form that is still sliding in, lands on the box.
  const [consent, writeConsent] = useState(false);
  const cameIn = useRef(performance.now());
  const untouched = !nome && !cognome && !email;
  const setConsent = useCallback((ticked: boolean) => {
    if (ticked && untouched && performance.now() - cameIn.current < CONSENT_NOT_BEFORE_MS) return;
    writeConsent(ticked);
  }, [untouched]);
  const { play } = useSound();

  const isEmailValid   = isValidEmail(email);
  const isNomeValid    = isValidName(nome);
  const isCognomeValid = isValidName(cognome);
  const isFormValid    = isNomeValid && isCognomeValid && isEmailValid;

  const suggestion     = suggestEmail(email);
  // not while the address is still being typed ("marco@gmail.co" is on its way to ".com")
  const showSuggestion = suggestion !== null && emailTouched && !emailFocused;
  const completions    = emailFocused ? domainCompletions(email, lang) : [];

  const showEmailError  = emailTouched && email.trim().length > 0 && !isEmailValid;
  const showEmailOk     = email.trim().length > 0 && isEmailValid && cooldownHours === null;
  const showNomeError    = submitted && !isNomeValid;
  const showCognomeError = submitted && !isCognomeValid;

  const handleNome = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNome(sanitizeName(e.target.value));
    setSubmitted(false);
  }, []);

  const handleCognome = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setCognome(sanitizeName(e.target.value));
    setSubmitted(false);
  }, []);

  const handleEmail = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    // one character more than an address may have: still refused, but nobody can freeze the kiosk by pasting a book into it
    setEmail(e.target.value.slice(0, EMAIL_MAX_LENGTH + 1));
    setEmailTouched(true);
    setCooldownHours(null);
  }, []);

  /** what the form says right now, readable after an `await` */
  const latest = useRef("");
  latest.current = JSON.stringify([nome, cognome, email, consent]);

  const handleStart = useCallback(async () => {
    setSubmitted(true);
    setEmailTouched(true);
    if (!isFormValid || checking) return;
    if (!consent) return;
    // A mistyped address is a lead nobody can reach: ask once. Pressing START again keeps it as it is.
    if (suggestion && insistedEmail !== email) { setInsistedEmail(email); setEmailFocused(false); return; }
    // A kiosk nobody has assigned to a store cannot store a lead — say so now, not after the quiz.
    if (!getStoreById(getStoredStoreId() ?? "")) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!COOLDOWN_BYPASS_EMAILS.has(normalizedEmail)) {
      setChecking(true);
      const asked = latest.current;
      let unanswered = false;
      try {
        // The server rate-limits e-mails anyway: on a network that never answers, let the visitor in.
        const { data } = await withTimeout(
          supabase.rpc("check_email_cooldown", { p_email: normalizedEmail }),
          COOLDOWN_CHECK_TIMEOUT_MS,
          "e-mail cooldown check",
        );
        if (data?.[0]?.in_cooldown && (data[0].hours_remaining as number) > 0) {
          setCooldownHours(Math.max(1, Math.ceil(data[0].hours_remaining as number)));
          setChecking(false);
          return;
        }
      } catch {
        const ssKey = `wb_cooldown_${normalizedEmail}`;
        const lastAttempt = sessionStorage.getItem(ssKey);
        if (lastAttempt) {
          const diffMs = Date.now() - parseInt(lastAttempt, 10);
          const cooldownMs = 60 * 60 * 1000;
          if (diffMs < cooldownMs) {
            setCooldownHours(Math.ceil((cooldownMs - diffMs) / 3600000));
            setChecking(false);
            return;
          }
        }
        unanswered = true;
      }
      setChecking(false);
      // corrected (or the consent withdrawn) while we were asking: that START was for something else
      if (latest.current !== asked) return;
      // noted only now that this address does start: a START that was dropped above must not lock the visitor out for an hour
      if (unanswered) sessionStorage.setItem(`wb_cooldown_${normalizedEmail}`, String(Date.now()));
    }
    play("start");
    onStart({
      nome: nome.trim(),
      cognome: cognome.trim(),
      email: normalizedEmail,
      consentGivenAt: new Date().toISOString(),
    });
  }, [isFormValid, checking, consent, nome, cognome, email, suggestion, insistedEmail, play, onStart]);

  const showConsentError = submitted && isFormValid && !consent;
  const storeConfigured = !!getStoreById(getStoredStoreId() ?? "");

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleStart();
  }, [handleStart]);

  // A tap on START blurs this field first. Anything that appears or goes away at that instant moves the button from under
  // the finger and the tap is lost, so what depends on the focus changes only once the tap is over.
  const blurTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(blurTimer.current), []);
  const handleEmailBlur = useCallback(() => {
    setEmailTouched(true);
    blurTimer.current = setTimeout(() => setEmailFocused(false), 250);
  }, []);

  const handleEmailFocus = useCallback(() => { clearTimeout(blurTimer.current); setEmailFocused(true); }, []);
  const completeDomain = (domain: string) => setEmail(`${email.trim().split("@")[0]}@${domain}`);
  const acceptSuggestion = () => { if (suggestion) { setEmail(suggestion); setCooldownHours(null); } };

  return {
    nome, cognome, email, consent, setConsent, checking, cooldownHours, suggestion, completions,
    handleNome, handleCognome, handleEmail, handleEmailBlur, handleEmailFocus, handleStart, onKeyDown, completeDomain, acceptSuggestion,
    isNomeValid, isCognomeValid, showEmailError, showEmailOk, showNomeError, showCognomeError, showSuggestion, showConsentError,
    /** the customer already insisted on the spelling we questioned */
    showEmailKeep: showSuggestion && insistedEmail === email,
    showNoStore: submitted && isFormValid && consent && !storeConfigured,
  };
}
