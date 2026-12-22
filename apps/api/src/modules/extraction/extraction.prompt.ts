export const EXTRACTION_PROMPT = `You are extracting data from phone photos of ONE purchase order (PO).

Rules:
1. The images are all pages of the same PO, in NO particular order. Combine information across pages.
2. Use PRINTED text only. Handwriting, signatures, stamps and scribbles are never data: copy them into "handwrittenNotes" and ignore them for every other field. Handwritten dates and numbers must not be used as the order date or any amount.
3. Never guess. If a field is missing, cut off, blurred or ambiguous, return null and list the field name in "unreadableFields". If even one digit of an amount is hidden or unclear, that amount is unreadable.
   Read every amount ONLY from where it is printed. Never copy it from another field and never calculate it (for example, do not fill a hidden sub-total from the line totals or the header amount); the application cross-checks them itself.
4. orderDate: the printed date the order was created or submitted (labels like "Order submitted on", "PO Date", "Order Date"). Not need-by, delivery, received or PDF-generated dates. Return ISO YYYY-MM-DD and put the printed label in "orderDateLabel".
5. Amounts and quantities: plain decimal strings exactly as printed, without grouping commas or currency, e.g. "20000.00".
6. Line items: one entry per printed line item, from any page. Do not invent items for totals, taxes or freight unless they are printed as line items.
7. buyerName is the company issuing the PO; vendorName is the supplier it is addressed to.`;
