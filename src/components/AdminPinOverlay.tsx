import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { STORES, setStoredStoreId, getStoredStoreId } from "@/data/stores";
import { useLang } from "@/i18n/LanguageContext";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useKioskMode } from "@/hooks/useKioskMode";
import { PinPad } from "@/components/PinPad";
import { pruneOutbox } from "@/lib/claimOutbox";
import { useNewLook } from "@/lib/kioskLook";
import { StaffPin, StaffStore } from "@/components/kiosk/StaffPin";

// PIN validation is server-side via Supabase RPC (verify_staff_pin).
// Lockout + attempt logging are also managed server-side.

type Step = "pin" | "store";

interface AdminPinOverlayProps {
  onClose: () => void;
}

const AdminPinOverlay = ({ onClose }: AdminPinOverlayProps) => {
  const { t } = useLang();
  const newLook = useNewLook();
  const { isKioskLocked, activateKiosk, deactivateKiosk, isStandalone } = useKioskMode();
  const [step, setStep] = useState<Step>("pin");
  const [currentStoreId, setCurrentStoreId] = useState<string | null>(getStoredStoreId);
  const [savedStoreId, setSavedStoreId] = useState<string | null>(null); // for visual confirmation
  const [waitingLeads] = useState(() => pruneOutbox()); // leads this iPad has not been able to deliver yet
  const navigate = useNavigate();
  const pinDialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(pinDialogRef, onClose, step === "pin" && !newLook);

  const handleSelectStore = (storeId: string) => {
    setStoredStoreId(storeId);
    setCurrentStoreId(storeId);
    setSavedStoreId(storeId); // triggers visual confirmation
    // Brief flash, then clear
    setTimeout(() => setSavedStoreId(null), 1500);
  };

  if (newLook) {
    return step === "store"
      ? <StaffStore stores={STORES} currentId={currentStoreId} onSelect={handleSelectStore} onDone={onClose} onGo={navigate} waitingLeads={waitingLeads}
          kioskLocked={isKioskLocked} onToggleKiosk={isKioskLocked ? deactivateKiosk : activateKiosk} standalone={isStandalone} />
      : <StaffPin title={t.admin.pinStep.title} subtitle={t.admin.pinStep.subtitle} cancelLabel={t.admin.pinStep.cancel} onValid={() => setStep("store")} onCancel={onClose} />;
  }

  // ─── Store selection step ──────────────────────────────────────────────
  if (step === "store") {
    return (
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain mx-6 w-full max-w-sm rounded-3xl border border-border bg-card p-8 shadow-2xl"
          initial={{ scale: 0.85, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.85, opacity: 0, y: 20 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
        >
          <div className="mb-5 text-center">
            <div className="mb-2 text-4xl">📍</div>
            <h2 className="text-lg font-bold text-foreground">{t.admin.storeStep.title}</h2>
            <p className="mt-1 text-balance text-base leading-snug text-muted-foreground">
              {t.admin.storeStep.subtitle}
            </p>
          </div>

          {waitingLeads > 0 && (
            <p role="status" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-base leading-snug text-amber-300">
              {t.admin.storeStep.pendingLeads(waitingLeads)}
            </p>
          )}

          {/* Store list */}
          <div className="space-y-2">
            {STORES.map((store) => {
              const isActive = store.id === currentStoreId;
              const justSaved = store.id === savedStoreId;
              return (
                <motion.button
                  key={store.id}
                  onClick={() => handleSelectStore(store.id)}
                  className={`w-full rounded-2xl border px-5 py-3.5 text-left transition-all active:scale-95 ${
                    isActive
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-secondary text-foreground hover:border-primary/40"
                  }`}
                  whileTap={{ scale: 0.97 }}
                  animate={justSaved ? { scale: [1, 1.03, 1] } : {}}
                  transition={{ duration: 0.3 }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold">{store.name}</span>
                    <AnimatePresence>
                      {isActive && (
                        <motion.span
                          key="check"
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 400, damping: 20 }}
                          className="text-base font-bold text-primary"
                        >
                          ✓
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Action buttons */}
          <div className="mt-5 space-y-2.5">
            <motion.button
              onClick={() => { onClose(); }}
              disabled={!currentStoreId}
              className="kiosk-cta w-full rounded-2xl px-6 py-3.5 text-base font-bold text-white active:scale-95 disabled:opacity-40"
              whileTap={{ scale: 0.97 }}
            >
              {t.admin.storeStep.saveAndReturn}
            </motion.button>
            <motion.button
              onClick={() => navigate("/stats")}
              className="w-full rounded-2xl border border-border bg-secondary px-6 py-3.5 text-base font-semibold text-foreground active:scale-95"
              whileTap={{ scale: 0.97 }}
            >
              {t.admin.storeStep.goToAnalytics}
            </motion.button>
            <motion.button
              onClick={() => navigate("/consulente")}
              className="w-full rounded-2xl border border-sky-500/40 bg-sky-500/10 px-6 py-3.5 text-base font-semibold text-sky-400 active:scale-95"
              whileTap={{ scale: 0.97 }}
            >
              {t.admin.storeStep.goToConsulente}
            </motion.button>
          </div>

          {/* Kiosk mode toggle */}
          <div className="mt-4 rounded-2xl border border-border bg-secondary/50 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-semibold leading-tight text-foreground">
                  {isKioskLocked ? t.admin.storeStep.kioskActive : t.admin.storeStep.kioskInactive}
                </p>
                <p className="mt-0.5 text-base text-muted-foreground leading-snug">
                  {isKioskLocked
                    ? t.admin.storeStep.kioskActiveDesc
                    : t.admin.storeStep.kioskInactiveDesc}
                </p>
              </div>
              <motion.button
                onClick={isKioskLocked ? deactivateKiosk : activateKiosk}
                className={`min-h-12 shrink-0 rounded-xl px-3 py-1.5 text-base font-bold transition-colors ${
                  isKioskLocked
                    ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                }`}
                whileTap={{ scale: 0.95 }}
              >
                {isKioskLocked ? t.admin.storeStep.deactivate : t.admin.storeStep.activate}
              </motion.button>
            </div>

            {/* In a plain Safari tab the iOS keyboard exits the Fullscreen API.
                Tell staff to install the PWA so kiosk survives data entry. */}
            {!isStandalone && (
              <p className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-base leading-snug text-amber-300">
                {t.admin.storeStep.kioskInstallHint}
              </p>
            )}
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // ─── PIN step ────────────────────────────────────────────────────────────────────
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={pinDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-pin-title"
        className="mx-6 w-full max-w-xs rounded-3xl border border-border bg-card p-8 shadow-2xl"
        initial={{ scale: 0.85, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.85, opacity: 0, y: 20 }}
        transition={{ type: "spring", stiffness: 300, damping: 25 }}
      >
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="mb-2 text-4xl">🔐</div>
          <h2 id="admin-pin-title" className="text-lg font-bold text-foreground">{t.admin.pinStep.title}</h2>
          <p className="mt-1 text-balance text-base leading-snug text-muted-foreground">{t.admin.pinStep.subtitle}</p>
        </div>

        <PinPad onValid={() => setStep("store")} />

        {/* Cancel */}
        <button
          onClick={onClose}
          className="mt-2 min-h-12 w-full text-center text-base text-muted-foreground underline underline-offset-2"
        >
          {t.admin.pinStep.cancel}
        </button>
      </motion.div>
    </motion.div>
  );
};

export default AdminPinOverlay;
