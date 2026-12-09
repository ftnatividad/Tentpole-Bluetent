import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";

export const DATA_DIR = path.resolve(import.meta.dirname, "..", "..", "data");
export const WORKBOOK = path.join(DATA_DIR, "source", "BT_Financial_System.xlsx");

export type Row = Record<string, string>;

/** Reads a CSV with a header row. skipLeadingBlank: drop leading lines that are only commas (subrecipe_lines.csv). */
export function readCsv(file: string, opts: { skipLeadingBlank?: boolean } = {}): Row[] {
  let text = fs.readFileSync(path.join(DATA_DIR, file), "utf8").replace(/^﻿/, "");
  if (opts.skipLeadingBlank) {
    const lines = text.split(/\r?\n/);
    while (lines.length && /^[,\s]*$/.test(lines[0])) lines.shift();
    text = lines.join("\n");
  }
  return parse(text, { columns: true, skip_empty_lines: true, relax_column_count: true, trim: false }) as Row[];
}

function cellValue(v: ExcelJS.CellValue): string | number | null {
  if (v == null) return null;
  if (typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v) {
      const r = (v as { result?: unknown }).result;
      return typeof r === "number" || typeof r === "string" ? r : null;
    }
    if ("richText" in v) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    if ("text" in v) return String((v as { text: unknown }).text);
  }
  return null;
}

/** All rows of a sheet as arrays of cell values (1-based columns shifted to 0-based). */
export async function readSheet(sheetName: string): Promise<(string | number | null)[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(WORKBOOK);
  const ws = wb.getWorksheet(sheetName);
  if (!ws) throw new Error(`Workbook has no sheet "${sheetName}"`);
  const out: (string | number | null)[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => {
    const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(cellValue);
    out.push(vals);
  });
  return out;
}

export interface MeasuredYield {
  ingredient: string;
  yieldPct: number;
  basis: string;
}

/**
 * Parses Bio_Waste&Edible_Yield: the lettuce totals row (overall edible yield) and the fruit table.
 * Rows marked "n/a" are reported as not measured.
 */
export async function readMeasuredYields(): Promise<{ measured: MeasuredYield[]; notMeasured: string[] }> {
  const rows = await readSheet("Bio_Waste&Edible_Yield");
  const measured: MeasuredYield[] = [];
  const notMeasured: string[] = [];

  // Lettuce: header row has "Edible Yield" column; the totals row has an empty Date cell and a numeric yield.
  const lettuceHeader = rows.findIndex((r) => r.some((c) => c === "Edible Yield") && r[0] === "Date");
  if (lettuceHeader >= 0) {
    const col = rows[lettuceHeader].indexOf("Edible Yield");
    for (let i = lettuceHeader + 1; i < rows.length; i++) {
      const r = rows[i];
      if ((r[0] == null || r[0] === "") && typeof r[col] === "number") {
        measured.push({ ingredient: "Lettuce", yieldPct: r[col] as number, basis: `Bio_Waste sheet lettuce totals (${i - lettuceHeader - 1} days)` });
        break;
      }
    }
  }
  // Fruit table
  const fruitHeader = rows.findIndex((r) => r[0] === "Fruit");
  if (fruitHeader >= 0) {
    const col = rows[fruitHeader].indexOf("Edible Yield");
    for (let i = fruitHeader + 1; i < rows.length; i++) {
      const name = rows[i][0];
      if (typeof name !== "string" || name.trim() === "") break;
      const y = rows[i][col];
      if (typeof y === "number") measured.push({ ingredient: name.trim(), yieldPct: y, basis: "Bio_Waste sheet fruit table" });
      else notMeasured.push(name.trim());
    }
  }
  return { measured, notMeasured };
}

/** Portion_Qty: blocks of "<title>" then trials then "Average | x". Returned for the report only (never auto-applied). */
export async function readPortionAverages(): Promise<{ title: string; averageG: number }[]> {
  const rows = await readSheet("Portion_Qty");
  const out: { title: string; averageG: number }[] = [];
  let title: string | null = null;
  for (const r of rows) {
    const a = r[0];
    if (typeof a === "string" && a !== "Trial" && a !== "Average" && (r[1] == null || r[1] === "")) title = a.trim();
    if (a === "Average" && typeof r[1] === "number" && title) out.push({ title, averageG: Math.round(r[1] * 1000) / 1000 });
  }
  return out;
}
