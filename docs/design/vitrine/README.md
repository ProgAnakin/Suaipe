# Vitrine: the kiosk's look

One calm building of pale blue plaster, and in every screen another opening in the same wall. The eight glass objects of the topics live in it. The logo is a
signature, small and in a corner.

The first version (`approved.jpg`, 2026-12-25) had the large S behind every screen; the owner liked the blue and was tired of the S. A second one gave every moment a scene and
colours of its own and went too far. This one keeps the first look (palette, cards, glass, buttons) and changes only what is behind the things. Five ways to do that were
drawn; the owner chose two of them together: the building and the topics.

## The building and the topics

| moment | corner of the building (`Building.tsx`) | topics that stand there (`Standing.tsx`) |
|---|---|---|
| attract | a round window lit from behind; its shadow moves, 48 s each way | what else the product on the podium is for, on the floor beside it |
| welcome | a recess above the desk the form lies on | the eight of the questions to come, each on its ledge |
| quiz | one wide recess for the cards; a patch of sun goes one step right with every question | the card's own object, alive (below); a yes stays on the line of steps |
| result | an arch in two steps with one thin line of blue glass, the only accent | the topics that got a yes, round the product |
| success | four low steps to an opening full of light: the way out | the same ones, put down on the white card |
| still there?, loading | wall and floor | |

- The floor is one line across the screen and travels to its height on the next one. Wall, floor and podium are seen by one camera: the pictures are placed in % of the podium's width.
- The pictures hold light and shade only, with transparency: each scene is rendered empty and built, and the difference is kept. There is no edge that could show.
- A piece always **stands** on something. It is put down once, after the product has landed, and then it is still. Where there is no room it is left out, never squeezed in.
- A topic a manager invents has the shopping bag (`t-plain`, `r-plain`) until it gets an object.

## Rules

- **The logo**: small in the corner of every screen; large only when the kiosk is locked, whole and entirely on screen (`e2e/kiosk-layout.spec.ts` checks both).
  The same in pictures (README, marketing): once, small.
- **One product, large, real.** Never a demonstration product; no product known yet → the topic objects.
- **Colours** (`kiosk.css`): logo blue `#0A48D8`, cyan `#4CCAFF`, night `#071A55` (text), `#33477F` (secondary text), light `#DCE7F7`, white. Nothing else.
- **Type**: Outfit 500/600/700, served by the app. Nothing under 16 px, nothing tappable under 48 px.
- **Two layouts per screen**: portrait, and a landscape of its own. Six size classes in `kiosk.css` (one for portrait iPads with Safari's bars); the page never scrolls.
- **Motion** says something, in `transform`/`opacity`/`clip-path` only; never a touch made to wait; Reduce Motion is honoured.
- **Only what is true**: no match %, stars or urgency; a code is mentioned only where the store gives a discount.

## What moves, and what it says

Behind the object of a question (`Scene.tsx`, `scene.css`): one pale line and one light that belong to the topic. Rings where the weight lands, sound from cup to cup, a signal from a pin of the
chip to its pad. They come out after the object, run for at most half of the time and rest. Their rounds are those of the skeletons (`every` in `rigs.ts`): change them together.

The moments of the visit (`moments.css`): the product lands on the podium and the podium takes the weight · the button goes down by itself, "press me" · START with something missing moves exactly
that field · a yes leaves its topic on the line · those topics fly into the reasons of the match · the podium answers the match with a ring, the price follows, the discount comes out of the
price · the discount goes into the envelope, "the code is in the e-mail" (not when the lead waits on the iPad) · a light runs under the address, "check it".

## The live objects of the quiz

On the card that waits for an answer, the topic's object is alive: `LiveIcon.tsx` shows the still picture at once and, when the card has landed, the same object on a
skeleton (`live-icon.ts` draws it, `rigs.ts` says what bends and when). The parts come from the same models as the stills: `3d/rig_bake.py` renders every part with and
without the others and measures its depth, `3d/export_rigs.py` packs them (`rig-<topic>.webp`, `rig-data.json`) and prints how far they are from the still. At rest the two are the
same picture, so **after a change of a model export both** (`export.py`, then `export_rigs.py`). Springs, not key frames: a beat sends them somewhere, they come back by themselves.
It is drawn only while it moves, and a device that cannot keep 30 pictures a second goes back to the stills for good. No WebGL, an unknown topic: the still floats. Reduce Motion, a picture a manager uploaded: the picture, still. `src/__tests__/liveIcon.test.ts` proves that no part tears or folds
and that each is at rest before its next beat. A ninth topic: `t_<name>` in `assets.py`, its parts in `LAYERS` of `rig_bake.py`, a rig in `rigs.ts`.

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

`src/components/kiosk/`: `kiosk.css` + `parts.tsx` + `Topic.tsx` are shared; `Building.tsx` and `Standing.tsx` are the background; every screen has its own `.tsx` + `.css`.
Motion: `motion.css` (passages between screens), `moments.css`, `scene.css`, `land.ts` (the product touching the podium), `src/hooks/useGlide.ts` (what travels from one screen to the next).
Screens use `overflow: clip`: a merely hidden one can be scrolled by the browser and stays crooked.
Pictures: `src/assets/kiosk/`, rendered from `3d/` with Blender's Python module (how to run: top of each file): `assets.py` + `export.py` = the glass objects, the podium, the halves of the S (after
them run `lip.py` once); `building.py` + `export_building.py` = `b-*`; `standing.py` + `export_standing.py` = `r-*`; `rig_bake.py` + `export_rigs.py` = `rig-*`.

**Safari on the iPad paints differently from every other browser we test in** (measured on iPadOS 26.2). Two rules came out of it:
no `drop-shadow()` that reaches past the box of the element that casts it (it is cut there: use `box-shadow`, or a wrapper with room for
the shadow inside, like `.k-shade`); and a card gets a ground of its own under its border image, its art fetched before the screen comes
(`art.ts`). `e2e/ipad/` plays the kiosk in that Safari and photographs every screen: look at the pictures after a change here.

## Switching it on

Off by default (`src/lib/kioskLook.ts`). Per store at build time: `VITE_KIOSK_V2_STORES="milano,lisboa"` or `"all"`. On one device:
open the kiosk once with `?ui=2` (new) or `?ui=1` (old); it is kept in `localStorage.wb_ui`, stronger than the build's setting. `?ui=0` goes back to it.
