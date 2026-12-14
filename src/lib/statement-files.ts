import "server-only";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { Statement } from "./statement";

const company = () => process.env.COMPANY_NAME ?? "";
const dmy = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
};
const dateStr = (d: Date) => dmy(d.toISOString().slice(0, 10));
const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// The built-in PDF fonts have no ₹ sign, so the PDF writes "Rs."
const rs = (n: number) => `Rs. ${inr.format(n)}`;

/* ------------------------------------------------------------------ Excel */

const MONEY = "#,##,##0.00";
const HEAD_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF075E54" } };

function header(ws: ExcelJS.Worksheet, row: number) {
  const r = ws.getRow(row);
  r.font = { bold: true, color: { argb: "FFFFFFFF" } };
  r.fill = HEAD_FILL;
  r.alignment = { vertical: "middle" };
  r.height = 20;
}

export async function statementXlsx(s: Statement): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "BuildTrack";
  wb.created = new Date();

  // Summary
  const sum = wb.addWorksheet("Summary");
  sum.columns = [{ width: 34 }, { width: 18 }, { width: 10 }];
  sum.addRow([company()]).font = { bold: true, size: 13 };
  sum.addRow([`Site expense statement — ${s.title}`]).font = { bold: true, size: 15 };
  sum.addRow([`Period: ${dmy(s.from)} to ${dmy(s.to)}`]);
  if (s.sites.length > 1) sum.addRow([`Sites: ${s.sites.join(", ")}`]);
  sum.addRow([]);
  sum.addRow(["Spent on", "Amount", "Entries"]);
  header(sum, sum.rowCount);
  for (const k of s.byKind) sum.addRow([kindLabel(k.kind), k.amount, k.count]);
  const tot = sum.addRow(["Total spent", s.totalCost, s.lines.length]);
  tot.font = { bold: true };
  tot.border = { top: { style: "thin" } };
  if (s.totalReceived !== null) {
    sum.addRow(["Received from owner", s.totalReceived, s.receipts?.length ?? 0]).font = { bold: true, color: { argb: "FF017561" } };
  }
  if (s.byCategory.length) {
    sum.addRow([]);
    sum.addRow(["Expenses by category", "Amount", "Entries"]);
    header(sum, sum.rowCount);
    for (const c of s.byCategory) sum.addRow([c.category, c.amount, c.count]);
  }
  sum.getColumn(2).numFmt = MONEY;

  // Every cost line
  const all = wb.addWorksheet("All costs", { views: [{ state: "frozen", ySplit: 1 }] });
  all.columns = [
    { header: "Date", key: "date", width: 12, style: { numFmt: "dd-mmm-yyyy" } },
    ...(s.sites.length > 1 ? [{ header: "Site", key: "site", width: 26 }] : []),
    { header: "Type", key: "kind", width: 13 },
    { header: "Item / category / team", key: "head", width: 24 },
    { header: "Details", key: "detail", width: 38 },
    { header: "Paid by", key: "mode", width: 12 },
    { header: "Person", key: "by", width: 18 },
    { header: "Amount", key: "amount", width: 15, style: { numFmt: MONEY } },
  ];
  header(all, 1);
  for (const l of s.lines) all.addRow({ ...l, kind: kindLabel(l.kind) });
  const last = all.addRow({ head: "Total", amount: s.totalCost });
  last.font = { bold: true };
  last.border = { top: { style: "thin" } };
  all.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: all.columnCount } };

  // Owner payments (office only)
  if (s.receipts) {
    const rec = wb.addWorksheet("Received", { views: [{ state: "frozen", ySplit: 1 }] });
    rec.columns = [
      { header: "Date", key: "date", width: 12, style: { numFmt: "dd-mmm-yyyy" } },
      ...(s.sites.length > 1 ? [{ header: "Site", key: "site", width: 26 }] : []),
      { header: "Receipt #", key: "receiptNo", width: 10 },
      { header: "Stage", key: "stage", width: 24 },
      { header: "Mode", key: "mode", width: 12 },
      { header: "Reference", key: "reference", width: 18 },
      { header: "Amount", key: "amount", width: 15, style: { numFmt: MONEY } },
    ];
    header(rec, 1);
    for (const r of s.receipts) rec.addRow(r);
    const t = rec.addRow({ stage: "Total", amount: s.totalReceived });
    t.font = { bold: true };
    t.border = { top: { style: "thin" } };
  }

  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

function kindLabel(k: string) {
  return k === "Material in" ? "Material moved in" : k === "Material out" ? "Material moved out" : k;
}

/* ------------------------------------------------------------------ PDF */

const GREEN = "#075e54";
const INK = "#111b21";
const MUTED = "#667781";
const LINE = "#dfe5e3";

