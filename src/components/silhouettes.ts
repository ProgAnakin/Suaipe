/** The outlines of nine gadgets (viewBox 0 0 48 48, stroke only) that drift behind the attract and the welcome screen. */
export const SILHOUETTES = {
  smartwatch: "M17 6h14v5H17z M17 37h14v5H17z M14 11h20a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V14a3 3 0 0 1 3-3z M24 20v5l4 2",
  massageGun: "M15 8h8a4 4 0 0 1 4 4v9h8a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-8v6a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z M27 21h12",
  ledMask:    "M9 22c0-9 7-16 15-16s15 7 15 16v4c0 10-6 17-15 18-9-1-15-8-15-18v-4z M17 22a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0z M26 22a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0z M20 33c2 2 6 2 8 0 M11 18l-4-6 M37 18l4-6",
  headphones: "M9 26V19a15 15 0 0 1 30 0v7 M9 22v12a4 4 0 0 0 4 4h2V22H9z M39 22v16h-2a4 4 0 0 1-4-4V22h6z",
  powerbank:  "M17 4h14a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z M21 13h6 M21 19h6 M21 25h4 M24 35a2 2 0 1 0 0 4 2 2 0 0 0 0-4 M21 1h6v3h-6z",
  bigSpeaker: "M8 7h32a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4z M24 14a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M24 19a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M8 36a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  miniSpeaker:"M14 12h20a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z M24 17a7 7 0 1 0 0 14 7 7 0 0 0 0-17z M24 21a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M8 18v12 M40 18v12 M19 6l-4 6 M29 6l4 6",
  projector:  "M6 17h30a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4z M36 21v6l10-4-10-2v0z M12 21a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M20 22h10 M20 26h8 M14 11l-2-7 M20 11v-7 M28 11l2-7 M14 37l-2 7 M28 37l2 7",
  airtag:     "M24 6a18 18 0 1 0 0 36A18 18 0 0 0 24 6z M24 14a10 10 0 1 0 0 20A10 10 0 0 0 24 14z M24 20a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M24 6v4 M24 38v4 M6 24h4 M38 24h4",
} as const;

export type Silhouette = keyof typeof SILHOUETTES;
