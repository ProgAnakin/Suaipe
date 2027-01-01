/**
 * A product comes down onto its podium: it falls, touches, gives a little, and the podium takes the weight. Transform and opacity
 * only, once, and nothing waits for it.
 */
export function land(box: HTMLElement | null, podium: HTMLElement | null, delay: number) {
  const thing = box?.firstElementChild;
  if (!box || !thing) return;
  const all = { delay, fill: "backwards" as const };
  const foot = "50% 100%";
  thing.animate(
    [
      { transformOrigin: foot, opacity: 0, transform: "translateY(-34%) rotate(-5deg)", easing: "cubic-bezier(.55,0,.9,.6)" },
      { transformOrigin: foot, opacity: 1, offset: 0.2 },
      { transformOrigin: foot, transform: "translateY(0) rotate(0) scale(1)", offset: 0.5, easing: "ease-out" },
      { transformOrigin: foot, transform: "translateY(0) scale(1.035,.95)", offset: 0.62, easing: "ease-in-out" },
      { transformOrigin: foot, transform: "translateY(0) scale(.992,1.012)", offset: 0.8, easing: "ease-in-out" },
      { transformOrigin: foot, transform: "none" },
    ],
    { ...all, duration: 720 },
  );
  // the shadow gathers under it as it comes closer
  const flat = getComputedStyle(box, "::before").transform.replace("none", "");
  box.animate([{ opacity: 0, transform: `${flat} scaleX(.4)` }, { opacity: 1, transform: `${flat} scaleX(1)`, offset: 0.5 }, { opacity: 1 }], { ...all, duration: 720, pseudoElement: "::before" });
  if (!podium) return;
  // the match only: the ring runs from under the product to the edge of the podium
  box.parentElement?.querySelector(".k-chosen")?.animate(
    [{ opacity: 0, transform: "scale(.42)", easing: "cubic-bezier(.15,.7,.3,1)" }, { opacity: 1, offset: 0.08 }, { opacity: 0.9, offset: 0.55 }, { opacity: 0, transform: "none" }],
    { delay: delay + 350, duration: 900, fill: "backwards" },
  );
  const own = getComputedStyle(podium).transform.replace("none", "");
  podium.animate(
    [{ transform: `translateY(0) ${own}`, easing: "ease-out" }, { transform: `translateY(2.2%) ${own}`, offset: 0.35, easing: "ease-in-out" }, { transform: `translateY(0) ${own}` }],
    { delay: delay + 350, duration: 420 },
  );
}
