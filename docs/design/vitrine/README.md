# Vitrine: the kiosk's look

A walk through places. Every moment of the visit has a place, a light and one thing to press of its own, chosen for what the visitor should feel
there. The logo is a signature, small and in a corner; it is the subject once, at the match.

The first version (`approved.jpg`, 2026-12-25) was one bright showroom with the S behind everything and the same glass bar in the same spot on every screen.
The owner found it repetitive, and it was: a logo on every wall is not an identity. The glass, the type and the objects stayed; the room did not.

## The places

| moment | place | feeling | what is pressed |
|---|---|---|---|
| attract | a shop window at night, five lit niches with the shop's own products | curiosity | a round bell, like the one on a counter |
| welcome | a room in the morning sun | calm, trust | the lower edge of the card itself |
| quiz | eight places, one per topic: running track, sound, yellow stairs, water, evening sky, circuit, desert room, dunes at night | play, surprise | two round buttons, No and Yes |
| result | the halves of the S meet once, then a lit door with the product in it | "this is the one" | a yellow coupon |
| success | a coral room, a counter that prints a ticket | done, carried along | a quiet outlined pill |
| still there? | dunes at night, the seconds are the moon | no hurry | the same pill |
| loading, locked | night and the whole S | the brand, alone | nothing |

The next screen opens as a circle from the button that was pressed. PIN and staff overlay: a pale room without the S.

## Rules

- **One feeling, one place, one thing to press per screen.** Two screens in a row share neither ground nor shape of button. A new screen gets a place, not a background.
- **The logo**: small in the corner; large only at the match, while loading and when the kiosk is locked. Wherever it is large it is whole and entirely on screen
  (`e2e/kiosk-layout.spec.ts` checks both). The same in pictures (README, marketing): once, small.
- **One product, large, real.** Never a demonstration product; no product known yet → the topic objects.
- **Material**: blue glass = the topics and the logo. Everything else belongs to its place.
- **Colours** (`kiosk.css`): logo blue `#0A48D8`, cyan `#4CCAFF`, night `#071A55` (text), `#33477F` (secondary text), light `#DCE7F7`, white; the warm half, only in places
  and on the coupon: coral, tangerine, sun yellow, sand. Words are night on a light place and white on a dark one (`isDark` in `places.ts`), never in between.
- **Type**: Outfit 500/600/700, served by the app. Nothing under 16 px, nothing tappable under 48 px.
- **Two layouts per screen**: portrait, and a landscape of its own. Six size classes in `kiosk.css` (one for portrait iPads with Safari's bars); the page never scrolls.
- **Motion** says something: the place comes from under the finger, the object of a topic moves as that thing moves, the halves meet because it is a match, the ticket is printed because
  the code is on its way. `transform`/`opacity`/`clip-path` only, never a touch made to wait, Reduce Motion is honoured.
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

`src/components/kiosk/`: `kiosk.css` + `parts.tsx` + `Topic.tsx` are shared; `places.ts` says which place belongs to which topic, `Place.tsx` draws it; every screen has its own `.tsx` + `.css`.
Motion: `motion.css` (all keyframes), `Sculpture.tsx` (the two halves, and their meeting), `Frame.tsx` (the circle a screen opens from), `land.ts` (the product touching the podium),
`src/hooks/useGlide.ts` (what travels from one screen to the next). Screens use `overflow: clip`: a merely hidden one can be scrolled by the browser and stays crooked.
Pictures: `src/assets/kiosk/`, rendered from `3d/` with Blender's Python module: `assets.py` + `export.py` = the glass objects, the halves, the podium; `worlds.py` + `export_worlds.py` = the
places (`w-*`, with their object `o-*` as a layer of its own that can move), the rooms, the niches and the two buttons (how to run: top of each file). A new topic needs a `t_<name>` in `assets.py`,
a place in `worlds.py` and a line in `places.ts`; until then it stands in the plain blue place. After an export of the two halves, run `3d/lip.py` once.

**Safari on the iPad paints differently from every other browser we test in** (measured on iPadOS 26.2). Two rules came out of it:
no `drop-shadow()` that reaches past the box of the element that casts it (it is cut there: use `box-shadow`, or a wrapper with room for
the shadow inside, like `.k-shade`); and a card gets a ground of its own under its border image, its art fetched before the screen comes
(`art.ts`). `e2e/ipad/` plays the kiosk in that Safari and photographs every screen: look at the pictures after a change here.

## Switching it on

Off by default (`src/lib/kioskLook.ts`). Per store at build time: `VITE_KIOSK_V2_STORES="milano,lisboa"` or `"all"`. On one device:
open the kiosk once with `?ui=2` (new) or `?ui=1` (old); it is kept in `localStorage.wb_ui`, stronger than the build's setting. `?ui=0` goes back to it.
