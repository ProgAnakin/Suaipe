# Pictures for social media

Twenty-five pictures in Portuguese (`pt/`), Italian (`it/`) and English (`en/`), made to earn a conversation with somebody who has a shop and is not looking for an app.
Each picture has **one idea, one ground, one light**, and starts from something heard behind every counter: *"just looking"*. The words to post with them are in [`captions.md`](captions.md).

| file | size | idea | job |
|---|---|---|---|
| `eyes` · `story-eyes` | 1080 × 1350 · 1920 | "Just looking": the O's of the sentence are eyes, all on the same product | stop: "that is my shop" |
| `help` · `story-help` | 1080 × 1350 · 1920 | "Can I help you?": the No button is worn to the metal, the Yes still has its film | overturn a habit |
| `looking-1` … `7` | 1080 × 1350 | carousel: from "just looking" to "this one", with the app's real screens | explain and ask for a message |
| `swipe-1` · `2` | 1080 × 1350 | "Swipe.": the reader's thumb does what the customer's does | let them try it |
| `tablet-1` · `2` | 1080 × 1350 | the tablet that holds up a cup, then starts a conversation | something they already own |
| `ask-1` … `4` | 1080 × 1350 | what nobody asked the person who has just left; the kiosk's own places | show the product's face |
| `maybe` | 1080 × 1350 | the word MAYBE casts the shadow YES | brand |
| `choosing` | 1080 × 1350 | ten dark niches, one lit | name the cause |
| `receipt` | 1080 × 1350 | eight answers add up to one product | explain in one look |
| `story-bag` | 1080 × 1920 | "I'll take it", written on the bag | story that asks for a reply |
| `link` · `cover` | 1200 × 627 · 1584 × 396 | a shared link; the cover of a LinkedIn profile | |

## In which order

`eyes` first, then `help`, the `looking` carousel, `choosing`, `swipe`, `tablet`, `ask`, `maybe`, `receipt`: no two neighbours in the feed have the same ground. Three a week is a workable pace; the
stories go out the day after their post. Compare each post with the median of your own last ten: **sends and saves** for the first ones, **messages received** for the carousel. Likes say nothing here.

Ask for one thing per picture. The carousel asks for a word by direct message (LOJA, NEGOZIO, SHOP): somebody has to answer it the same day. If nobody can, leave `looking-7` out.

## What they may say

- Only what the app does today. No sales figures, no customers' opinions, no urgency. "Discover a product", never "sell more".
- The contact always goes with the consent: "only of those who gave consent". The consent covers the product and its code, **not** newsletters or campaigns: never promise a mailing list.
- `looking-3` and `story-bag` say that the photograph is AI-generated; the pictures with a screen say that it is real, with sample data. Keep these lines.
- The products are the demo catalogue's, invented brands included. A shop's own pictures should show its own products.
- The screens are the new look, which ships switched off: turn it on ([how](../design/vitrine/README.md#switching-it-on)) before showing them as "what is in the shops".
- The Portuguese is Brazilian. For Portugal: "Estou só a ver, obrigado." and "por mensagem" instead of "no direct".

## How they are made

`npm run docs:marketing` photographs the real app, then every picture. The words are in `kit/copy.js`, the pictures in `kit/pieces.js`; `PIECES=eyes,help` makes only those, `KIT_ONLY=1` keeps the
screens of the last run. `maybe`, `choosing`, `receipt` and `swipe` stand on light-traced sets: `node docs/marketing/kit/sets/make.cjs` (its first lines say how; several minutes each, only after a change of their words).
