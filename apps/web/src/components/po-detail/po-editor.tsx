"use client";

import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { CellValueChangedEvent, ColDef, ICellRendererParams } from "ag-grid-community";
import { useCallback, useMemo, useState } from "react";
import { DataGrid } from "@/components/grid/data-grid";
import { useUpdatePo } from "@/hooks/use-purchase-orders";
import type { LineItemInput, PurchaseOrder, UpdatePoInput } from "@/lib/api/types";
import { amountsClose, formatAmount as plainAmount, lineProblem, parseAmount, sumAmounts } from "@po/shared";
import { formatAmount } from "@/lib/format";
import { friendlyError } from "@/lib/api/errors";
import { localId } from "@/lib/local-id";

type Row = LineItemInput & { rowId: string };

type Fields = Required<Omit<UpdatePoInput, "lineItems" | "approve">>;

const FIELD_DEFS: { key: keyof Fields; label: string; type?: "date" | "amount"; xs?: number }[] = [
  { key: "poNumber", label: "PO number" },
  { key: "orderDate", label: "Order date", type: "date" },
  { key: "currency", label: "Currency" },
  { key: "label", label: "Label" },
  { key: "vendorName", label: "Vendor (supplier)" },
  { key: "buyerName", label: "Buyer" },
  { key: "subTotal", label: "Sub-total", type: "amount" },
  { key: "headerAmount", label: "PO total (incl. taxes if shown)", type: "amount" },
];

function initialFields(po: PurchaseOrder): Fields {
  return {
    poNumber: po.poNumber,
    orderDate: po.orderDate?.slice(0, 10) ?? null,
    currency: po.currency,
    label: po.label,
    vendorName: po.vendorName,
    buyerName: po.buyerName,
    subTotal: po.subTotal,
    headerAmount: po.headerAmount,
  };
}

const toRows = (po: PurchaseOrder): Row[] =>
  po.lineItems.map((li) => ({
    rowId: li.id,
    lineNo: li.lineNo,
    partNumber: li.partNumber,
    description: li.description,
    quantity: li.quantity,
    unit: li.unit,
    unitPrice: li.unitPrice,
    lineTotal: li.lineTotal,
  }));

/** Plain words for a line's arithmetic check (null = fine). */
function checkText(problem: string | null): string {
  if (problem === null) return "✓";
  return problem === "incomplete" ? "missing" : `✗ ${problem}`;
}

/** Trimmed text, or null when empty. Applied on save, not while typing (spaces must be typeable). */
const emptyToNull = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
/** While editing: keep the text as typed; only an empty box becomes null. */
const rawOrNull = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));

/**
 * Editable extracted data. Approve sends everything with approve=true: the API re-runs all checks,
 * saves and approves in one step. On an approved PO the same button approves the changes.
 */
