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
- **Motion** says something, and it comes from the logo: the S is two halves that fit. On the attract screen it parts and the next product comes out of it;
  during the questions the halves leave the room, one on each side; on the result they come back and close, and that is the match. Between two screens the S, the podium and the
  product travel to their new place instead of being replaced. Each topic object has a movement of its own.
  `transform`/`opacity` only, never a touch made to wait, Reduce Motion is honoured.
- **The logo is whole or absent.** Wherever the S rests it is closed and entirely on screen; a product or a card may stand before it, the edge of the screen may not cut it.
  In view it parts by 4 % of its width at most: beyond that it reads as broken. `e2e/kiosk-layout.spec.ts` checks it on every screen and size. The same holds for pictures of it (README, marketing).
- **Only what is true**: no match %, stars or urgency; a code is mentioned only where the store gives a discount.

## Spacing and type

Tokens at the top of `kiosk.css`; a new screen uses them and brings no distance of its own.

- **Distances**: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 (`--s1` … `--s8`). Inside a thing (icon to word, label to field, field to its message) 8 or 12; between two
  things of a group `--gap`; between groups at least 24. A distance inside a group is always smaller than the one around it.
- **One left edge**: everything starts at `--m`, and ends at `--m` from the right. Two edges are the same or at least 16 px apart: 4 px looks like a mistake.
  What is wider than it looks (a link, a language, an icon with the room a finger needs) hangs over the edge by its padding, so that the letters stand on it.
- **Main button → line below**: `--under`. **Last line → edge of the screen**: `--foot`. The same on every screen.
- **Width of a set**: bar, card and answers of one screen share one width.
- **Letters**: the larger, the closer. Titles `--track` / `--lh-title`, prices and figures -.025em and line 1, button -.02em, text 0 and line 1.35. Never letter-spacing in `em` on a
  parent whose child has another size (cents, %, a unit): the child inherits *pixels*; give it its own.
- **Optical**: a large title hangs by `--hang`; a centred word with positive letter-spacing gives the last space back (`margin-right: -tracking`); the label of a bar with a cut end is
  centred on what can be seen of it.

## Where it lives

`src/components/kiosk/`: `kiosk.css` + `parts.tsx` + `Topic.tsx` are shared; every screen has its own `.tsx` + `.css`.
Motion: `motion.css` (all keyframes), `Sculpture.tsx` (the two halves), `Frame.tsx` (coming and going of a screen), `land.ts` (the product touching the podium),
`src/hooks/useGlide.ts` (what travels from one screen to the next). Screens use `overflow: clip`: a merely hidden one can be scrolled by the browser and stays crooked.
Pictures: `src/assets/kiosk/`, rendered from `3d/` (Blender's Python module; how to run: top of `3d/assets.py`). A new topic needs one
`t_<name>` function there, one line in `export.py` and one in `Topic.tsx`; until then it shows the S. After an export of the two halves, run `3d/lip.py` once.

**Safari on the iPad paints differently from every other browser we test in** (measured on iPadOS 26.2). Two rules came out of it:
no `drop-shadow()` that reaches past the box of the element that casts it (it is cut there: use `box-shadow`, or a wrapper with room for
the shadow inside, like `.k-shade`); and a card gets a ground of its own under its border image, its art fetched before the screen comes
(`art.ts`). `e2e/ipad/` plays the kiosk in that Safari and photographs every screen: look at the pictures after a change here.

## Switching it on

Off by default (`src/lib/kioskLook.ts`). Per store at build time: `VITE_KIOSK_V2_STORES="milano,lisboa"` or `"all"`. On one device:
open the kiosk once with `?ui=2` (new) or `?ui=1` (old); it is kept in `localStorage.wb_ui`, stronger than the build's setting. `?ui=0` goes back to it.
