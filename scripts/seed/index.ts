/**
 * Seed: npm run db:seed            -> load /data + workbook into the database (idempotent; never overwrites)
 *       npm run db:seed -- --dry-run -> no database; only writes docs/SEED_REPORT.md
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { buildSeedPlan } from "./build";
import { readCsv, readMeasuredYields, readPortionAverages } from "./readers";
import { renderReport } from "./report";

config({ path: path.resolve(import.meta.dirname, "..", "..", ".env.local"), quiet: true });

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const yields = await readMeasuredYields();
  const portions = await readPortionAverages();
  const plan = buildSeedPlan({
    mapping: readCsv("product_mapping_and_prices.csv"),
    master: readCsv("product_master.csv"),
    bom: readCsv("menu_bom.csv"),
    subRecipes: readCsv("subrecipes.csv"),
    subRecipeLines: readCsv("subrecipe_lines.csv", { skipLeadingBlank: true }),
    purchases: readCsv("purchases.csv"),
    historyLines: readCsv("history_order_lines_kyte.csv"),
    measuredYields: yields.measured,
  });

  const reportPath = path.resolve(import.meta.dirname, "..", "..", "docs", "SEED_REPORT.md");
  fs.writeFileSync(reportPath, renderReport(plan, { portions, notMeasuredYields: yields.notMeasured, mode: dryRun ? "dry-run" : "seed" }));
  console.table(plan.stats);
  console.log(`Report: ${path.relative(process.cwd(), reportPath)} (${plan.log.length} log entries)`);
  if (dryRun) return;

  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in .env.local (see .env.example)");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const postgres = (await import("postgres")).default;
  const schema = await import("../../src/server/db/schema");
  const { writePlan } = await import("./write");
  const client = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
  try {
    const runId = `seed-${new Date().toISOString()}`;
    const counts = await writePlan(drizzle(client, { schema }), plan, runId);
    console.log("Inserted (0 = already present):");
    console.table(counts);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
