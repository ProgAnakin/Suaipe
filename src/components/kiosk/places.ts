import boxes from "./places-boxes.json";

const pictures = (files: Record<string, string>) => new Map(Object.entries(files).map(([path, url]) => [/-(\w+)\.webp$/.exec(path)![1], url]));
export const VIEWS = pictures(import.meta.glob<string>("@/assets/kiosk/w-*.webp", { eager: true, import: "default" }));
const THINGS = pictures(import.meta.glob<string>("@/assets/kiosk/o-*.webp", { eager: true, import: "default" }));

/** The places on which white letters are read best; on the others they are night blue. */
const DARK = new Set(["sport", "audio", "tech", "recovery"]);

export type PlaceName = keyof typeof boxes;

/** A topic nobody has drawn a place for (a tag a manager invented) gets the plain one, with the logo. */
export const placeOf = (tag: string): PlaceName => (tag in boxes ? (tag as PlaceName) : "plain");
export const isDark = (place: PlaceName) => DARK.has(place);
export const thing = (place: PlaceName) => THINGS.get(place)!;

/** Where the object stands, in % of the picture: left, top, width, height. */
export const boxOf = (place: PlaceName) => boxes[place];