export function statementPdf(s: Statement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, info: { Title: `Statement ${s.title}`, Author: company() || "BuildTrack" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    const L = doc.page.margins.left;
    const W = doc.page.width - L - doc.page.margins.right;
    const bottom = () => doc.page.height - doc.page.margins.bottom - 20;

    // Title block
    doc.rect(0, 0, doc.page.width, 92).fill(GREEN);
    doc.fillColor("#ffffff").font("Helvetica").fontSize(10).text(company(), L, 22, { width: W });
    doc.font("Helvetica-Bold").fontSize(18).text(`Site expense statement`, L, 38, { width: W });
    doc.font("Helvetica").fontSize(11).text(`${s.title}  |  ${dmy(s.from)} to ${dmy(s.to)}`, L, 62, { width: W });
    doc.y = 112;
    if (s.sites.length > 1) {
      doc.fillColor(MUTED).fontSize(9).text(`Sites: ${s.sites.join(", ")}`, L, doc.y, { width: W });
      doc.moveDown(0.8);
    }

    // Summary boxes
    const boxes: [string, number][] = [["Total spent", s.totalCost]];
    if (s.totalReceived !== null) boxes.push(["Received from owner", s.totalReceived]);
    const bw = (W - 12 * (boxes.length - 1)) / boxes.length;
    const by = doc.y;
    boxes.forEach(([label, v], i) => {
      const x = L + i * (bw + 12);
      doc.roundedRect(x, by, bw, 54, 6).lineWidth(1).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(label, x + 12, by + 10, { width: bw - 24 });
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(16).text(rs(v), x + 12, by + 25, { width: bw - 24 });
    });
    doc.y = by + 70;

    // Breakdown tables
    const smallTable = (title: string, rows: [string, number, number][]) => {
      if (!rows.length) return;
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(title, L, doc.y);
      doc.moveDown(0.4);
      for (const [name, amount, count] of rows) {
        const y = doc.y;
        doc.font("Helvetica").fontSize(10).fillColor(INK).text(name, L, y, { width: W * 0.55 });
        doc.fillColor(MUTED).text(`${count} ${count === 1 ? "entry" : "entries"}`, L + W * 0.55, y, { width: W * 0.2 });
        doc.fillColor(INK).text(rs(amount), L + W * 0.75, y, { width: W * 0.25, align: "right" });
        doc.moveTo(L, doc.y + 3).lineTo(L + W, doc.y + 3).lineWidth(0.5).strokeColor(LINE).stroke();
        doc.y += 6;
      }
      doc.moveDown(0.8);
    };
    smallTable("Spent on", s.byKind.map((k) => [kindLabel(k.kind), k.amount, k.count]));
    smallTable("Expenses by category", s.byCategory.map((c) => [c.category, c.amount, c.count]));

    // Line items
    const multi = s.sites.length > 1;
    const cols = multi
      ? [
          { h: "Date", w: 0.12 },
          { h: "Site", w: 0.17 },
          { h: "Type", w: 0.12 },
          { h: "Item", w: 0.17 },
          { h: "Details", w: 0.25 },
          { h: "Amount", w: 0.17, right: true },
        ]
      : [
          { h: "Date", w: 0.12 },
          { h: "Type", w: 0.13 },
          { h: "Item", w: 0.2 },
          { h: "Details / person", w: 0.37 },
          { h: "Amount", w: 0.18, right: true },
        ];
    const drawHead = () => {
      const y = doc.y;
      doc.rect(L, y, W, 18).fill("#eef5f2");
      let x = L;
      doc.fillColor(GREEN).font("Helvetica-Bold").fontSize(8.5);
      for (const c of cols) {
        doc.text(c.h, x + 4, y + 5, { width: W * c.w - 8, align: c.right ? "right" : "left" });
        x += W * c.w;
      }
      doc.y = y + 22;
    };
    const table = (title: string, rows: string[][], total: string) => {
      if (doc.y > bottom() - 80) doc.addPage();
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(title, L, doc.y);
      doc.moveDown(0.4);
      drawHead();
      doc.font("Helvetica").fontSize(8.5);
      for (const r of rows) {
        const h = Math.max(...r.map((t, i) => doc.heightOfString(t, { width: W * cols[i].w - 8 }))) + 6;
        if (doc.y + h > bottom()) {
          doc.addPage();
          drawHead();
          doc.font("Helvetica").fontSize(8.5);
        }
        const y = doc.y;
        let x = L;
        r.forEach((t, i) => {
          doc.fillColor(i === r.length - 1 ? INK : i === 0 ? MUTED : INK).text(t, x + 4, y + 3, { width: W * cols[i].w - 8, align: cols[i].right ? "right" : "left" });
          x += W * cols[i].w;
        });
        doc.y = y + h;
        doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.5).strokeColor(LINE).stroke();
      }
      if (doc.y > bottom() - 20) doc.addPage();
      const y = doc.y + 6;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("Total", L + 4, y, { width: W * 0.6 });
      doc.text(total, L + W * 0.5, y, { width: W * 0.5 - 4, align: "right" });
      doc.y = y + 24;
    };

    if (s.lines.length === 0) {
      doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No costs recorded in this period.", L, doc.y);
    } else {
      table(
        "All costs",
        s.lines.map((l) => {
          const detail = [l.detail, l.by && `by ${l.by}`, l.mode].filter(Boolean).join(" · ");
          return multi
            ? [dateStr(l.date), l.site, kindLabel(l.kind), l.head, detail, rs(l.amount)]
            : [dateStr(l.date), kindLabel(l.kind), l.head, detail, rs(l.amount)];
        }),
        rs(s.totalCost),
      );
    }

    if (s.receipts && s.receipts.length) {
      table(
        "Received from owner",
        s.receipts.map((r) => {
          const detail = [`Receipt #${r.receiptNo}`, r.mode, r.reference].filter(Boolean).join(" · ");
          return multi ? [dateStr(r.date), r.site, "Payment", r.stage, detail, rs(r.amount)] : [dateStr(r.date), "Payment", r.stage, detail, rs(r.amount)];
        }),
        rs(s.totalReceived ?? 0),
      );
    }

    // Footer on every page
    const range = doc.bufferedPageRange();
    const made = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // writing inside the bottom margin would make pdfkit start a new blank page
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 30;
      doc.font("Helvetica").fontSize(8).fillColor(MUTED);
      doc.text(`Made with BuildTrack on ${made}`, L, y, { width: W / 2, lineBreak: false });
      doc.text(`Page ${i - range.start + 1} of ${range.count}`, L + W / 2, y, { width: W / 2, align: "right", lineBreak: false });
    }
    doc.end();
  });
}
