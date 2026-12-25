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
- **Two layouts per screen**: portrait, and a landscape of its own. Five size classes in `kiosk.css`; the page never scrolls.
- **Motion** says something: the product lands, the card follows the finger, the chosen answer lights up. `transform`/`opacity` only; Reduce Motion is honoured.
- **Only what is true**: no match %, stars or urgency; a code is mentioned only where the store gives a discount.

## Where it lives

`src/components/kiosk/`: `kiosk.css` + `parts.tsx` + `Topic.tsx` are shared; every screen has its own `.tsx` + `.css`.
Pictures: `src/assets/kiosk/`, rendered from `3d/` (Blender's Python module; how to run: top of `3d/assets.py`). A new topic needs one
`t_<name>` function there, one line in `export.py` and one in `Topic.tsx`; until then it shows half of the S.

## Switching it on

Off by default (`src/lib/kioskLook.ts`). Per store at build time: `VITE_KIOSK_V2_STORES="milano,lisboa"` or `"all"`. On one device:
`localStorage.wb_ui = "2"` (new) or `"1"` (old), stronger than the build's setting.
