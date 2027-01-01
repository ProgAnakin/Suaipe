import card from "@/assets/kiosk/card.webp";
import cardBack from "@/assets/kiosk/card-back.webp";
import no from "@/assets/kiosk/btn-no.webp";
import yes from "@/assets/kiosk/btn-yes.webp";
import mail from "@/assets/kiosk/mail.webp";

const topics = Object.values(import.meta.glob<string>(["@/assets/kiosk/t-*.webp", "@/assets/kiosk/r-*.webp", "@/assets/kiosk/rig-*.webp"], { eager: true, import: "default" }));

let kept: HTMLImageElement[] | null = null;

/**
 * The art of the screens to come, fetched and decoded while the kiosk still waits for a finger: a card that arrives before its
 * picture arrives as a bare shadow. The images are kept, so the browser keeps them too.
 */
export function warmArt(): void {
  kept ??= [card, cardBack, no, yes, mail, ...topics].map((src) => {
    const image = new Image();
    image.src = src;
    void image.decode?.().catch(() => { /* not reachable now: the screen asks for it again */ });
    return image;
  });
}
