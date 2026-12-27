import { useCallback, useEffect, useState } from "react";
import { useSecretTaps } from "@/hooks/useSecretTaps";
import { useSound } from "@/hooks/useSound";
import { isValidEmail } from "@/lib/validators";

const EMAIL_TAPS = 5;

interface Options {
  userEmail: string;
  claiming: boolean;
  onClaim: () => void;
  onChangeEmail: (email: string) => void;
}

/** What the result screen can do besides showing the product: claim it, and let staff correct a mistyped address (5 taps on it, then the PIN). */
export function useResultActions({ userEmail, claiming, onClaim, onChangeEmail }: Options) {
  const [invalidEmail, setInvalidEmail] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [pinVerified, setPinVerified] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newEmailTouched, setNewEmailTouched] = useState(false);
  const { play } = useSound();

  useEffect(() => {
    const timer = setTimeout(() => play("match"), 350);
    return () => clearTimeout(timer);
  // Mount-only: the chime marks the reveal; `play` is a stable useSound callback.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Catch an unusable address here: the visitor gets a specific message instead of the generic backend error.
  const claim = useCallback(() => {
    if (claiming) return;
    if (!isValidEmail(userEmail)) { setInvalidEmail(true); return; }
    setInvalidEmail(false);
    onClaim();
  }, [claiming, userEmail, onClaim]);

  const closeCorrection = useCallback(() => {
    setCorrecting(false);
    setPinVerified(false);
    setNewEmail("");
    setNewEmailTouched(false);
  }, []);

  const saveEmail = useCallback(() => {
    setNewEmailTouched(true);
    if (!isValidEmail(newEmail)) return;
    onChangeEmail(newEmail.trim().toLowerCase());
    closeCorrection();
  }, [newEmail, onChangeEmail, closeCorrection]);

  const { onTap: onEmailTap } = useSecretTaps(EMAIL_TAPS, () => {
    if (claiming) return; // that lead is on its way with the address it had: the success screen must not name another one
    closeCorrection(); setCorrecting(true);
  });

  return {
    claim, invalidEmail, onEmailTap,
    correcting, closeCorrection, saveEmail,
    pinVerified, onPinValid: () => setPinVerified(true),
    newEmail, setNewEmail, newEmailInvalid: newEmailTouched && !isValidEmail(newEmail),
  };
}
