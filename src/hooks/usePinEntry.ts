import { useCallback, useState } from "react";
import { useLockoutCountdown } from "@/hooks/useLockoutCountdown";
import { verifyStaffPin } from "@/lib/verifyStaffPin";

/** The shortest PIN the pad will send. The deployment guide asks for six digits or more. */
export const PIN_MIN = 4;
export const PIN_MAX = 12;

/**
 * Typing and checking the staff PIN. The pad does not know how long the PIN is, so it is confirmed: sending it by itself
 * at the fourth digit would make a longer PIN, the one the deployment guide asks for, impossible to type.
 */
export function usePinEntry(onValid: () => void) {
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<null | "wrong" | "unreachable">(null);
  const { lockedSeconds, isLocked, setLockedSeconds } = useLockoutCountdown();
  const busy = verifying || isLocked;

  const submit = useCallback(async () => {
    setVerifying(true);
    setError(null);
    const result = await verifyStaffPin(pin);
    setVerifying(false);
    setPin("");
    if (result?.valid === true) { onValid(); return; }
    if (result && result.locked_seconds > 0) { setLockedSeconds(result.locked_seconds); return; }
    // nobody could check it: saying "wrong PIN" would send staff looking for a mistake they did not make
    setError(result ? "wrong" : "unreachable");
  }, [pin, onValid, setLockedSeconds]);

  const canConfirm = pin.length >= PIN_MIN;
  const confirm = () => { if (!busy && canConfirm) void submit(); };
  const press = (digit: string) => { if (!busy) { setError(null); setPin((p) => (p.length < PIN_MAX ? p + digit : p)); } };
  const erase = () => { if (!busy) { setError(null); setPin((p) => p.slice(0, -1)); } };

  return { length: pin.length, verifying, error, isLocked, lockedSeconds, busy, canConfirm, confirm, press, erase };
}
