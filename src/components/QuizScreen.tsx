import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import SwipeCard from "./SwipeCard";
import SwipeTutorial from "./SwipeTutorial";
import QuizBackground from "./QuizBackground";
import type { QuizCard } from "@/data/quiz-cards";
import { useQuiz } from "@/hooks/useQuiz";
import { useLang } from "@/i18n/LanguageContext";
import { haptic } from "@/lib/haptic";

interface QuizScreenProps {
  onComplete: (answers: Record<number, boolean>) => void;
  cards?: QuizCard[];
}

const QuizScreen = ({ onComplete, cards: cardsProp }: QuizScreenProps) => {
  const { t } = useLang();
  const { cards, currentIndex, exitDirection, transitioning, handleSwipe } = useQuiz(onComplete, cardsProp);
  const [showTutorial, setShowTutorial] = useState(true);

  const card = cards[currentIndex];
  if (!card) return null;

  return (
    // Three rows that share the height: the card gets what the header and the buttons leave. It used to be 600 px tall whatever
    // the screen, and on an iPad mini in landscape it lay over half of both answer buttons.
    <div className="relative flex h-dvh flex-col items-center gap-6 px-6 pb-8 pt-8 short:gap-4 short:pb-5 short:pt-5">
      <QuizBackground />

      {showTutorial && <SwipeTutorial onDismiss={() => setShowTutorial(false)} />}

      {/* Progress */}
      <div className="relative z-10 w-full shrink-0">
        <div className="mx-auto flex max-w-[420px] flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-lg font-semibold text-foreground">
              {t.quiz.questionOf(currentIndex + 1, cards.length)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full gradient-primary"
              initial={{ width: `${(Math.max(0, currentIndex - 1) / cards.length) * 100}%` }}
              animate={{ width: `${(currentIndex / cards.length) * 100}%` }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </div>
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {cards.map((_, idx) => (
              <motion.div
                key={idx}
                className="rounded-full bg-primary"
                animate={{
                  width: idx === currentIndex ? 20 : 6,
                  height: 6,
                  opacity: idx <= currentIndex ? 1 : 0.3,
                }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Card */}
      <div aria-live="polite" className="relative min-h-0 w-full flex-1">
      <AnimatePresence custom={exitDirection}>
        <SwipeCard
          key={currentIndex}
          card={card}
          onSwipe={handleSwipe}
          exitDirection={exitDirection}
        />
      </AnimatePresence>
      </div>

      {/* Buttons */}
      <div
        className="relative z-10 flex w-full max-w-[420px] shrink-0 items-center justify-center gap-4"
        style={{ pointerEvents: transitioning ? "none" : "auto", opacity: transitioning ? 0.4 : 1, transition: "opacity 0.15s" }}
      >
        {/* NO */}
        <motion.button
          onClick={() => { haptic(30); handleSwipe("left"); }}
          className="flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-destructive/55 bg-destructive/10 text-destructive backdrop-blur-sm"
          style={{ boxShadow: "0 0 20px hsl(0 84% 60% / 0.18), inset 0 0 10px hsl(0 84% 60% / 0.06)" }}
          whileTap={{ scale: 0.90, boxShadow: "0 0 52px hsl(0 84% 60% / 0.72), inset 0 0 20px hsl(0 84% 60% / 0.32)" }}
        >
          <ChevronsLeft className="h-6 w-6 flex-shrink-0" strokeWidth={2.5} />
          <span className="text-xl font-black tracking-wide">{t.swipe.no}</span>
        </motion.button>

        {/* YES */}
        <motion.button
          onClick={() => { haptic(45); handleSwipe("right"); }}
          className="flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-success/55 bg-success/10 text-success backdrop-blur-sm"
          style={{ boxShadow: "0 0 20px hsl(168 76% 42% / 0.18), inset 0 0 10px hsl(168 76% 42% / 0.06)" }}
          whileTap={{ scale: 0.90, boxShadow: "0 0 52px hsl(168 76% 42% / 0.72), inset 0 0 20px hsl(168 76% 42% / 0.32)" }}
        >
          <span className="text-xl font-black tracking-wide">{t.swipe.yes}</span>
          <ChevronsRight className="h-6 w-6 flex-shrink-0" strokeWidth={2.5} />
        </motion.button>
      </div>
      <p className="relative z-10 -mt-2 shrink-0 text-balance text-center text-base text-muted-foreground">{t.quiz.hint}</p>
    </div>
  );
};

export default QuizScreen;
