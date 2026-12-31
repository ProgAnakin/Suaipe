import "./motion.css";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { motion, useIsPresent } from "framer-motion";

/** The screen that is coming, for the one that leaves: what both have stays in the room, only the rest goes. */
export const NowShowing = createContext("");

/** The screen that has just left: the next one opens out of its colour. */
let before = "none";

/** One screen of the kiosk, for as long as it is in the room. How things come and go: motion.css. */
export const Frame = ({ children }: { children: ReactNode }) => {
  const here = useIsPresent();
  const next = useContext(NowShowing);
  const [name] = useState(next);
  const [from] = useState(before);
  useEffect(() => { if (!here) before = name; }, [here, name]); // as soon as it starts to go: the next one is made in the instant this one is gone
  return (
    <motion.div className={`k-frame from-${from} ${here ? "" : `is-leaving to-${next}`}`} exit={{ opacity: 0.999 }} transition={{ duration: 0.22 }}>
      {children}
    </motion.div>
  );
};
