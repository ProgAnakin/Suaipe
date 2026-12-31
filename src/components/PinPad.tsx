import { AnimatePresence, motion } from "framer-motion";
import { useLang } from "@/i18n/LanguageContext";
import { PIN_MIN, usePinEntry } from "@/hooks/usePinEntry";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "✓", "0", "⌫"] as const;

/**
 * The staff PIN keypad — one for the staff overlay, the kiosk lock and the e-mail correction.
 */
export function PinPad({ onValid }: { onValid: () => void }) {
  const { t } = useLang();
  const { length, verifying, error, isLocked, lockedSeconds, busy, canConfirm, confirm: submit, press: type, erase } = usePinEntry(onValid);
  const press = (key: (typeof KEYS)[number]) => (key === "✓" ? submit() : key === "⌫" ? erase() : type(key));

  return (
    <div>
      <AnimatePresence>
        {isLocked && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-center text-base leading-snug text-destructive"
          >
            {t.changeEmail.tooManyAttempts(lockedSeconds)}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        role="status"
        aria-label={`${length}`}
        className="mb-3 flex h-4 items-center justify-center gap-2.5"
        animate={error === "wrong" ? { x: [-8, 8, -6, 6, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
      >
        {Array.from({ length: Math.max(PIN_MIN, length) }, (_, i) => (
          <span
            key={i}
            data-filled={i < length}
            className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 transition-colors ${
              error ? "border-destructive" : "border-primary"} ${i < length ? "bg-primary" : ""}`}
          />
        ))}
      </motion.div>

      {/* fixed height: the keys must not move under a finger when a message appears */}
      <p role="alert" className={`mb-3 flex min-h-10 items-center justify-center text-balance text-center text-base leading-tight ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}>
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
              disabled={confirm && !canConfirm}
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
