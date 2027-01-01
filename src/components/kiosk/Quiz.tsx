import "./quiz.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { resolveCardText, type QuizCard } from "@/data/quiz-cards";
import { useFitText } from "@/hooks/useFitText";
import { useGlide } from "@/hooks/useGlide";
import { useQuiz } from "@/hooks/useQuiz";
import { useSwipeAnswer } from "@/hooks/useSwipeAnswer";
import { useLang } from "@/i18n/LanguageContext";
import { haptic } from "@/lib/haptic";
import { Building } from "./Building";
import { LiveIcon } from "./LiveIcon";
import { Brand } from "./parts";
import { Scene } from "./Scene";
import { Topic } from "./Topic";

type Direction = "left" | "right";

/**
 * The topic as a glass object — or the picture a manager uploaded for this card. The card's emoji is not used.
 * Those uploads are always stored as PNG, with or without a background, so the file name does not tell a cut-out from a
 * photo: the picture's box is the picture itself and its shadow follows whatever is opaque, which suits both.
 */
const Figure = ({ card, live, x }: { card: QuizCard; live: boolean; x: MotionValue<number> }) => {
  const [ratio, setRatio] = useState(1);
  const [broken, setBroken] = useState(false);
  return card.image_url && !broken
    ? <span className="k-shade">
        <img
          className={`k-fig is-upload ${ratio > 1 ? "is-wide" : ""}`} style={{ "--ratio": ratio } as CSSProperties} src={card.image_url} alt="" draggable={false}
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / (e.currentTarget.naturalHeight || 1))} onError={() => setBroken(true)}
        />
      </span>
    : <LiveIcon tag={card.tag} live={live} x={x} />;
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
  const rotate = useTransform(x, [-1200, -300, 0, 300, 1200], [-20, -10, 0, 10, 20]);
  const turn = useTransform(x, [-420, 0, 420], [-24, 0, 24]); // the side it is pushed to goes back into the room
  // an answer counts from 85 px of finger, which the elastic turns into 60 px of card: the answer is solid by then
  const yes = useTransform(x, [12, 56], [0, 1]);
  const no = useTransform(x, [-56, -12], [1, 0]);
  const yesScale = useTransform(yes, [0, 1], [0.7, 1]);
  const noScale = useTransform(no, [0, 1], [0.7, 1]);
  const figure = useTransform(x, [-50, -12, 12, 50], [0, 1, 1, 0]); // the answer takes the object's place
  const drift = useTransform(x, [-200, 200], [-26, 26]); // the object stands in front of the card: it moves a little more
  const depth = useTransform(x, [-200, 200], [12, -12]); // and what is behind the object a little less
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
  return (
    <motion.div
      className={`k-face ${up ? "k-card" : ""}`} data-fit-box
      {...(up ? { role: "group", "aria-roledescription": "quiz card", "aria-label": text } : { "aria-hidden": true })}
      style={{ x, rotate: still ? 0 : rotate, rotateY: still ? 0 : turn, transformPerspective: 1500 }}
      initial={false}
      animate={{ scale: up || still ? 1 : 0.94, opacity: still && leaving ? 0 : 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 24, opacity: { duration: 0.2 } }}
      drag="x" dragListener={up && !leaving} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.7} dragMomentum={false}
      dragTransition={{ bounceStiffness: 380, bounceDamping: 24 }}
      onDragStart={() => setHeld(true)} {...swipe}
    >
      <div className="k-art">
        <motion.div className="k-scene" style={{ x: still ? 0 : depth, opacity: answering ? figure : 1 }}><Scene tag={card.image_url ? undefined : card.tag} /></motion.div>
        <motion.div className="k-figbox" style={{ x: still ? 0 : drift, opacity: answering ? figure : 1 }}>
          <motion.div
            className="k-arrival"
            initial={still ? false : { y: 70, scale: 0.6, rotate: -16, opacity: 0 }}
            animate={up || still ? { y: 0, scale: 1, rotate: 0, opacity: up ? 1 : 0 } : undefined}
            transition={{ type: "spring", stiffness: 300, damping: 17, delay: 0.05, opacity: { duration: 0.12, delay: 0.05 } }}
          >
            <Figure card={card} live={up && !leaving} x={x} />
          </motion.div>
        </motion.div>
        {answering && (
          <>
            <motion.div className="k-said is-yes" style={{ opacity: yes, scale: still ? 1 : yesScale }} aria-hidden><div className="k-answer is-yes"><span>{t.swipe.yes}</span></div></motion.div>
            <motion.div className="k-said is-no" style={{ opacity: no, scale: still ? 1 : noScale }} aria-hidden><div className="k-answer is-no"><span>{t.swipe.no}</span></div></motion.div>
          </>
        )}
      </div>
      <motion.p ref={ref} className="k-title" initial={false} animate={{ opacity: up ? 1 : 0 }} transition={{ duration: 0.16 }}>{text}</motion.p>
    </motion.div>
  );
};

/** An answer button. It lights and grows as the card leans towards it, and steps back when the card goes the other way. */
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

/** A topic the visitor said yes to: it waits on the line of steps and goes from there into the reasons of the match. */
const Pick = ({ tag }: { tag: string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useGlide(ref, `topic-${tag}`);
  return <span className="k-pick"><span ref={ref}><Topic tag={tag} /></span></span>;
};

const Quiz = ({ onComplete, cards: fromDatabase }: { onComplete: (answers: Record<number, boolean>) => void; cards?: QuizCard[] }) => {
  const { t } = useLang();
  const { cards, currentIndex, exitDirection, transitioning, handleSwipe } = useQuiz(onComplete, fromDatabase);
  const still = useReducedMotion();
  const lean = useMotionValue(0);
  const behind = useTransform(lean, [-300, 300], [8.5, 2.5]); // the glass behind gives way a little, against the card
  const answered = useRef(-1);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());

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
    if (direction === "right") setPicked((all) => new Set(all).add(currentIndex));
    if (still) lean.set(direction === "right" ? 60 : -60);
    handleSwipe(direction);
  };

  if (!cards[currentIndex]) return null;
  // the next card waits under the current one; the same elements then become the current card, so nothing is loaded or measured late
  const deck = cards.slice(currentIndex, currentIndex + 2).reverse();

  return (
    <main className="k-screen k-quiz">
      <div className="k-top"><Brand /><p className="k-count">{t.quiz.questionOf(currentIndex + 1, cards.length)}</p></div>
      <Building place="wall" sun={currentIndex / Math.max(1, cards.length - 1)} />
      <div className={`k-deck ${transitioning && currentIndex + 1 === cards.length ? "is-over" : ""}`} aria-live="polite">
        <motion.div className="k-behind" style={{ rotate: still ? 5.5 : behind }} aria-hidden />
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
      <Answer side="left" lean={lean} onPress={() => answer("left")} />
      <Answer side="right" lean={lean} onPress={() => answer("right")} />
      <div className="k-foot">
        <div className="k-steps" aria-hidden>
          <div className="k-progress">{cards.map((c, i) => <i key={c.id} className={i > currentIndex ? "" : i === currentIndex && !transitioning ? "is-in is-now" : "is-in"} />)}</div>
          <div className="k-picks">{cards.map((c, i) => <i key={c.id}>{picked.has(i) && <Pick tag={c.tag} />}</i>)}</div>
        </div>
        <p className="k-note">{t.quiz.hint}</p>
      </div>
    </main>
  );
};

export default Quiz;
