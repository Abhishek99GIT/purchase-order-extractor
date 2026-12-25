"use client";

import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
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

const emptyToNull = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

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
    setFields((f) => ({ ...f, [key]: emptyToNull(value) }));
    setDirty(true);
  };

  const columns = useMemo<ColDef<Row>[]>(
    () => [
      { headerName: "#", field: "lineNo", width: 64, editable: true },
      { headerName: "Part No.", field: "partNumber", width: 120, editable: true },
      { headerName: "Description", field: "description", flex: 1, minWidth: 220, editable: true, wrapText: true, autoHeight: true, cellEditor: "agLargeTextCellEditor", cellEditorPopup: true },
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
        cellStyle: (p) => ({ color: p.value ? "#c62828" : "#2e7d32", fontWeight: 600 }),
        valueFormatter: (p) => (p.value === null ? "✓" : p.value === "incomplete" ? "missing" : `✗ ${p.value}`),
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
            aria-label="remove line"
            onClick={() => {
              setRows((r) => r.filter((x) => x.rowId !== p.data?.rowId));
              setDirty(true);
            }}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        ),
      },
    ],
    [setDirty],
  );

  function onCellValueChanged(e: CellValueChangedEvent<Row>) {
    const field = e.colDef.field as keyof LineItemInput | undefined;
    if (!field || !e.data) return;
    const value = emptyToNull(e.newValue);
    setRows((r) => r.map((x) => (x.rowId === e.data!.rowId ? { ...x, [field]: value } : x)));
    setDirty(true);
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
        ...fields,
        lineItems: rows.map((r) => ({
          lineNo: r.lineNo,
          partNumber: r.partNumber,
          description: r.description,
          quantity: r.quantity,
          unit: r.unit,
          unitPrice: r.unitPrice,
          lineTotal: r.lineTotal,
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
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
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
                value={fields[f.key] ?? ""}
                onChange={(e) => setField(f.key, e.target.value)}
                error={f.type === "amount" && amountError(fields[f.key])}
                helperText={f.type === "amount" && amountError(fields[f.key]) ? "Enter a number, e.g. 20000.00" : undefined}
                slotProps={{ inputLabel: f.type === "date" ? { shrink: true } : undefined }}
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
        <Box sx={{ height: Math.min(480, 110 + rows.length * 52) }}>
          <DataGrid<Row>
            rowData={rows}
            columnDefs={columns}
            getRowId={(p) => p.data.rowId}
            singleClickEdit
            stopEditingWhenCellsLoseFocus
            onCellValueChanged={onCellValueChanged}
            defaultColDef={{ sortable: false }}
          />
        </Box>
        <Typography variant="caption" color="text.secondary">
          Click a cell to edit. Amounts are plain numbers (e.g. 20000.00).
        </Typography>

        <Stack direction="row" spacing={3} sx={{ justifyContent: "flex-end", alignItems: "center" }}>
          <Typography>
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
