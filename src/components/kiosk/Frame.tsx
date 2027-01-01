import "./motion.css";
import "./moments.css";
import { createContext, useContext, type ReactNode } from "react";
import { motion, useIsPresent } from "framer-motion";

/** The screen that is coming, for the one that leaves: what both have stays in the room, only the rest goes. */
export const NowShowing = createContext("");

/** One screen of the kiosk, for as long as it is in the room. How things come and go: motion.css. */
export const Frame = ({ children }: { children: ReactNode }) => {
  const here = useIsPresent();
  const next = useContext(NowShowing);
  return (
    <motion.div className={`k-frame ${here ? "" : `is-leaving to-${next}`}`} exit={{ opacity: 0.999 }} transition={{ duration: 0.22 }}>
      {children}
    </motion.div>
  );
};
