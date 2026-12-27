import { useCallback, useRef, useState } from "react";
import { questions } from "@/data/questions";
import { questionsToCards, type QuizCard } from "@/data/quiz-cards";
import { useSound } from "@/hooks/useSound";

/** The eight answers: which card is up, what was said so far, and one answer per card however fast the taps come. */
export function useQuiz(onComplete: (answers: Record<number, boolean>) => void, fromDatabase?: QuizCard[]) {
  // Fall back to static questions when no DB cards are provided
  const cards = fromDatabase && fromDatabase.length > 0 ? fromDatabase : questionsToCards(questions);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  const [exitDirection, setExitDirection] = useState<"left" | "right" | undefined>(undefined);
  const [transitioning, setTransitioning] = useState(false);
  const transitioningRef = useRef(false);
  /** the last card that got its answer: a finger that started on a card already leaving still speaks for THAT card, not for the next one */
  const answeredRef = useRef(-1);
  const { play } = useSound();

  const handleSwipe = useCallback((direction: "left" | "right") => {
    if (transitioningRef.current || answeredRef.current >= currentIndex) return;
    answeredRef.current = currentIndex;
    transitioningRef.current = true;
    setTransitioning(true);
    setExitDirection(direction);
    play(direction === "right" ? "swipe_yes" : "swipe_no");

    const card = cards[currentIndex];
    const newAnswers = { ...answers, [card.id]: direction === "right" };
    setAnswers(newAnswers);

    if (currentIndex + 1 >= cards.length) {
      setTimeout(() => {
        transitioningRef.current = false;
        setTransitioning(false);
        onComplete(newAnswers);
      }, 240);
    } else {
      setTimeout(() => {
        setExitDirection(undefined);
        setCurrentIndex((i) => i + 1);
        transitioningRef.current = false;
        setTransitioning(false);
      }, 240);
    }
  // `play` (from useSound) is a stable callback and intentionally omitted;
  // adding it would re-create handleSwipe on every render and reset the
  // ref-based transitioning guard above.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, answers, cards, onComplete]);

  return { cards, currentIndex, exitDirection, transitioning, handleSwipe };
}
