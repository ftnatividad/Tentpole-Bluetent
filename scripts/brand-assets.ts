/**
 * Builds the on-screen brand images from assets/logo:
 *  - public/brand/banner.png    : "Full Banner 1.png" trimmed to the artwork (passcode screen)
 *  - public/brand/logo-mark.png : "home screen logo.png" (black crown, transparent) for the main-menu header
 *  - public/icons/apple-touch-icon.png, icon-192.png, icon-512.png : "home screen logo.png" (black crown)
 *    centred on a warm off-white square (Add to Home Screen icon on iPhone / iPad, PWA icons)
 * Run: npm run brand:build   (re-run whenever those logo files change; outputs are committed)
 */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOGO_DIR = path.join(ROOT, "assets", "logo");

type Img = { w: number; h: number; px: Float32Array }; // RGB 0..1, composited on black

function read(file: string): Img {
  const png = PNG.sync.read(fs.readFileSync(path.join(LOGO_DIR, file)));
  const px = new Float32Array(png.width * png.height * 3);
  for (let i = 0; i < png.width * png.height; i++) {
    const a = png.data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) px[i * 3 + c] = (png.data[i * 4 + c] / 255) * a;
  }
  return { w: png.width, h: png.height, px };
}

/** Trim the black border to the artwork's bounding box, keeping `margin` (fraction of the artwork width). */
function trim(img: Img, margin: number): Img {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  // Ignore stray lines at the very edge of the canvas (Full Banner 1 has one along its right side).
  const ex = Math.ceil(img.w * 0.02), ey = Math.ceil(img.h * 0.02);
  for (let y = ey; y < img.h - ey; y++)
    for (let x = ex; x < img.w - ex; x++) {
      const i = (y * img.w + x) * 3;
      if (img.px[i] + img.px[i + 1] + img.px[i + 2] > 0.3) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  if (x1 < 0) throw new Error("Image appears to be blank");
  const m = Math.round((x1 - x0) * margin);
  return place(img, x0 - m, y0 - m, x1 - x0 + 1 + 2 * m, y1 - y0 + 1 + 2 * m);
}

/** Copy the (sx, sy, w, h) window of img; outside the image is black. */
function place(img: Img, sx: number, sy: number, w: number, h: number): Img {
  const px = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ix = x + sx, iy = y + sy;
      if (ix < 0 || iy < 0 || ix >= img.w || iy >= img.h) continue;
      for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = img.px[(iy * img.w + ix) * 3 + c];
    }
  return { w, h, px };
}

/** Area-average downscale (box filter). */
function resize(img: Img, w: number, h: number): Img {
  const px = new Float32Array(w * h * 3);
  const sx = img.w / w, sy = img.h / h;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      let area = 0;
      for (let yy = Math.floor(y * sy); yy < Math.ceil((y + 1) * sy); yy++) {
        const wy = Math.min((y + 1) * sy, yy + 1) - Math.max(y * sy, yy);
        for (let xx = Math.floor(x * sx); xx < Math.ceil((x + 1) * sx); xx++) {
          const wx = Math.min((x + 1) * sx, xx + 1) - Math.max(x * sx, xx);
          const i = (Math.min(yy, img.h - 1) * img.w + Math.min(xx, img.w - 1)) * 3;
          for (let c = 0; c < 3; c++) sum[c] += img.px[i + c] * wx * wy;
          area += wx * wy;
        }
      }
      for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = sum[c] / area;
    }
  return { w, h, px };
}

function fitWidth(img: Img, w: number): Img {
  return w >= img.w ? img : resize(img, w, Math.round((img.h * w) / img.w));
}

function write(rel: string, img: Img): void {
  const png = new PNG({ width: img.w, height: img.h });
  for (let i = 0; i < img.w * img.h; i++) {
    for (let c = 0; c < 3; c++) png.data[i * 4 + c] = Math.round(Math.min(1, img.px[i * 3 + c]) * 255);
    png.data[i * 4 + 3] = 255;
  }
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
  console.log(`${rel}  ${img.w}x${img.h}`);
}

const banner = trim(read("Full Banner 1.png"), 0.04);
write("public/brand/banner.png", fitWidth(banner, 1200));


// Home-screen icon: the black crown of "home screen logo.png" (transparent background) on the app's warm
// off-white. iOS paints transparent icon pixels black, so the background must be solid.
const ICON_BG = [0xf5, 0xf1, 0xea].map((v) => v / 255);
const ICON_FG = [0, 0, 0];
for (const [name, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]] as const)
  write(`public/icons/${name}`, alphaIcon("home screen logo.png", size, 0.62));

/** Draws a transparent-background logo's shape (its alpha) in ICON_FG, centred on an ICON_BG square. */
function alphaIcon(file: string, size: number, fraction: number): Img {
  const png = PNG.sync.read(fs.readFileSync(path.join(LOGO_DIR, file)));
  const alphaAt = (x: number, y: number) => png.data[(Math.min(png.height - 1, Math.max(0, y)) * png.width + Math.min(png.width - 1, Math.max(0, x))) * 4 + 3] / 255;
  // Bounding box of the opaque artwork.
  let x0 = png.width, y0 = png.height, x1 = -1, y1 = -1;
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++)
      if (alphaAt(x, y) > 0.1) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const scale = (size * fraction) / Math.max(bw, bh);
  const ox = (size - bw * scale) / 2, oy = (size - bh * scale) / 2;
  const px = new Float32Array(size * size * 3);
  const SS = 4; // supersampling per axis; bilinear alpha lookup, so upscaling stays smooth
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let a = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS - ox) / scale + x0 - 0.5;
          const v = (y + (sy + 0.5) / SS - oy) / scale + y0 - 0.5;
          if (u < x0 - 1 || v < y0 - 1 || u > x1 + 1 || v > y1 + 1) continue;
          const fx = Math.floor(u), fy = Math.floor(v), tx = u - fx, ty = v - fy;
          a +=
            alphaAt(fx, fy) * (1 - tx) * (1 - ty) + alphaAt(fx + 1, fy) * tx * (1 - ty) +
            alphaAt(fx, fy + 1) * (1 - tx) * ty + alphaAt(fx + 1, fy + 1) * tx * ty;
        }
      a /= SS * SS;
      for (let c = 0; c < 3; c++) px[(y * size + x) * 3 + c] = ICON_FG[c] * a + ICON_BG[c] * (1 - a);
    }
  return { w: size, h: size, px };
}

// Main-menu header mark: the same crown, transparent background, so it sits on the warm page colour.
{
  const size = 256;
  const icon = alphaIcon("home screen logo.png", size, 1);
  const png = new PNG({ width: size, height: size });
  for (let i = 0; i < size * size; i++) {
    // alphaIcon blended FG over BG; recover the coverage from the first channel.
    const a = (ICON_BG[0] - icon.px[i * 3]) / (ICON_BG[0] - ICON_FG[0]);
    png.data[i * 4] = png.data[i * 4 + 1] = png.data[i * 4 + 2] = 0;
    png.data[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }
  fs.writeFileSync(path.join(ROOT, "public/brand/logo-mark.png"), PNG.sync.write(png));
  console.log(`public/brand/logo-mark.png  ${size}x${size} (transparent)`);
}
