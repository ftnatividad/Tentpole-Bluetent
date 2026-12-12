import { formatReceiptAmount } from "../money";
import { SERVICE_LABEL, type ReceiptModel } from "./model";

/**
 * 58 mm printer, Font A: 32 characters per line (16 in double-width).
 * The layout is a list of blocks shared by the ESC/POS encoder and the on-screen preview,
 * so what you see is what prints.
 */
export const COLS = 32;

export type Size = "normal" | "tall" | "wide" | "big"; // big = double width + double height
export type Align = "left" | "center" | "right";

export type Block =
  | { kind: "logo" }
  | { kind: "text"; text: string; size: Size; align: Align; bold: boolean }
  | { kind: "feed"; lines: number };

export function colsFor(size: Size): number {
  return size === "wide" || size === "big" ? COLS / 2 : COLS;
}

/** Thermal codepages are ASCII-safe only: transliterate accents, peso sign, curly quotes; drop the rest. */
export function toPrintable(text: string): string {
  return text
    .replace(/₱/g, "P")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E]/g, "");
}

/** Word-wrap to width; words longer than the width are hard-split. */
export function wrap(text: string, width: number): string[] {
  const words = toPrintable(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (let w of words) {
    while (w.length > width) {
      if (cur) {
        lines.push(cur);
        cur = "";
      }
      lines.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

/** Left text and right text on one line, padded; left is truncated if needed. */
export function leftRight(left: string, right: string, width = COLS): string {
  const r = toPrintable(right);
  const space = Math.max(1, width - r.length);
  const l = toPrintable(left).slice(0, space - 1);
  return l + " ".repeat(width - l.length - r.length) + r;
}

const t = (text: string, size: Size = "normal", align: Align = "left", bold = false): Block => ({ kind: "text", text, size, align, bold });
const rule = (ch = "-") => t(ch.repeat(COLS));

const QTY_W = 3; // "12 "
const AMT_W = 9; // " 1,234.00"

export function layoutReceipt(r: ReceiptModel): Block[] {
  const out: Block[] = [];
  if (r.isTest) out.push(t("*** TEST PRINT ***", "normal", "center", true));
  if (r.isReprint) out.push(t("*** REPRINT ***", "normal", "center", true));
  if (r.showLogo) out.push({ kind: "logo" });
  else out.push(t("BLUE TENT", "big", "center", true));
  for (const h of r.header) for (const line of wrap(h, COLS)) out.push(t(line, "normal", "center"));
  out.push(rule("="));

  if (r.channel === "grab" && r.grabRef) {
    out.push(t("GRAB", "big", "center", true));
    out.push(t(r.grabRef, "big", "center", true));
    out.push(rule("="));
  } else if (r.channel === "store" && r.service) {
    out.push(t(SERVICE_LABEL[r.service].toUpperCase(), "big", "center", true));
    out.push(rule("="));
  }

  out.push(t(`ORDER #${r.orderNumber}`, "tall", "center", true));
  out.push(t(leftRight(`${r.date} ${r.time}`, r.channel === "grab" ? "GRAB" : "STORE")));
  if (r.pickupTime) out.push(t(`PICK-UP ${r.pickupTime}`, "tall", "left", true));
  out.push(rule());

  const nameW = COLS - QTY_W - AMT_W;
  for (const l of r.lines) {
    const nameLines = wrap(l.name, nameW);
    const amt = formatReceiptAmount(l.lineTotalCents).padStart(AMT_W);
    const qty = String(l.qty).padEnd(QTY_W);
    nameLines.forEach((n, i) => {
      out.push(t(i === 0 ? qty + n.padEnd(nameW) + amt : " ".repeat(QTY_W) + n));
    });
  }
  out.push(rule());
  // Total in double width + double height (16 wide characters) so the amount is spaced out and easy to read.
  const amount = `P${formatReceiptAmount(r.totalCents)}`;
  const half = COLS / 2;
  if (amount.length + 6 <= half) out.push(t(leftRight("TOTAL", amount, half), "big", "left", true));
  else {
    out.push(t("TOTAL", "tall", "left", true));
    out.push(t(amount, "big", "right", true));
  }
  out.push(t(`${r.lines.reduce((a, l) => a + l.qty, 0)} item(s)  -  ${r.channel === "grab" ? "Paid via Grab" : "Cash"}`));
  out.push(rule());
  for (const f of r.footer) for (const line of wrap(f, COLS)) out.push(t(line, "normal", "center"));
  out.push({ kind: "feed", lines: 4 });
  return out;
}

/** Plain-text rendering (used for preview_text in print_job and for tests). Double-width lines are shown as-is. */
export function blocksToText(blocks: Block[]): string {
  return blocks
    .map((b) => {
      if (b.kind === "logo") return "[LOGO]";
      if (b.kind === "feed") return "\n".repeat(b.lines - 1);
      const w = colsFor(b.size);
      const text = toPrintable(b.text).slice(0, w);
      if (b.align === "center") return " ".repeat(Math.floor((w - text.length) / 2)) + text;
      if (b.align === "right") return text.padStart(w);
      return text;
    })
    .join("\n");
}
