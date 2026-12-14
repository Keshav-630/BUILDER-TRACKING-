/** Writes a full Excel export to the given path. Used by backup scripts.
 *   npx tsx scripts/export-excel.ts backups/buildtrack-2026-12-06.xlsx
 */
import path from "node:path";
import { mkdirSync } from "node:fs";
import { buildWorkbook } from "../src/lib/export";
import { prisma } from "../src/lib/prisma";

const out = process.argv[2] ?? `backups/buildtrack-${new Date().toISOString().slice(0, 10)}.xlsx`;
(async () => {
  mkdirSync(path.dirname(out), { recursive: true });
  const wb = await buildWorkbook();
  await wb.xlsx.writeFile(out);
  console.log("Excel export written:", out);
  await prisma.$disconnect();
})();
