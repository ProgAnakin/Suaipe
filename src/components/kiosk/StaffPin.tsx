import "./overlays.css";
import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BarChart3, Check, Delete, GraduationCap, Inbox, Lock, LockOpen, MapPin } from "lucide-react";
import type { Store } from "@/data/stores";
import { useFitText } from "@/hooks/useFitText";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { PIN_MIN, usePinEntry } from "@/hooks/usePinEntry";
import { useLang } from "@/i18n/LanguageContext";
import { Brand, MainButton, Sculpture, Title } from "./parts";

/** Drawn as a child of the kiosk itself, not of the screen that opened it: that screen's layout rules and layers do not reach here. */
const overKiosk = (screen: ReactNode) => createPortal(screen, document.querySelector(".kiosk") ?? document.body);

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

interface StaffPinProps {
  title: string;
  subtitle: string;
  cancelLabel: string;
  onValid: () => void;
  onCancel: () => void;
}

/** The staff PIN, over the whole screen and opaque: a customer standing by sees neither the quiz nor somebody's address behind it. */
export const StaffPin = ({ title, subtitle, cancelLabel, onValid, onCancel }: StaffPinProps) => {
  const { t } = useLang();
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, onCancel);
  const heading = useFitText<HTMLHeadingElement>(title, 2);
  const pin = usePinEntry(onValid);
  const bad = pin.isLocked || pin.error !== null;
  const message = pin.isLocked ? t.changeEmail.tooManyAttempts(pin.lockedSeconds)
    : pin.verifying ? t.changeEmail.verifying
    : pin.error === "wrong" ? t.changeEmail.pinError
    : pin.error === "unreachable" ? t.admin.pinStep.unreachable
    : "";
  return overKiosk(
    <div ref={dialog} className="k-room k-pin" role="dialog" aria-modal="true" aria-labelledby="staff-pin-title">
      <Sculpture />
      <div className="k-top"><Brand /></div>
      <div className="k-pin-say">
        <h1 ref={heading} id="staff-pin-title" className="k-title">{title}</h1>
        <p className="k-lead">{subtitle}</p>
      </div>
      <div className="k-pin-state">
        <div className={`k-dots ${pin.error === "wrong" ? "is-wrong" : ""}`} role="status" aria-label={`${pin.length}`}>
          {Array.from({ length: Math.max(PIN_MIN, pin.length) }, (_, i) => <i key={i} data-filled={i < pin.length} className={i < pin.length ? "is-in" : ""} />)}
        </div>
        <p role="alert" className={`k-pin-msg ${bad ? "is-bad" : ""}`}>{message}</p>
      </div>
      <div className="k-keys">
        {DIGITS.map((d) => <button key={d} type="button" aria-label={`Digit ${d}`} disabled={pin.busy} onClick={() => pin.press(d)}>{d}</button>)}
        <span />
        <button type="button" aria-label="Digit 0" disabled={pin.busy} onClick={() => pin.press("0")}>0</button>
        <button type="button" className="k-erase" aria-label="Backspace" disabled={pin.busy} onClick={pin.erase}><Delete aria-hidden /></button>
      </div>
      <div className="k-pin-do"><MainButton label={t.admin.pinStep.confirm} disabled={pin.busy || !pin.canConfirm} onClick={pin.confirm} /></div>
      <button type="button" className="k-link k-pin-quit" onClick={onCancel}>{cancelLabel}</button>
    </div>,
  );
};

/** The shared texts begin with an emoji, for the old look; here an icon is drawn instead. */
const words = (text: string) => text.replace(/^[^\p{L}\p{N}]+/u, "");

interface StaffStoreProps {
  stores: Store[];
  currentId: string | null;
  onSelect: (id: string) => void;
  onDone: () => void;
  onGo: (path: "/stats" | "/consulente") => void;
  /** leads this iPad has not been able to deliver yet */
  waitingLeads: number;
  kioskLocked: boolean;
  onToggleKiosk: () => void;
  /** opened from the Home Screen: the keyboard does not end the kiosk mode there */
  standalone: boolean;
}

/** After the PIN: which store this iPad is in, the staff areas, the kiosk lock. */
export const StaffStore = ({ stores, currentId, onSelect, onDone, onGo, waitingLeads, kioskLocked, onToggleKiosk, standalone }: StaffStoreProps) => {
  const { t } = useLang();
  const s = t.admin.storeStep;
  return overKiosk(
    <div className="k-room k-staff" role="dialog" aria-modal="true" aria-label={s.title}>
      <Sculpture />
      <div className="k-staff-page">
        <div className="k-top"><Brand /></div>
        <section className="k-staff-store">
          <Title>{s.title}</Title>
          <p className="k-lead">{s.subtitle}</p>
          {waitingLeads > 0 && <p className="k-staff-leads" role="status"><Inbox aria-hidden /><span>{words(s.pendingLeads(waitingLeads))}</span></p>}
          <div className="k-staff-list">
            {stores.map((store) => (
              <button key={store.id} type="button" aria-pressed={store.id === currentId} onClick={() => onSelect(store.id)}>
                {store.id === currentId ? <Check aria-hidden /> : <MapPin aria-hidden />}
                <span>{store.name}</span>
              </button>
            ))}
          </div>
          <MainButton label={words(s.saveAndReturn)} disabled={!currentId} onClick={onDone} />
        </section>
        <section className="k-staff-more">
          <button type="button" className="k-staff-go" onClick={() => onGo("/stats")}><BarChart3 aria-hidden /><span>{words(s.goToAnalytics)}</span></button>
          <button type="button" className="k-staff-go" onClick={() => onGo("/consulente")}><GraduationCap aria-hidden /><span>{words(s.goToConsulente)}</span></button>
          <div className="k-staff-kiosk">
            {kioskLocked ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
            <p><b>{words(kioskLocked ? s.kioskActive : s.kioskInactive)}</b>{kioskLocked ? s.kioskActiveDesc : s.kioskInactiveDesc}</p>
            <button type="button" className="k-link" onClick={onToggleKiosk}>{kioskLocked ? s.deactivate : s.activate}</button>
            {/* In a plain Safari tab the iOS keyboard exits the Fullscreen API: staff are told to install the app. */}
            {!standalone && <p className="k-staff-hint">{words(s.kioskInstallHint)}</p>}
          </div>
        </section>
      </div>
    </div>,
  );
};
