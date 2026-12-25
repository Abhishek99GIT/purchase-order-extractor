import { Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";
import type { Prisma } from "../../generated/prisma/client.js";
import { PoStatus } from "../../generated/prisma/enums.js";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { formatAmount, parseAmount } from "../extraction/extraction.validation.js";
import { buildPoOrderBy, buildPoWhere, type PoFilters, type PoSortKey } from "../purchase-orders/po-filters.js";

/** One row per PO; its line items are listed one per line inside the "Line Items" cell. */
interface ExportRow {
  poNumber: string;
  orderDate: string;
  year: number | null;
  vendorName: string;
  buyerName: string;
  currency: string;
  itemCount: number;
  lineItems: string;
  subTotal: string | null;
  headerAmount: string | null;
  needsReview: boolean;
  reviewReasons: string;
  label: string;
}

const COLUMNS: { key: keyof ExportRow; header: string; numeric?: boolean; money?: boolean; width?: number }[] = [
  { key: "poNumber", header: "PO Number", width: 16 },
  { key: "orderDate", header: "Order Date", width: 12 },
  { key: "year", header: "Year", numeric: true, width: 7 },
  { key: "vendorName", header: "Vendor", width: 28 },
  { key: "buyerName", header: "Buyer", width: 28 },
  { key: "currency", header: "Currency", width: 9 },
  { key: "itemCount", header: "Items", numeric: true, width: 7 },
  { key: "lineItems", header: "Line Items", width: 70 },
  { key: "subTotal", header: "PO Sub-total", numeric: true, money: true, width: 14 },
  { key: "headerAmount", header: "PO Total", numeric: true, money: true, width: 14 },
  { key: "needsReview", header: "Needs Review", width: 12 },
  { key: "reviewReasons", header: "Review Reasons", width: 50 },
  { key: "label", header: "Label", width: 20 },
];

/** A Prisma Decimal, or anything else whose toString() is a plain decimal. */
type DecimalLike = { toString(): string } | null;

interface LineForText {
  partNumber: string | null;
  description: string | null;
  quantity: DecimalLike;
  unit: string | null;
  unitPrice: DecimalLike;
  lineTotal: DecimalLike;
}

/** e.g. "[ABC-1] Hydraulic pump - 2 EA x 5,000.00 = 10,000.00"; missing parts are left out, never guessed. */
export function lineItemText(li: LineForText): string {
  const money = (d: DecimalLike) => {
    const v = parseAmount(d?.toString());
    return v === null ? null : groupThousands(formatAmount(v));
  };
  const name = [li.partNumber ? `[${li.partNumber}]` : "", li.description ?? ""].filter(Boolean).join(" ") || "(no description)";
  const qty = li.quantity ? [li.quantity.toString(), li.unit ?? ""].filter(Boolean).join(" ") : null;
  const price = money(li.unitPrice);
  const total = money(li.lineTotal);
  let calc = "";
  if (qty && price) calc = `${qty} x ${price}`;
  else if (qty) calc = qty;
  else if (price) calc = `@ ${price}`;
  if (total) calc = calc ? `${calc} = ${total}` : total;
  return calc ? `${name} - ${calc}` : name;
}

function groupThousands(s: string): string {
  const [int, frac] = s.split(".");
  return `${int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${frac}`;
}

@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  async rows(q: PoFilters & { sort?: PoSortKey; dir?: "asc" | "desc" }): Promise<ExportRow[]> {
    const where: Prisma.PurchaseOrderWhereInput = {
      ...buildPoWhere(q),
      // Without a status filter, export what the app lists: approved POs only.
      status: q.status ?? PoStatus.APPROVED,
    };
    const pos = await this.prisma.purchaseOrder.findMany({
      where,
      // Same order as the list when it is sorted; otherwise oldest first (a ledger reads that way).
      orderBy: q.sort
        ? buildPoOrderBy(q.sort, q.dir ?? "desc")
        : [{ orderDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      include: { lineItems: { orderBy: { position: "asc" } } },
      omit: { rawExtraction: true },
    });
    return pos.map((po) => ({
      poNumber: po.poNumber ?? "",
      orderDate: po.orderDate?.toISOString().slice(0, 10) ?? "",
      year: po.year,
      vendorName: po.vendorName ?? "",
      buyerName: po.buyerName ?? "",
      currency: po.currency ?? "",
      itemCount: po.lineItems.length,
      // CSV keeps "\n" inside the quoted cell; Excel shows it as separate lines (wrapText below).
      lineItems: po.lineItems.map(lineItemText).join("\n"),
      subTotal: po.subTotal?.toString() ?? null,
      headerAmount: po.headerAmount?.toString() ?? null,
      needsReview: po.needsReview,
      reviewReasons: po.reviewReasons.join("; "),
      label: po.label ?? "",
    }));
  }

  toCsv(rows: ExportRow[]): string {
    const lines = [COLUMNS.map((c) => csvCell(c.header)).join(",")];
    for (const r of rows) {
      lines.push(
        COLUMNS.map((c) => {
          const v = r[c.key];
          if (v === null) return "";
          if (c.numeric || typeof v === "boolean") return String(v);
          return csvCell(guardFormula(String(v)));
        }).join(","),
      );
    }
    // BOM so Excel opens UTF-8 (₹, accents) correctly.
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  async toXlsx(rows: ExportRow[]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.created = new Date();
    const ws = wb.addWorksheet("Purchase Orders", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 14 }));
    ws.getRow(1).font = { bold: true };
    for (const r of rows) {
      ws.addRow(
        Object.fromEntries(
          COLUMNS.map((c) => {
            const v = r[c.key];
            // Numbers become real Excel numbers so totals and sums work in the sheet.
            if (c.numeric) return [c.key, v === null || v === "" ? null : Number(v)];
            if (c.key === "needsReview") return [c.key, v ? "Yes" : "No"];
            return [c.key, v];
          }),
        ),
      );
    }
    for (const c of COLUMNS) if (c.money) ws.getColumn(c.key).numFmt = "#,##0.00";
    // Line items sit one per line in their cell, so wrap those cells and top-align every column.
    for (const c of COLUMNS) {
      const wrap = c.key === "lineItems" || c.key === "reviewReasons";
      ws.getColumn(c.key).alignment = wrap ? { wrapText: true, vertical: "top" } : { vertical: "top" };
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}

function csvCell(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Stops spreadsheet formula injection from text cells (e.g. a description starting with "="). */
function guardFormula(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
