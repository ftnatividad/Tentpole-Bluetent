import { colsFor, toPrintable, type Block } from "./layout32";

/** Minimal ESC/POS encoder for 58 mm printers (tested against the JP58H in the printing spike). */
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export const CMD = {
  init: [ESC, 0x40],
  codepagePC437: [ESC, 0x74, 0x00],
  align: (a: "left" | "center" | "right") => [ESC, 0x61, a === "left" ? 0 : a === "center" ? 1 : 2],
  bold: (on: boolean) => [ESC, 0x45, on ? 1 : 0],
  size: (s: "normal" | "tall" | "wide" | "big") => [GS, 0x21, s === "normal" ? 0x00 : s === "tall" ? 0x01 : s === "wide" ? 0x10 : 0x11],
  feed: (n: number) => [ESC, 0x64, Math.max(0, Math.min(255, n))],
};

export interface RasterImage {
  widthDots: number; // multiple of 8
  heightDots: number;
  /** 1-bit rows, MSB first, 1 = black. Length = widthDots/8 * heightDots. */
  data: Uint8Array;
}

/** Bands keep each raster command small so cheap printers' input buffers don't overflow. */
const RASTER_BAND_ROWS = 24;

export function rasterCommands(img: RasterImage): number[] {
  if (img.widthDots % 8 !== 0) throw new Error("Raster width must be a multiple of 8");
  const wb = img.widthDots / 8;
  if (img.data.length !== wb * img.heightDots) throw new Error("Raster data length does not match size");
  const out: number[] = [];
  for (let y0 = 0; y0 < img.heightDots; y0 += RASTER_BAND_ROWS) {
    const rows = Math.min(RASTER_BAND_ROWS, img.heightDots - y0);
    out.push(GS, 0x76, 0x30, 0x00, wb & 0xff, (wb >> 8) & 0xff, rows & 0xff, (rows >> 8) & 0xff);
    for (let i = y0 * wb; i < (y0 + rows) * wb; i++) out.push(img.data[i]);
  }
  return out;
}

export function encodeBlocks(blocks: Block[], logo: RasterImage | null): Uint8Array {
  const out: number[] = [...CMD.init, ...CMD.codepagePC437];
  for (const b of blocks) {
    if (b.kind === "logo") {
      if (!logo) continue;
      out.push(...CMD.align("center"), ...rasterCommands(logo), ...CMD.align("left"));
      continue;
    }
    if (b.kind === "feed") {
      out.push(...CMD.feed(b.lines));
      continue;
    }
    const text = toPrintable(b.text).slice(0, colsFor(b.size));
    out.push(...CMD.align(b.align), ...CMD.bold(b.bold), ...CMD.size(b.size));
    for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i));
    out.push(LF, ...CMD.size("normal"), ...CMD.bold(false));
  }
  out.push(...CMD.align("left"));
  return Uint8Array.from(out);
}
