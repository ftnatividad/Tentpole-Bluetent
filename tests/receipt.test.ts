import { describe, expect, it } from "vitest";
import { CMD, encodeBlocks, rasterCommands } from "@/lib/receipt/escpos";
import { blocksToText, colsFor, COLS, layoutReceipt, leftRight, toPrintable, wrap } from "@/lib/receipt/layout32";
import { receiptLogo, renderReceipt } from "@/lib/receipt/render";
import { sampleReceipt } from "@/lib/receipt/sample";

const base = { date: "2026-12-09", time: "13:05", header: ["58 Siapno Road, Baguio City"], footer: ["Thank you!"] };

describe("layout32", () => {
  it("every text block fits its width (32 normal / 16 double-width)", () => {
    for (const grab of [true, false]) {
      for (const b of layoutReceipt(sampleReceipt({ ...base, grab }))) {
        if (b.kind === "text") expect(toPrintable(b.text).length).toBeLessThanOrEqual(colsFor(b.size));
      }
    }
  });

  it("Grab receipts put GRAB and the GF- number in big text before the order number", () => {
    const blocks = layoutReceipt(sampleReceipt({ ...base, grab: true }));
    const texts = blocks.filter((b) => b.kind === "text");
    const gfIdx = texts.findIndex((b) => b.kind === "text" && b.text === "GF-128");
    const orderIdx = texts.findIndex((b) => b.kind === "text" && b.text.startsWith("ORDER #"));
    expect(gfIdx).toBeGreaterThan(-1);
    expect(texts[gfIdx]).toMatchObject({ size: "big", bold: true, align: "center" });
    expect(gfIdx).toBeLessThan(orderIdx);
  });

  it("store receipts have no GRAB block and show pick-up time", () => {
    const text = blocksToText(layoutReceipt(sampleReceipt({ ...base, grab: false })));
    expect(text).not.toContain("GF-");
    expect(text).toContain("PICK-UP 15:30");
    expect(text).toContain("STORE");
  });

  it("item lines right-align amounts in 32 columns and wrap long names", () => {
    const text = blocksToText(layoutReceipt(sampleReceipt({ ...base, grab: true })));
    const lines = text.split("\n");
    const first = lines.find((l) => l.startsWith("2  Quadruple"))!;
    expect(first.length).toBe(COLS);
    expect(first.endsWith("1,300.00")).toBe(true);
    // continuation line is indented under the name
    const idx = lines.indexOf(first);
    expect(lines[idx + 1].startsWith("   ")).toBe(true);
    expect(text).toContain("P1,935.00");
  });

  it("helpers", () => {
    expect(wrap("Box of Fries with Chili & Bacon", 20)).toEqual(["Box of Fries with", "Chili & Bacon"]);
    expect(wrap("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 10)).toEqual(["ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ"]);
    expect(leftRight("TOTAL", "P80.00")).toBe("TOTAL" + " ".repeat(32 - 5 - 6) + "P80.00");
    expect(toPrintable("₱80 Jalapeño “café”")).toBe('P80 Jalapeno "cafe"');
  });
});

describe("escpos", () => {
  it("starts with init and selects codepage", () => {
    const bytes = encodeBlocks([{ kind: "text", text: "Hi", size: "normal", align: "left", bold: false }], null);
    expect([...bytes.slice(0, 5)]).toEqual([...CMD.init, ...CMD.codepagePC437]);
    expect([...bytes]).toContain(0x0a);
  });

  it("encodes size and bold commands", () => {
    const bytes = [...encodeBlocks([{ kind: "text", text: "GF-1", size: "big", align: "center", bold: true }], null)];
    const seq = [...CMD.align("center"), ...CMD.bold(true), ...CMD.size("big"), ..."GF-1".split("").map((c) => c.charCodeAt(0)), 0x0a];
    const s = bytes.join(",");
    expect(s).toContain(seq.join(","));
  });

  it("raster logo is banded GS v 0 with correct sizes", () => {
    const logo = receiptLogo();
    expect(logo.widthDots).toBe(384);
    expect(logo.data.length).toBe(48 * logo.heightDots);
    const cmds = rasterCommands(logo);
    expect(cmds.slice(0, 8)).toEqual([0x1d, 0x76, 0x30, 0x00, 48, 0, 24, 0]);
    const bands = Math.ceil(logo.heightDots / 24);
    expect(cmds.length).toBe(bands * 8 + logo.data.length);
  });

  it("rejects bad raster input", () => {
    expect(() => rasterCommands({ widthDots: 10, heightDots: 1, data: new Uint8Array(2) })).toThrow();
    expect(() => rasterCommands({ widthDots: 8, heightDots: 2, data: new Uint8Array(1) })).toThrow();
  });

  it("full receipt renders bytes and preview, ASCII only outside the raster", () => {
    const { bytes, previewText } = renderReceipt(sampleReceipt({ ...base, grab: true }));
    expect(bytes.length).toBeGreaterThan(4000); // includes logo
    expect(previewText).toContain("ORDER #007");
    expect(/^[\x00-\x7F]*$/.test(previewText)).toBe(true);
  });
});

describe("receipt total and Dine-in / Take-out (v0.5.1)", () => {
  const base = sampleReceipt({ grab: false, date: "2026-12-12", time: "13:00", header: [], footer: [] });
  const textBlocks = (m: typeof base) => layoutReceipt(m).filter((b) => b.kind === "text") as Extract<ReturnType<typeof layoutReceipt>[number], { kind: "text" }>[];

  it("prints the total double width and double height on one 16-character line", () => {
    const total = textBlocks(base).find((b) => b.text.startsWith("TOTAL"))!;
    expect(total.size).toBe("big");
    expect(total.text).toBe("TOTAL" + " ".repeat(16 - 5 - 7) + "P425.00");
  });
  it("moves a long amount to its own big line", () => {
    const b = textBlocks({ ...base, totalCents: 12345600 });
    expect(b.find((x) => x.text === "TOTAL")!.size).toBe("tall");
    expect(b.find((x) => x.text === "P123,456.00")).toMatchObject({ size: "big", align: "right" });
  });
  it("prints Dine-in / Take-out big where Grab shows GF-, and nothing when not ticked", () => {
    expect(textBlocks(base).find((b) => b.text === "TAKE-OUT")).toMatchObject({ size: "big", align: "center" });
    expect(textBlocks({ ...base, service: "dine_in" }).some((b) => b.text === "DINE-IN")).toBe(true);
    const none = textBlocks({ ...base, service: null }).map((b) => b.text);
    expect(none.some((x) => x === "DINE-IN" || x === "TAKE-OUT")).toBe(false);
    const grab = textBlocks({ ...base, channel: "grab", grabRef: "GF-1", service: "dine_in" }).map((b) => b.text);
    expect(grab).not.toContain("DINE-IN");
  });
});
