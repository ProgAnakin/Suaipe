import { useEffect, useRef } from "react";

/** How often a kiosk that is never closed asks the host whether there is a new version. */
const CHECK_EVERY_MS = 15 * 60 * 1000;
/** Nobody has touched the attract screen for this long: a reload disturbs no one. */
const QUIET_MS = 30 * 1000;

/**
 * A new version reaches an iPad that is never closed. The service worker already downloads it completely and takes over
 * (skipWaiting + clientsClaim), but the page on screen keeps running the old code until it is loaded again. So: look for a new
 * version while the attract screen stands idle and, once its worker is in charge, load the page again — never during a visit.
 */
export function useAppUpdate(onAttract: boolean): void {
  const ready = useRef(false);
  /** kept across visits: in a busy shop no attract screen stands for a quarter of an hour on end (the page load itself was a look) */
  const lookedAt = useRef(Date.now());

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    let controlled = !!sw.controller; // the very first worker of a new iPad brings nothing new
    const onChange = () => { ready.current ||= controlled; controlled = true; };
    sw.addEventListener("controllerchange", onChange);
    return () => sw.removeEventListener("controllerchange", onChange);
  }, []);

  useEffect(() => {
    if (!onAttract || !navigator.serviceWorker) return;
    let touchedAt = Date.now();
    const onTouch = () => { touchedAt = Date.now(); };
    const look = () => {
      if (!navigator.onLine || Date.now() - lookedAt.current < CHECK_EVERY_MS) return;
      lookedAt.current = Date.now();
      void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => { /* next time */ });
    };
    const apply = () => { if (ready.current && Date.now() - touchedAt >= QUIET_MS) window.location.reload(); };
    window.addEventListener("pointerdown", onTouch, true);
    const tick = setInterval(() => { look(); apply(); }, 5000);
    return () => { window.removeEventListener("pointerdown", onTouch, true); clearInterval(tick); };
  }, [onAttract]);
}
