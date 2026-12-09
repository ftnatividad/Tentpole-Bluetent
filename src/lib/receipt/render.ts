import { encodeBlocks, type RasterImage } from "./escpos";
import { blocksToText, layoutReceipt } from "./layout32";
import { RECEIPT_LOGO } from "./logo.generated";
import type { ReceiptModel } from "./model";

let cachedLogo: RasterImage | null = null;

export function receiptLogo(): RasterImage {
  if (!cachedLogo) {
    const bin = atob(RECEIPT_LOGO.base64);
    const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    cachedLogo = { widthDots: RECEIPT_LOGO.widthDots, heightDots: RECEIPT_LOGO.heightDots, data };
  }
  return cachedLogo;
}

/** Receipt -> ESC/POS bytes + plain-text preview. Same layout for every print target. */
export function renderReceipt(model: ReceiptModel): { bytes: Uint8Array; previewText: string } {
  const blocks = layoutReceipt(model);
  return { bytes: encodeBlocks(blocks, model.showLogo ? receiptLogo() : null), previewText: blocksToText(blocks) };
}
