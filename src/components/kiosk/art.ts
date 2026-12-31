import no from "@/assets/kiosk/disc-no.webp";
import yes from "@/assets/kiosk/disc-yes.webp";
import counter from "@/assets/kiosk/room-counter.webp";
import door from "@/assets/kiosk/room-door.webp";
import morning from "@/assets/kiosk/room-morning.webp";
import low from "@/assets/kiosk/s-low.webp";
import top from "@/assets/kiosk/s-top.webp";

const places = Object.values(import.meta.glob<string>("@/assets/kiosk/[wo]-*.webp", { eager: true, import: "default" }));

let kept: HTMLImageElement[] | null = null;

/**
 * The art of the screens to come, fetched and decoded while the kiosk still waits for a finger: a question must not arrive before
 * its place does. The images are kept, so the browser keeps them too.
 */
export function warmArt(): void {
  kept ??= [morning, no, yes, ...places, top, low, door, counter].map((src) => {
    const image = new Image();
    image.src = src;
    void image.decode?.().catch(() => { /* not reachable now: the screen asks for it again */ });
    return image;
  });
}
