import { useEffect, useState } from "react";
import { Topic } from "@/components/kiosk/Topic";
import type { QuizCard } from "@/data/quiz-cards";
import { newLook } from "./quizCards";

/** What the customer sees on the card: the picture somebody uploaded, else the glass object of the new look or the emoji of the old one. */
export const CardFigure = ({ card, className = "" }: { card: Pick<QuizCard, "image_url" | "emoji" | "tag">; className?: string }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [card.image_url]);
  if (card.image_url && !broken) return <img src={card.image_url} alt="" className={`s-pic ${className}`} onError={() => setBroken(true)} />;
  return newLook() ? <Topic tag={card.tag} className={`s-pic ${className}`} /> : <span className={`s-pic s-emoji ${className}`} aria-hidden>{card.emoji || "❓"}</span>;
};
