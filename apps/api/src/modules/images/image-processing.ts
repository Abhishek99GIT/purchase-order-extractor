import sharp from "sharp";

export const MAX_LONG_SIDE = 2400;

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  /** Higher is sharper. Laplacian-like edge energy on a small greyscale copy; see blurScore(). */
  sharpness: number;
}

/** Auto-rotate from EXIF, shrink (never enlarge) to MAX_LONG_SIDE, re-encode as JPEG. */
export async function processPageImage(input: Buffer): Promise<ProcessedImage> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: MAX_LONG_SIDE, height: MAX_LONG_SIDE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, sharpness: await blurScore(data) };
}

/** Thumbnail width: sharp on phone screens at the sizes the lists use (36-72 CSS px wide). */
export const THUMB_WIDTH = 240;

/** Small JPEG of a processed page, for lists and page strips (~10 KB instead of ~150 KB). */
export function makeThumbnail(page: Buffer): Promise<Buffer> {
  return sharp(page).resize({ width: THUMB_WIDTH, withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
}

/**
 * Variance of a 3x3 Laplacian over a 1000 px greyscale copy. A rough, relative
 * measure: the warning threshold must be tuned on real samples, not assumed.
 */
export async function blurScore(input: Buffer): Promise<number> {
  const { data, info } = await sharp(input)
    .greyscale()
    .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const step = info.channels; // greyscale is normally 1 channel; read the first channel either way
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const v = data[i * step]! - 128;
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / n;
  return Math.round(sumSq / n - mean * mean);
}