export function PoEditor({
  po,
  onDirtyChange,
  onApproved,
}: {
  po: PurchaseOrder;
  onDirtyChange?: (dirty: boolean) => void;
  onApproved: () => void;
}) {
  const alreadyApproved = po.status === "APPROVED";
  const theme = useTheme();
  // Phones edit line items as small forms; the table needs a wide screen.
  const narrow = useMediaQuery(theme.breakpoints.down("md"));
  const save = useUpdatePo(po.id);
  const [fields, setFields] = useState<Fields>(() => initialFields(po));
  const [rows, setRows] = useState<Row[]>(() => toRows(po));
  const [dirty, setDirtyState] = useState(false);
  // Event-time update (not an effect) so the page knows about unsaved edits, e.g. to block Approve.
  const setDirty = useCallback(
    (d: boolean) => {
      setDirtyState(d);
      onDirtyChange?.(d);
    },
    [onDirtyChange],
  );

  const setField = (key: keyof Fields, value: string) => {
    setFields((f) => ({ ...f, [key]: rawOrNull(value) }));
    setDirty(true);
  };

  const removeRow = useCallback(
    (rowId: string) => {
      setRows((r) => r.filter((x) => x.rowId !== rowId));
      setDirty(true);
    },
    [setDirty],
  );

  const columns = useMemo<ColDef<Row>[]>(
    () => [
      { headerName: "#", field: "lineNo", width: 64, editable: true },
      { headerName: "Part No.", field: "partNumber", width: 120, editable: true },
      {
        headerName: "Description",
        field: "description",
        flex: 1,
        minWidth: 220,
        editable: true,
        wrapText: true,
        autoHeight: true,
        // Wrapped lines need normal spacing: the grid's line height is the whole row height.
        cellStyle: { lineHeight: "1.45", paddingTop: 10, paddingBottom: 10 },
        cellEditor: "agLargeTextCellEditor",
        cellEditorPopup: true,
      },
      { headerName: "Qty", field: "quantity", width: 90, editable: true, type: "rightAligned" },
      { headerName: "Unit", field: "unit", width: 80, editable: true },
      { headerName: "Unit price", field: "unitPrice", width: 130, editable: true, type: "rightAligned", valueFormatter: (p) => formatAmount(p.value) },
      { headerName: "Line total", field: "lineTotal", width: 140, editable: true, type: "rightAligned", valueFormatter: (p) => formatAmount(p.value) },
      {
        headerName: "Check",
        colId: "check",
        width: 120,
        sortable: false,
        valueGetter: (p) => (p.data ? lineProblem(p.data.quantity, p.data.unitPrice, p.data.lineTotal) : null),
        cellStyle: (p) => ({ color: p.value ? theme.palette.error.main : theme.palette.success.main, fontWeight: 600 }),
        valueFormatter: (p) => checkText(p.value as string | null),
      },
      {
        headerName: "",
        colId: "remove",
        width: 56,
        sortable: false,
        resizable: false,
        cellRenderer: (p: ICellRendererParams<Row>) => (
          <IconButton
            size="small"
            aria-label={`Remove line ${p.data?.lineNo ?? ""}`.trim()}
            onClick={() => p.data && removeRow(p.data.rowId)}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [removeRow, theme],
  );

  function updateRow(rowId: string, field: keyof LineItemInput, raw: unknown) {
    const value = rawOrNull(raw);
    setRows((r) => r.map((x) => (x.rowId === rowId ? { ...x, [field]: value } : x)));
    setDirty(true);
  }


  function onCellValueChanged(e: CellValueChangedEvent<Row>) {
    const field = e.colDef.field as keyof LineItemInput | undefined;
    if (!field || !e.data) return;
    updateRow(e.data.rowId, field, e.newValue);
  }

  // Live totals check (the API repeats it on save).
  const lineSum = sumAmounts(rows.map((r) => r.lineTotal));
  const sub = parseAmount(fields.subTotal);
  const header = parseAmount(fields.headerAmount);
  const ref = sub ?? header;
  const totalsOk = lineSum !== null && ref !== null && amountsClose(lineSum, ref);

  const amountError = (v: string | null) => v !== null && parseAmount(v) === null;
  const invalid = FIELD_DEFS.some((f) => f.type === "amount" && amountError(fields[f.key]));

  function submit() {
    save.mutate(
      {
        ...(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, emptyToNull(v)])) as Fields),
        lineItems: rows.map((r) => ({
          lineNo: emptyToNull(r.lineNo),
          partNumber: emptyToNull(r.partNumber),
          description: emptyToNull(r.description),
          quantity: emptyToNull(r.quantity),
          unit: emptyToNull(r.unit),
          unitPrice: emptyToNull(r.unitPrice),
          lineTotal: emptyToNull(r.lineTotal),
        })),
        approve: true,
      },
      {
        onSuccess: () => {
          setDirty(false);
          onApproved();
        },
      },
    );
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Stack spacing={2}>
        {/* Stays in view while scrolling through the fields, so Approve is always one tap away. */}
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            position: "sticky",
            top: { xs: 56, sm: 64 },
            zIndex: 3,
            bgcolor: "background.paper",
            mx: -2,
            mt: -2,
            px: 2,
            py: 1.5,
            borderBottom: 1,
            borderColor: "divider",
            borderTopLeftRadius: 8,
            borderTopRightRadius: 8,
          }}
        >
          <Typography variant="h6">{alreadyApproved ? "PO details" : "Check the details"}</Typography>
          <Button
            variant="contained"
            color="success"
            startIcon={<DoneAllIcon />}
            // Approved PO: nothing to approve until something changed.
            disabled={invalid || (alreadyApproved && !dirty)}
            loading={save.isPending}
            onClick={submit}
          >
            {alreadyApproved ? "Save & approve" : "Approve"}
          </Button>
        </Stack>
        {save.isError && <Alert severity="error">{friendlyError(save.error)}</Alert>}
        {alreadyApproved ? (
          <Alert severity="info" variant="outlined">
            To correct something, change it below and click Save &amp; approve.
          </Alert>
        ) : (
          <Alert severity="info" variant="outlined">
            Compare with the photos and correct anything that is wrong, then click Approve.
          </Alert>
        )}

        <Grid container spacing={2}>
          {FIELD_DEFS.map((f) => (
            <Grid key={f.key} size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label={f.label}
                type={f.type === "date" ? "date" : "text"}
                autoComplete="off"
                value={fields[f.key] ?? ""}
                onChange={(e) => setField(f.key, e.target.value)}
                error={f.type === "amount" && amountError(fields[f.key])}
                helperText={f.type === "amount" && amountError(fields[f.key]) ? "Enter a number, e.g. 20000.00" : undefined}
                slotProps={{
                  inputLabel: f.type === "date" ? { shrink: true } : undefined,
                  htmlInput: f.type === "amount" ? { inputMode: "decimal", spellCheck: false } : { spellCheck: false },
                }}
              />
            </Grid>
          ))}
        </Grid>

        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            Line items ({rows.length})
          </Typography>
          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => {
              setRows((r) => [
                ...r,
                { rowId: localId("row"), lineNo: String(r.length + 1), partNumber: null, description: null, quantity: null, unit: null, unitPrice: null, lineTotal: null },
              ]);
              setDirty(true);
            }}
          >
            Add line
          </Button>
        </Stack>
        {narrow ? (
          <LineItemCards rows={rows} onChange={updateRow} onRemove={removeRow} />
        ) : (
          <>
            <DataGrid<Row>
              rowData={rows}
              columnDefs={columns}
              getRowId={(p) => p.data.rowId}
              domLayout="autoHeight"
              singleClickEdit
              stopEditingWhenCellsLoseFocus
              onCellValueChanged={onCellValueChanged}
              defaultColDef={{ sortable: false }}
            />
            <Typography variant="caption" color="text.secondary">
              Click a cell to edit. Amounts are plain numbers (e.g. 20000.00).
            </Typography>
          </>
        )}

        <Stack direction="row" spacing={2} useFlexGap sx={{ justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" }}>
          <Typography sx={{ fontVariantNumeric: "tabular-nums" }}>
            Line totals sum:{" "}
            <strong>{lineSum === null ? "incomplete" : formatAmount(plainAmount(lineSum), fields.currency)}</strong>
          </Typography>
          {ref !== null && lineSum !== null && (
            <Tooltip title={sub !== null ? "Compared with the sub-total" : "Compared with the PO total"}>
              <Typography color={totalsOk ? "success.main" : "error.main"} sx={{ fontWeight: 600 }}>
                {totalsOk ? "✓ matches" : `✗ differs from ${sub !== null ? "sub-total" : "PO total"}`}
              </Typography>
            </Tooltip>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}

const LINE_FIELDS: { key: keyof LineItemInput; label: string; amount?: boolean; half?: boolean }[] = [
  { key: "partNumber", label: "Part No.", half: true },
  { key: "unit", label: "Unit", half: true },
  { key: "quantity", label: "Qty", amount: true, half: true },
  { key: "unitPrice", label: "Unit price", amount: true, half: true },
  { key: "lineTotal", label: "Line total", amount: true },
];

/** Phone layout for line items: one small form per line instead of a wide table. */
function LineItemCards({
  rows,
  onChange,
  onRemove,
}: {
  rows: Row[];
  onChange: (rowId: string, field: keyof LineItemInput, value: string) => void;
  onRemove: (rowId: string) => void;
}) {
  if (rows.length === 0) {
    return <Typography color="text.secondary">No line items. Tap Add line to add one.</Typography>;
  }
  return (
    <Stack spacing={1.5}>
      {rows.map((r, i) => {
        const problem = lineProblem(r.quantity, r.unitPrice, r.lineTotal);
        return (
          <Paper key={r.rowId} sx={{ p: 1.5, bgcolor: "grey.50" }}>
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
              <Typography variant="subtitle2">Line {r.lineNo ?? i + 1}</Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 600, color: problem ? "error.main" : "success.main" }}
                >
                  {checkText(problem)}
                </Typography>
                <IconButton size="small" aria-label={`Remove line ${r.lineNo ?? i + 1}`} onClick={() => onRemove(r.rowId)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Stack>
            <Grid container spacing={1.5}>
              <Grid size={12}>
                <TextField
                  fullWidth
                  multiline
                  minRows={1}
                  label="Description"
                  value={r.description ?? ""}
                  onChange={(e) => onChange(r.rowId, "description", e.target.value)}
                />
              </Grid>
              {LINE_FIELDS.map((f) => (
                <Grid key={f.key} size={f.half ? 6 : 12}>
                  <TextField
                    fullWidth
                    label={f.label}
                    value={r[f.key] ?? ""}
                    onChange={(e) => onChange(r.rowId, f.key, e.target.value)}
                    autoComplete="off"
                    slotProps={{ htmlInput: { inputMode: f.amount ? "decimal" : "text", spellCheck: false } }}
                  />
                </Grid>
              ))}
            </Grid>
          </Paper>
        );
      })}
    </Stack>
  );
}
