import "./quiz.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { resolveCardText, type QuizCard } from "@/data/quiz-cards";
import { useFitText } from "@/hooks/useFitText";
import { useQuiz } from "@/hooks/useQuiz";
import { useSwipeAnswer } from "@/hooks/useSwipeAnswer";
import { useLang } from "@/i18n/LanguageContext";
import { haptic } from "@/lib/haptic";
import { Brand } from "./parts";
import { Place } from "./Place";
import { isDark, placeOf, thing } from "./places";

type Direction = "left" | "right";

/** The topic's glass object — or the picture a manager uploaded for this card, in its place. The card's emoji is not used. */
const Figure = ({ card }: { card: QuizCard }) => {
  const [broken, setBroken] = useState(false);
  const place = placeOf(card.tag);
  return card.image_url && !broken
    ? <img className="k-fig is-upload" src={card.image_url} alt="" draggable={false} onError={() => setBroken(true)} />
    : <span className={`k-live is-${place}`}><img className="k-fig" src={thing(place)} alt="" aria-hidden draggable={false} /></span>;
};

interface CardProps {
  card: QuizCard;
  /** false = the next card, waiting under the current one */
  up: boolean;
  /** the answer this card is leaving with */
  leaving?: Direction;
  hint: boolean;
  /** where the current card is, for the buttons and the glass behind it */
  lean: MotionValue<number>;
  onAnswer: (d: Direction) => void;
}

const Card = ({ card, up, leaving, hint, lean, onAnswer }: CardProps) => {
  const { t, lang } = useLang();
  const text = resolveCardText(card, lang);
  const ref = useFitText<HTMLParagraphElement>(text, 5);
  const [held, setHeld] = useState(false);
  const still = useReducedMotion();
  // every card has its own position: the next one can never inherit, not even for a frame, the place where the last one left
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-1200, -300, 0, 300, 1200], [-14, -5, 0, 5, 14]);
  const turn = useTransform(x, [-420, 0, 420], [-14, 0, 14]); // the side it is pushed to goes back into the room
  // an answer counts from 85 px of finger, which the elastic turns into 60 px of card: the answer is solid by then
  const yes = useTransform(x, [12, 56], [0, 1]);
  const no = useTransform(x, [-56, -12], [1, 0]);
  const yesScale = useTransform(yes, [0, 1], [0.7, 1]);
  const noScale = useTransform(no, [0, 1], [0.7, 1]);
  const figure = useTransform(x, [-50, -12, 12, 50], [0, 1, 1, 0]); // the answer takes the object's place
  const drift = useTransform(x, [-200, 200], [-34, 34]); // the object stands nearer than its place: it moves a little more
  useMotionValueEvent(x, "change", (v) => lean.set(v));

  // The first card moves once, a little, and comes back: this is something you can push. (It replaces the tutorial.)
  useEffect(() => {
    if (!hint || still) return;
    const nudge = animate(x, [0, 40, 0], { duration: 0.9, delay: 0.7, ease: "easeInOut" });
    return () => nudge.stop();
  }, [hint, still, x]);

  // It must be gone in the 240 ms useQuiz gives it. From rest it accelerates; from the finger it keeps the speed it has.
  useEffect(() => {
    if (!leaving || still) return;
    const thrown = Math.abs(x.get()) > 20;
    animate(x, (leaving === "right" ? 1.1 : -1.1) * window.innerWidth, { duration: 0.24, ease: thrown ? [0.3, 0.4, 0.8, 1] : [0.5, 0, 0.9, 0.7] });
  }, [leaving, still, x]);

  const swipe = useSwipeAnswer(onAnswer, up && !leaving);

  // `drag` itself never changes: a card that became draggable again while the screen is leaving would register with
  // AnimatePresence too late, and the result would never appear. Only the listener is switched.
  const answering = held || !!leaving;
  const place = placeOf(card.tag);
  return (
    <motion.div
      className={`k-face in-${place} ${up ? "k-card" : ""} ${answering ? "is-held" : ""}`}
      {...(up ? { role: "group", "aria-roledescription": "quiz card", "aria-label": text } : { "aria-hidden": true })}
      style={{ x, rotate: still ? 0 : rotate, rotateY: still ? 0 : turn, transformPerspective: 2400 }}
      initial={false}
      animate={{ scale: up || still ? 1 : 0.96, opacity: still && leaving ? 0 : 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 30, opacity: { duration: 0.2 } }}
      drag="x" dragListener={up && !leaving} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.7} dragMomentum={false}
      dragTransition={{ bounceStiffness: 380, bounceDamping: 24 }}
      onDragStart={() => setHeld(true)} {...swipe}
    >
      <Place name={place}>
        <motion.div className="k-figbox" style={{ x: still ? 0 : drift, opacity: answering ? figure : 1 }}>
          <motion.div
            className="k-arrival"
            initial={still ? false : { y: 60, scale: 0.7, rotate: -10, opacity: 0 }}
            animate={up || still ? { y: 0, scale: 1, rotate: 0, opacity: up ? 1 : 0 } : undefined}
            transition={{ type: "spring", stiffness: 300, damping: 17, delay: 0.05, opacity: { duration: 0.12, delay: 0.05 } }}
          >
            <Figure card={card} />
          </motion.div>
        </motion.div>
        {answering && (
          <>
            <motion.div className="k-said is-yes" style={{ opacity: yes, scale: still ? 1 : yesScale }} aria-hidden><div className="k-answer is-yes"><span>{t.swipe.yes}</span></div></motion.div>
            <motion.div className="k-said is-no" style={{ opacity: no, scale: still ? 1 : noScale }} aria-hidden><div className="k-answer is-no"><span>{t.swipe.no}</span></div></motion.div>
          </>
        )}
      </Place>
      <div className="k-ask" data-fit-box>
        <motion.p ref={ref} className="k-title" initial={false} animate={{ opacity: up ? 1 : 0 }} transition={{ duration: 0.16 }}>{text}</motion.p>
      </div>
    </motion.div>
  );
};

