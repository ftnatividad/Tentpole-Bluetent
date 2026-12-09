/**
 * Text normalizers shared by the seed and the (Phase 5) Kyte importer.
 * Pure functions — every change they make is reported by the caller, never silent.
 */

/**
 * Kyte marked Grab items with a green-circle emoji (U+1F7E2). In the CSV exports its UTF-8 bytes
 * F0 9F 9F A2 were decoded as Windows-1252, giving the mojibake "ðŸŸ¢".
 */
const GRAB_MARKERS = ["\u{1F7E2}", "ðŸŸ¢"];

export function hasGrabMarker(text: string): boolean {
  return GRAB_MARKERS.some((m) => text.includes(m));
}

export function stripGrabMarker(text: string): string {
  let out = text;
  for (const m of GRAB_MARKERS) out = out.split(m).join("");
  return out.trim();
}

/** Alias key: Grab marker removed, lowercase, curly quotes straightened, whitespace collapsed. */
export function aliasNorm(text: string): string {
  return stripGrabMarker(text)
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Stable slug id: "Paper Bag #10" -> "paper-bag-10", "Chick n' Mac" -> "chick-n-mac". */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Merchant grouping key: case, spaces and punctuation ignored ("Save More" = "saveMore" = "SaveMore"). */
export function merchantKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Collapses whitespace and trims; returns null for empty. */
export function cleanText(text: string | null | undefined): string | null {
  if (text == null) return null;
  const t = String(text).replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
}
