import audio from "@/assets/kiosk/t-audio.webp";
import plain from "@/assets/kiosk/t-plain.webp";
import productivity from "@/assets/kiosk/t-productivity.webp";
import recovery from "@/assets/kiosk/t-recovery.webp";
import sport from "@/assets/kiosk/t-sport.webp";
import style from "@/assets/kiosk/t-style.webp";
import tech from "@/assets/kiosk/t-tech.webp";
import travel from "@/assets/kiosk/t-travel.webp";
import wellness from "@/assets/kiosk/t-wellness.webp";

/** The eight topics of the quiz as objects made of the logo's blue glass (docs/design/vitrine: how they are rendered). */
const OBJECTS = new Map(Object.entries({ audio, productivity, recovery, sport, style, tech, travel, wellness }));

/** A topic the objects do not cover (a tag a manager invented) gets the plain piece, half of the logo's S. */
export const Topic = ({ tag, className = "k-tag" }: { tag: string; className?: string }) => (
  <img aria-hidden alt="" draggable={false} className={className} src={OBJECTS.get(tag) ?? plain} />
);
