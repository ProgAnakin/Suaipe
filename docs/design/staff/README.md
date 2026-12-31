# The staff pages

`/manager`, `/stats`, `/consulente`, sign-in, code, new password, no access: one light look, taken from the redesigned kiosk
("Vitrine", `docs/design/vitrine/`) with the show switched off. Made for an iPad held by somebody who has a customer waiting.

## Rules

1. **One level of places.** Products · Customers · Stats · Guides · More, at the top; under 700 px the same five at the bottom.
   A store responsible has History in place of More; a consultant has one place, so no bar.
2. **The title is the filter.** "Products in Milano", "Last 7 days · All stores": blue words with an arrow open a menu.
3. **One surface.** Rows inside a white group (radius 20, no outline, no shadow) on the pale wall. No box inside a box.
4. **One filled button per screen, one red per row, blue only on what can be touched** — never on a price.
5. **Name the store in every write and every delete.** A code, a price or a photo of one store never reads as everybody's.
6. **Nothing moves under the finger.** A paused product stays where it was until the list is read again.
7. **What can be undone is done at once, with Undo. What cannot, or reaches every store, asks** (`useAsk`, never `window.confirm`).
8. **A refused save goes back and says so where it failed.** "Nothing was saved…", and what was typed stays.
9. **Text not saved asks before it is left** (`unsaved.ts`): another place, Back, Esc, closing the tab.
10. **≥ 44 px to touch, text ≥ 15 px (captions 13), no sideways scroll at 320 px.** `e2e/staff-frame.spec.ts` measures it.
11. **Plain English.** store, sign-up, pause, sign out: one thing, one word. No emoji, medals or verdicts; a number is only shown when it is known.
12. **Charts have one colour**, a written number on every bar that matters, today paler and "so far".

## Tokens (`src/staff.css`, section 1)

They are in force only while an element with class `.staff` is in the document (`html:has(.staff)`), under the names Tailwind already
uses, so `text-muted-foreground` and the like work. Without `.staff`, not one value of the kiosk changes — a test compares both looks of it.

| | | contrast on white / wall |
|---|---|---|
| wall `#EDF2FB` · group white · pressed `#F4F7FC` · hairline `#DCE7F7` | surfaces | |
| night `#071A55` | text | 16.3 / 14.5 |
| slate `#33477F` | second line | 8.9 / 8.0 |
| blue `#0A48D8` | what can be touched, bars | 7.2 / 6.4 |
| green `#0B6B3F` · amber `#8A4B00` · red `#B3261E` | valid · careful · wrong or destructive | 6.6 · 6.8 · 6.5 |

Outfit at 34 / 22 / 17 / 15 / 13 px, weights 500 and 600; the answer of Stats is the only bigger number. Margins 44 px, 20 px on a phone.

**Edges.** The page has two left edges: its margin (title, search, groups) and 20 px inside it (what is in a group, and the heading over it). At the right,
what is seen ends on the edge, not its touch area: a switch, three dots, an arrow and blue words are pulled out by their own padding.
Hairlines start under the text and end with the row (`--inset`, `--end`). Gutters: 24 px between cards, 32 px between a list and what is beside it.

## Parts (`src/components/staff/`)

- `StaffShell` the bar, the account, the page · `StaffDoor` everything before the sign-in (small: `/reset-password` carries it into the kiosk's bundle)
- `Layer` **Sheet** (560 px; from the bottom on a phone; Cancel left, Save right, only Done when things save at once), **Dialog** (400 px), **Menu**.
  They trap the focus, close with Esc one at a time and give the focus back
- `parts` Switch, Check, Seg, Field, Input, Area, Pick, Search, Choices, Warn, None (empty), Bones (loading), Pic
- `useAsk` / `unsaved` the questions · `places` who may open what · `days` Today, Yesterday, 24-hour times · `useWide` panel beside the list or sheet

Styles are classes `s-…` in `src/staff.css`, numbered by section; a page takes them before inventing its own.

## Where things are

| Place | Address | Code |
|---|---|---|
| Products of a store, All stores | `/manager?p=products` | `manager/ProductsPage`, `StoreProducts`, `AllProducts`, `ProductPanel`, `ProductForm` |
| Customers and codes | `/manager?p=customers` | `manager/SessionsTab`, `sessions/Ticket` |
| Stats, sign-ups | `/stats`, `/stats?view=signups` | `stats/Dashboard`, `StatsTitle`, `charts`, `SignUps` |
| Guides: writing, reading | `/manager?p=guides`, `/consulente` | `manager/GuideEditorTab`, `consulente/Guides` |
| Quiz questions, E-mail, Staff, History | `/manager?p=cards`, `email`, `staff`, `history` | `manager/QuizCardsTab`, `EmailTemplateTab`, `RolesTab`, `AuditLogTab` |