/** An answer: a round glass push-button. It lights and grows as the card leans towards it, and steps back when the card goes the other way. */
const Answer = ({ side, lean, onPress }: { side: Direction; lean: MotionValue<number>; onPress: () => void }) => {
  const { t } = useLang();
  const still = useReducedMotion();
  const way = side === "right" ? 1 : -1;
  const pull = useTransform(lean, (v) => Math.max(-1, Math.min(1, (v * way) / 60))); // −1 = the other answer, 1 = this one
  const scale = useTransform(pull, [-1, 0, 1], [0.94, 1, 1.07]);
  const opacity = useTransform(pull, [-1, 0], [0.45, 1]);
  const glow = useTransform(pull, [0, 1], [0, 1]);
  return (
    <motion.div className={`k-reply is-${side}`} style={{ scale: still ? 1 : scale, opacity }}>
      <motion.i aria-hidden style={{ opacity: glow }} />
      <button type="button" className={`k-answer ${side === "right" ? "is-yes" : "is-no"}`} onClick={onPress}>
        <span>{side === "right" ? t.swipe.yes : t.swipe.no}</span>
      </button>
    </motion.div>
  );
};

const Quiz = ({ onComplete, cards: fromDatabase }: { onComplete: (answers: Record<number, boolean>) => void; cards?: QuizCard[] }) => {
  const { t } = useLang();
  const { cards, currentIndex, exitDirection, transitioning, handleSwipe } = useQuiz(onComplete, fromDatabase);
  const still = useReducedMotion();
  const lean = useMotionValue(0);
  const answered = useRef(-1);

  useEffect(() => {
    const back = animate(lean, 0, { duration: 0.25, ease: "easeOut" });
    return () => back.stop();
  }, [currentIndex, lean]);

  // One answer per card, whatever arrives together: a double tap, a tap while the other hand is dragging, or a tap in the
  // instant between useQuiz's timer and the next render (it would answer the old card again and jump over the new one).
  const answer = (direction: Direction) => {
    if (transitioning || answered.current >= currentIndex) return;
    answered.current = currentIndex;
    haptic(direction === "right" ? 45 : 30);
    if (still) lean.set(direction === "right" ? 60 : -60);
    handleSwipe(direction);
  };

  if (!cards[currentIndex]) return null;
  // the next card waits under the current one; the same elements then become the current card, so nothing is loaded or measured late
  const deck = cards.slice(currentIndex, currentIndex + 2).reverse();

  return (
    <main className={`k-screen k-quiz ${isDark(placeOf(cards[currentIndex].tag)) ? "on-dark" : ""}`}>
      <div className="k-deck" aria-live="polite">
        {deck.map((card) => {
          const current = card === cards[currentIndex];
          return (
            <Card
              key={card.id} card={card} up={current || transitioning} leaving={current && transitioning ? exitDirection : undefined}
              hint={current && currentIndex === 0} lean={lean} onAnswer={answer}
            />
          );
        })}
      </div>
      <div className="k-progress" aria-hidden>{cards.map((c, i) => <i key={c.id} className={i <= currentIndex ? "is-in" : ""} />)}</div>
      <div className="k-top"><Brand /><p className="k-count">{t.quiz.questionOf(currentIndex + 1, cards.length)}</p></div>
      <div className="k-foot">
        <Answer side="left" lean={lean} onPress={() => answer("left")} />
        <p className="k-note">{t.quiz.hint}</p>
        <Answer side="right" lean={lean} onPress={() => answer("right")} />
      </div>
    </main>
  );
};

export default Quiz;
