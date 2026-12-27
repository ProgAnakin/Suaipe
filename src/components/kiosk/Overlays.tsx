import "./overlays.css";
import { useRef, useState, type SyntheticEvent } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { WifiOff } from "lucide-react";
import { useLang } from "@/i18n/LanguageContext";
import { CATEGORY_ORDER } from "./categories";
import { Brand, MainButton, Podium, Sculpture, Title } from "./parts";
import { StaffPin } from "./StaffPin";
import { Topic } from "./Topic";

/** The inactivity timer listens on `window` and closes this screen at the first touch, before the click: "start again" would vanish
 *  under the finger, and the click would land on the answer underneath. Here only the clicks count. */
const keep = (e: SyntheticEvent) => e.stopPropagation();

/** "Are you still there?" — the seconds left stand on the podium, in the product's place. A tap anywhere but on "start again" means "yes". */
export const StillThere = ({ seconds, onStay, onRestart }: { seconds: number; onStay: () => void; onRestart: () => void }) => {
  const { t } = useLang();
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog);
  return (
    <div ref={dialog} className="k-room k-still" role="dialog" aria-modal="true" aria-label={t.inactivity.title} onClick={onStay} onMouseDown={keep} onTouchStart={keep} onTouchMove={keep}>
      {/* the S comes apart as the seconds go; a touch closes it */}
      <Sculpture open={Math.max(0, 10 - seconds) * 1.6} />
      <div className="k-top"><Brand /></div>
      <div className="k-room-say">
        <Title>{t.inactivity.title}</Title>
        <p className="k-lead">{t.inactivity.countdown}</p>
      </div>
      <div className="k-stage">
        <Podium />
        <div className="k-product"><b key={seconds} className="k-num">{seconds}</b></div>
      </div>
      <div className="k-room-do">
        {/* its click reaches the screen, which stays */}
        <MainButton label={t.inactivity.dismiss} />
        <button type="button" className="k-link" onClick={(e) => { e.stopPropagation(); onRestart(); }}>{t.inactivity.restart}</button>
      </div>
    </div>
  );
};

/** While the questions are on their way, their topics take turns on the podium. */
export const Loading = () => {
  const { t } = useLang();
  return (
    <main className="k-screen k-wait">
      <Sculpture />
      <div className="k-top"><Brand /></div>
      <div className="k-room-say" role="status"><Title lines={3}>{t.quiz.loading}</Title></div>
      <div className="k-stage">
        <Podium />
        <div className="k-product">{CATEGORY_ORDER.map((tag) => <Topic key={tag} tag={tag} />)}</div>
      </div>
    </main>
  );
};

export const Offline = () => {
  const { t } = useLang();
  return <p className="k-offline" role="status"><WifiOff aria-hidden /><span>{t.welcome.offlineBanner}</span></p>;
};

/** Shown when the app opens on a device locked to the kiosk: start the quiz, or the PIN to leave. */
export const Lock = ({ onStartQuiz, onDeactivate }: { onStartQuiz: () => void; onDeactivate: () => void }) => {
  const { t } = useLang();
  const lock = t.admin.kioskLock;
  const [leaving, setLeaving] = useState(false);
  if (leaving) return <StaffPin title={lock.pinTitle} subtitle={lock.pinSubtitle} cancelLabel={lock.cancel} onValid={onDeactivate} onCancel={() => setLeaving(false)} />;
  return (
    <div className="k-room k-lock">
      <Sculpture />
      <div className="k-top"><Brand /></div>
      <div className="k-room-say">
        <Title>{lock.lockTitle}</Title>
        <p className="k-lead">{lock.lockSubtitle}</p>
      </div>
      <div className="k-room-do">
        <MainButton label={lock.startQuiz} onClick={onStartQuiz} />
        <button type="button" className="k-link" onClick={() => setLeaving(true)}>{lock.deactivateKiosk}</button>
      </div>
    </div>
  );
};
