import * as z from "zod";

/**
 * Amounts are decimal strings ("20000.00"), never JS numbers, so no
 * precision is lost between the model, validation and the database.
 * Grouping commas and currency text are stripped by `parseAmount` in validate.ts.
 */
const amount = z
  .string()
  .nullable()
  .describe('Plain decimal number as printed, e.g. "20000.00". No currency symbol. null if unreadable.');

const printed = z.string().nullable();

export const LineItemSchema = z.object({
  lineNo: z.string().nullable().describe("Line number as printed, or null."),
  partNumber: z
    .string()
    .nullable()
    .describe('Part/item/material code as printed. null if absent or printed as "Not Available"/"N/A".'),
  description: z.string().nullable().describe("Item/service description only, without the part number."),
  quantity: amount.describe('Quantity as a decimal string, e.g. "1". null if unreadable.'),
  unit: z.string().nullable().describe('Unit of measure as printed, e.g. "EA", "KG", "NOS". null if absent.'),
  unitPrice: amount,
  lineTotal: amount,
});

export const PoExtractionSchema = z.object({
  poNumber: z.string().nullable().describe("Purchase order number exactly as printed. null if not visible."),
  orderDate: z
    .string()
    .nullable()
    .describe('Date the PO was ordered/submitted, as ISO "YYYY-MM-DD". Printed text only. null if not found.'),
  orderDateLabel: z
    .string()
    .nullable()
    .describe('The printed label next to the chosen date, e.g. "Order submitted on".'),
  currency: z.string().nullable().describe('ISO currency code, e.g. "INR". null if not shown.'),
  buyerName: z.string().nullable().describe("Company issuing the PO (the buyer)."),
  vendorName: z.string().nullable().describe("Supplier/vendor the PO is addressed to."),
  lineItems: z.array(LineItemSchema),
  subTotalPrinted: printed.describe(
    'Character-by-character transcription of the sub-total exactly as visible in the photo, with "?" for every character that is faded, hidden or unclear.',
  ),
  subTotal: amount.describe("Printed sub-total of the line items, before taxes if shown separately."),
  headerAmountPrinted: printed.describe(
    'Character-by-character transcription of the header/summary total exactly as visible, with "?" for every unclear character.',
  ),
  headerAmount: amount.describe("Total amount printed in the PO header/summary, if any."),
  unreadableFields: z
    .array(z.string())
    .describe("Names of fields that are present on the page but could not be read reliably."),
  handwrittenNotes: z
    .array(z.string())
    .describe("Handwritten text, stamps or scribbles seen on the pages. Never used as data."),
});

export type LineItemExtraction = z.infer<typeof LineItemSchema>;
export type PoExtraction = z.infer<typeof PoExtractionSchema>;
