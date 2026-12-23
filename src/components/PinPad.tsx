import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLang } from "@/i18n/LanguageContext";
import { useLockoutCountdown } from "@/hooks/useLockoutCountdown";
import { verifyStaffPin } from "@/lib/verifyStaffPin";

/** The shortest PIN the pad will send. The deployment guide asks for six digits or more. */
export const PIN_MIN = 4;
export const PIN_MAX = 12;

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "✓", "0", "⌫"] as const;

/**
 * The staff PIN keypad — one for the staff overlay, the kiosk lock and the e-mail correction.
 *
 * The pad does not know how long the PIN is, so it is confirmed with ✓: sending it by itself at the fourth digit (as
 * the three pads used to) makes a longer PIN, the one the deployment guide asks for, impossible to type.
 */
export function PinPad({ onValid }: { onValid: () => void }) {
  const { t } = useLang();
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

  const press = (key: (typeof KEYS)[number]) => {
    if (busy) return;
    if (key === "✓") { if (pin.length >= PIN_MIN) void submit(); return; }
    setError(null);
    if (key === "⌫") setPin((p) => p.slice(0, -1));
    else setPin((p) => (p.length < PIN_MAX ? p + key : p));
  };

  return (
    <div>
      <AnimatePresence>
        {isLocked && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-center text-xs text-destructive"
          >
            {t.changeEmail.tooManyAttempts(lockedSeconds)}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        role="status"
        aria-label={`${pin.length}`}
        className="mb-3 flex h-4 items-center justify-center gap-2.5"
        animate={error === "wrong" ? { x: [-8, 8, -6, 6, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
      >
        {Array.from({ length: Math.max(PIN_MIN, pin.length) }, (_, i) => (
          <span
            key={i}
            data-filled={i < pin.length}
            className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 transition-colors ${
              error ? "border-destructive" : "border-primary"} ${i < pin.length ? "bg-primary" : ""}`}
          />
        ))}
      </motion.div>

      {/* fixed height: the keys must not move under a finger when a message appears */}
      <p role="alert" className={`mb-3 flex min-h-8 items-center justify-center text-center text-xs ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}>
        {verifying ? t.changeEmail.verifying
          : error === "wrong" ? t.changeEmail.pinError
          : error === "unreachable" ? t.admin.pinStep.unreachable
          : ""}
      </p>

      {/* kiosk-friendly tap targets (≥ 64 px) */}
      <div className={`grid grid-cols-3 gap-3 ${busy ? "pointer-events-none opacity-40" : ""}`}>
        {KEYS.map((key) => {
          const confirm = key === "✓";
          return (
            <motion.button
              key={key}
              type="button"
              onClick={() => press(key)}
              disabled={confirm && pin.length < PIN_MIN}
              aria-label={confirm ? t.admin.pinStep.confirm : key === "⌫" ? "Backspace" : `Digit ${key}`}
              className={`flex h-16 items-center justify-center rounded-2xl text-xl font-semibold transition-colors disabled:opacity-30 ${
                confirm ? "bg-primary text-primary-foreground"
                  : key === "⌫" ? "bg-muted text-muted-foreground"
                  : "bg-secondary text-foreground hover:bg-primary/20 active:bg-primary/30"
              }`}
              whileTap={{ scale: 0.92 }}
            >
              {key}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
