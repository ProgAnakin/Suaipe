// How the kiosk shows a product photo. The file type is the contract with the manager's upload (lib/imageProcessing.ts):
// PNG/WebP = a cut-out that can stand on the shelf, anything else = a picture with a background, shown in a frame.

const BUNDLED = /^\/products\/([\w-]+)\.png$/;
const path = (src: string) => src.split(/[?#]/)[0];

/** The ten photos that ship with the app have wide empty margins (the e-mail relies on them); the kiosk uses trimmed copies. */
export const kioskPhoto = (src: string) => {
  const file = BUNDLED.exec(path(src))?.[1];
  return file ? `/products/cut/${file}.webp` : src;
};

export const isCutOut = (src: string) => /\.(png|webp)$/i.test(path(src));

/** What the kiosk shows of a product; `image` is the address in the catalogue. */
export interface Shown { name: string; image: string; tags: string[] }

export const hasPhoto = (p: Shown) => !!p.image && !/\/placeholder\.\w+$/.test(path(p.image));
