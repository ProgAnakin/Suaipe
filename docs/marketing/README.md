# Pictures for social media

Five pictures in Portuguese (`pt/`), Italian (`it/`) and English (`en/`), for people who have a shop and are not looking for an app. The words to post with them are in [`captions.md`](captions.md).

| file | size | idea | job |
|---|---|---|---|
| `eyes` · `story-eyes` | 1080 × 1350 · 1920 | "Just looking": the O's of the sentence are eyes, all on the same product | stop: "that is my shop" |
| `help` | 1080 × 1350 | "Can I help you?": the No button is worn to the metal, the Yes still has its film | overturn a habit |
| `ask` | 1080 × 1350 | "Just ask.": the app itself, a question and the match | show the product |
| `link` | 1200 × 627 | "Just looking." → "This one!" | the picture of a shared link |

Post `eyes` first, then `help`, then `ask`.

## What they may say

- Only what the app does today: 8 yes-or-no questions on the shop's iPad, one product of that shop, a code by e-mail. No results, no customers' opinions, no urgency.
- `ask` says that the screens are real, with sample data. Keep that line. The products are the demo catalogue's; a shop's own pictures should show its own products.
- The screens are the new look, which ships switched off: turn it on ([how](../design/vitrine/README.md#switching-it-on)) before showing them as "what is in the shops".
- The Portuguese is Brazilian. For Portugal: "Estou só a ver."

## How they are made

`npm run docs:marketing` photographs the real app, then every picture. The words are in `kit/copy.js`, the pictures in `kit/pieces.js`; `PIECES=eyes,help` makes only those, `KIT_ONLY=1` keeps the
screens of the last run.
