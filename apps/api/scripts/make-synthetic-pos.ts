/**
 * Generates fictional purchase-order photos for testing (no real business data).
 * Usage: npx tsx scripts/make-synthetic-pos.ts [outDir]   (default ../../data/samples-synthetic)
 * Each PO is a subfolder (bulk-import layout). Expected values are written to expected.json.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const out = path.resolve(process.argv[2] ?? "../../data/samples-synthetic");
const W = 1240;
const H = 1754; // A4 at 150 dpi

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const t = (x: number, y: number, s: string, size = 22, extra = "") =>
  `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" ${extra}>${esc(s)}</text>`;
const hand = (x: number, y: number, s: string, rot = -8) =>
  `<text x="${x}" y="${y}" font-family="Segoe Script, Comic Sans MS, cursive" font-size="46" fill="#1d3fa8" transform="rotate(${rot} ${x} ${y})">${esc(s)}</text>`;

interface Item { part: string; desc: string; qty: string; unit: string; price: string; total: string }

function table(y0: number, items: Item[]) {
  const cols = [60, 120, 300, 760, 860, 960, 1100];
  let s = `<rect x="50" y="${y0}" width="1140" height="40" fill="#e6e6e6"/>`;
  ["#", "Part No.", "Description", "Qty", "Unit", "Rate", "Amount"].forEach((h, i) => (s += t(cols[i]!, y0 + 27, h, 20, 'font-weight="bold"')));
  items.forEach((it, r) => {
    const y = y0 + 75 + r * 45;
    [String(r + 1), it.part, it.desc, it.qty, it.unit, it.price, it.total].forEach((v, i) => (s += t(cols[i]!, y, v, 19)));
    s += `<line x1="50" y1="${y + 15}" x2="1190" y2="${y + 15}" stroke="#bbb"/>`;
  });
  return { svg: s, end: y0 + 75 + items.length * 45 };
}

async function photo(svg: string, opts: { rotate: number; blur: number; dark: number }) {
  const page = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fbfaf5"/>${svg}</svg>`))
    .png()
    .toBuffer();
  // Phone-photo look: slight rotation on a darker background, blur, lower brightness, JPEG.
  return sharp(page)
    .rotate(opts.rotate, { background: "#6b4b3a" })
    .blur(opts.blur)
    .modulate({ brightness: opts.dark })
    .resize({ width: 1200 })
    .jpeg({ quality: 78 })
    .toBuffer();
}

const pos = [
  {
    folder: "acme-4500012345",
    expected: { poNumber: "4500012345", orderDate: "2025-03-15", subTotal: "51250", headerAmount: "60475", needsReview: false },
    pages: [
      () => {
        let s = t(60, 90, "ACME INDUSTRIAL SUPPLIES PVT LTD", 34, 'font-weight="bold"') + t(60, 125, "Plot 12, MIDC Industrial Area, Pune 411019", 20);
        s += t(760, 90, "PURCHASE ORDER", 34, 'font-weight="bold"') + t(760, 135, "PO No: 4500012345", 24) + t(760, 170, "PO Date: 15/03/2025", 24) + t(760, 205, "Delivery Date: 30/03/2025", 22);
        s += t(60, 260, "Supplier:", 22, 'font-weight="bold"') + t(60, 292, "Shree Ganesh Hardware Traders", 22) + t(60, 322, "45 Market Yard, Nashik 422001", 20);
        s += t(60, 420, "Terms: Payment 30 days from invoice. Prices inclusive of packing.", 20) + t(60, 455, "Please quote the PO number on all invoices and delivery challans.", 20);
        s += hand(700, 520, "Rcvd 02/04/2025 - OK");
        return s;
      },
      () => {
        const { svg, end } = table(80, [
          { part: "BRG-6205", desc: "Ball bearing 6205 ZZ", qty: "50", unit: "NOS", price: "185.00", total: "9,250.00" },
          { part: "VB-B52", desc: "V-belt B-52", qty: "20", unit: "NOS", price: "420.00", total: "8,400.00" },
          { part: "GRS-EP2", desc: "Grease EP-2 (18 kg bucket)", qty: "8", unit: "BKT", price: "4,200.00", total: "33,600.00" },
        ]);
        let s = svg + t(760, end + 50, "Sub Total:", 22) + t(1000, end + 50, "51,250.00", 22);
        s += t(760, end + 90, "GST @ 18%:", 22) + t(1000, end + 90, "9,225.00", 22);
        s += t(760, end + 135, "Grand Total (INR):", 24, 'font-weight="bold"') + t(1000, end + 135, "60,475.00", 24, 'font-weight="bold"');
        s += hand(150, end + 260, "check rate 4,200?", 6);
        return s;
      },
    ],
  },
  {
    folder: "bharat-agro-0871",
    expected: { poNumber: "BAC/24-25/0871", orderDate: "2024-01-02", needsReview: true, note: "line 2 arithmetic wrong on purpose" },
    pages: [
      () => {
        let s = t(60, 90, "Bharat Agro Chemicals Ltd.", 36, 'font-weight="bold"') + t(60, 125, "Survey No. 88, Hosur Road, Bengaluru 560100", 20);
        s += t(60, 200, "PURCHASE ORDER No.  BAC/24-25/0871", 28, 'font-weight="bold"') + t(60, 240, "Order Date: 02-Jan-2024", 24) + t(500, 240, "Required By: 20-Jan-2024", 24);
        s += t(60, 300, "To: Deccan Packaging Industries, Hyderabad", 22);
        const { svg, end } = table(360, [
          { part: "CTN-5PLY", desc: "Corrugated carton 5-ply 40x30x30 cm", qty: "1000", unit: "PCS", price: "38.50", total: "38,500.00" },
          { part: "TAPE-48", desc: "BOPP tape 48mm x 65m", qty: "5", unit: "BOX", price: "120.00", total: "650.00" },
        ]);
        s += svg + t(760, end + 50, "Total:", 24, 'font-weight="bold"') + t(1000, end + 50, "39,150.00", 24, 'font-weight="bold"');
        s += t(60, end + 160, "Authorised Signatory", 20);
        s += hand(80, end + 130, "R.K. 05/01/24", -4);
        return s;
      },
    ],
  },
];

await mkdir(out, { recursive: true });
const expected: Record<string, unknown> = {};
for (const po of pos) {
  const dir = path.join(out, po.folder);
  await mkdir(dir, { recursive: true });
  for (const [i, make] of po.pages.entries()) {
    const img = await photo(make(), { rotate: i % 2 ? -2.5 : 1.8, blur: 0.8, dark: 0.92 });
    await writeFile(path.join(dir, `page-${i + 1}.jpg`), img);
  }
  expected[po.folder] = po.expected;
}
await writeFile(path.join(out, "expected.json"), JSON.stringify(expected, null, 2));
console.log(`Wrote ${pos.length} synthetic POs to ${out}`);
