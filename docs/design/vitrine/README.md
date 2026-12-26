# Vitrine: the kiosk's look

Approved by the owner on 2026-12-25 out of five proposals (`approved.jpg`). A bright showroom in which the logo is the
architecture: the S stands in the room as blue glass, the product on a white podium in front of it, the buttons are bars of the
same glass cut at the logo's angle, the questions are thick white cards with a glass sheet behind them.

It replaces the flat proposal of the same week (`docs/design/kiosk-v2`), rejected as poor: it borrowed the logo's colours
but not its material.

## Rules

- **Material, not outlines.** Glass = the logo, what can be tapped, the topics. White plaster = what carries things (podium, card).
  Everything else is type on the wall.
- **One product, large, real.** Never a demonstration product; no product known yet → the topic objects.
- **Colours** (`kiosk.css`): light `#DCE7F7`, white, logo blue `#0A48D8`, cyan `#4CCAFF`, night `#071A55` (text), `#33477F` (secondary text).
- **Type**: Outfit 500/600/700, served by the app. Nothing under 16 px, nothing tappable under 48 px.
- **Two layouts per screen**: portrait, and a landscape of its own. Six size classes in `kiosk.css` (one for portrait iPads with Safari's bars); the page never scrolls.
- **Motion** says something, and it comes from the logo: the S is two halves that fit. On the attract screen it opens and the next product comes out of it;
  during the questions the halves stand apart, one for each answer; on the result they close, and that is the match. Between two screens the S, the podium and the
  product travel to their new place instead of being replaced. Each topic object has a movement of its own.
  `transform`/`opacity` only, never a touch made to wait, Reduce Motion is honoured.
- **Only what is true**: no match %, stars or urgency; a code is mentioned only where the store gives a discount.

## Where it lives

`src/components/kiosk/`: `kiosk.css` + `parts.tsx` + `Topic.tsx` are shared; every screen has its own `.tsx` + `.css`.
Motion: `motion.css` (all keyframes), `Sculpture.tsx` (the two halves), `Frame.tsx` (coming and going of a screen), `land.ts` (the product touching the podium),
`src/hooks/useGlide.ts` (what travels from one screen to the next). Screens use `overflow: clip`: a merely hidden one can be scrolled by the browser and stays crooked.
Pictures: `src/assets/kiosk/`, rendered from `3d/` (Blender's Python module; how to run: top of `3d/assets.py`). A new topic needs one
`t_<name>` function there, one line in `export.py` and one in `Topic.tsx`; until then it shows half of the S.

**Safari on the iPad paints differently from every other browser we test in** (measured on iPadOS 26.2). Two rules came out of it:
no `drop-shadow()` that reaches past the box of the element that casts it (it is cut there: use `box-shadow`, or a wrapper with room for
the shadow inside, like `.k-shade`); and a card gets a ground of its own under its border image, its art fetched before the screen comes
(`art.ts`). `e2e/ipad/` plays the kiosk in that Safari and photographs every screen: look at the pictures after a change here.

## Switching it on

Off by default (`src/lib/kioskLook.ts`). Per store at build time: `VITE_KIOSK_V2_STORES="milano,lisboa"` or `"all"`. On one device:
open the kiosk once with `?ui=2` (new) or `?ui=1` (old); it is kept in `localStorage.wb_ui`, stronger than the build's setting. `?ui=0` goes back to it.
