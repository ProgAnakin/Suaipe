import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { SuaipeLogo } from "./SuaipeLogo";
import { useLang } from "@/i18n/LanguageContext";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { PinPad } from "@/components/PinPad";

interface KioskLockScreenProps {
  onStartQuiz: () => void;
  onDeactivate: () => void;
}

export const KioskLockScreen = ({ onStartQuiz, onDeactivate }: KioskLockScreenProps) => {
  const { t } = useLang();
  const [showPin, setShowPin] = useState(false);
  const pinDialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(pinDialogRef, () => setShowPin(false), showPin);

  // ── PIN entry view ─────────────────────────────────────────────────
  if (showPin) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
        <motion.div
          ref={pinDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="kiosk-pin-title"
          className="mx-6 w-full max-w-xs rounded-3xl border border-border bg-card p-8 shadow-2xl"
          initial={{ scale: 0.9, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
        >
          <div className="mb-6 text-center">
            <div className="mb-2 text-4xl">🔑</div>
            <h2 id="kiosk-pin-title" className="text-lg font-bold text-foreground">{t.admin.kioskLock.pinTitle}</h2>
            <p className="mt-1 text-balance text-base leading-snug text-muted-foreground">{t.admin.kioskLock.pinSubtitle}</p>
          </div>

          <PinPad onValid={onDeactivate} />

          <button
            onClick={() => setShowPin(false)}
            className="mt-2 min-h-12 w-full text-center text-base text-muted-foreground underline underline-offset-2"
          >
            {t.admin.kioskLock.cancel}
          </button>
        </motion.div>
      </div>
    );
  }

  // ── Main lock screen ─────────────────────────────────────────────────
  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <div className="flex flex-col items-center gap-6 px-8 text-center">
        <SuaipeLogo size={48} />

        <motion.div
          className="text-7xl"
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        >
          🔒
        </motion.div>

        <div>
          <h1 className="text-2xl font-bold text-foreground">{t.admin.kioskLock.lockTitle}</h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t.admin.kioskLock.lockSubtitle}
          </p>
        </div>

        <motion.button
          onClick={onStartQuiz}
          className="mt-2 w-full max-w-xs rounded-2xl bg-primary px-8 py-4 text-base font-bold text-primary-foreground shadow-lg active:opacity-90"
          whileTap={{ scale: 0.97 }}
        >
          {t.admin.kioskLock.startQuiz}
        </motion.button>

        <button
          onClick={() => setShowPin(true)}
          className="min-h-12 px-4 text-base text-muted-foreground underline underline-offset-2"
        >
          {t.admin.kioskLock.deactivateKiosk}
        </button>
      </div>
    </motion.div>
  );
};
