import { useCallback, useEffect, useRef, useState } from "react";

/** Staff entrances hidden in plain sight: `required` taps on the same thing, each within two seconds of the last. */
export function useSecretTaps(required: number, onUnlock: () => void) {
  const count = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const unlock = useRef(onUnlock);
  unlock.current = onUnlock;
  /** the taps so far, from the third on (0 before: customers must not notice) */
  const [tapsVisible, setTapsVisible] = useState(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onTap = useCallback(() => {
    count.current += 1;
    clearTimeout(timer.current);
    if (count.current >= required) {
      count.current = 0;
      setTapsVisible(0);
      unlock.current();
      return;
    }
    setTapsVisible(count.current >= 3 ? count.current : 0);
    timer.current = setTimeout(() => { count.current = 0; setTapsVisible(0); }, 2000);
  }, [required]);

  return { onTap, tapsVisible };
}
