"use client";

import DownloadIcon from "@mui/icons-material/Download";
import SearchIcon from "@mui/icons-material/Search";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputAdornment from "@mui/material/InputAdornment";
import InputLabel from "@mui/material/InputLabel";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { ColDef, ICellRendererParams, SortChangedEvent } from "ag-grid-community";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DataGrid } from "@/components/grid/data-grid";
import { usePoList, usePoYears, usePrefetchPo } from "@/hooks/use-purchase-orders";
import { exportUrl, pageImageUrl } from "@/lib/api/client";
import { friendlyError } from "@/lib/api/errors";
import { PO_SORT_KEYS, type PoSortKey, type PurchaseOrderListItem } from "@/lib/api/types";
import { formatAmount, formatDate } from "@/lib/format";
import { useListFilters } from "./use-list-filters";

export function PoListView() {
  const router = useRouter();
  const { filters, setFilters } = useListFilters();
  const list = usePoList(filters);
  const years = usePoYears();
  const prefetch = usePrefetchPo();

  // Search box: type freely, push to the URL after a short pause.
  const [search, setSearch] = useState(filters.q ?? "");
  // When the URL changes from outside (back button, link), show its search text.
  // Adjusting state during render avoids an extra effect pass.
  const [urlQ, setUrlQ] = useState(filters.q);
  if (filters.q !== urlQ) {
    setUrlQ(filters.q);
    setSearch(filters.q ?? "");
  }
  useEffect(() => {
    if ((filters.q ?? "") === search) return;
    const t = setTimeout(() => setFilters({ q: search.trim() || undefined }), 350);
    return () => clearTimeout(t);
  }, [search, filters.q, setFilters]);

  const columns = useMemo<ColDef<PurchaseOrderListItem>[]>(() => {
    // The server sorts (it has every PO; the browser only has this page). The grid just shows
    // the arrow: a comparator that calls everything equal keeps the server's order.
    const sorted = (colId: PoSortKey): ColDef<PurchaseOrderListItem> => ({
      colId,
      sortable: true,
      comparator: () => 0,
      sort: filters.sort === colId ? filters.dir : null,
    });
    return [
      {
        headerName: "",
        colId: "thumb",
        width: 64,
        sortable: false,
        resizable: false,
        cellRenderer: (p: ICellRendererParams<PurchaseOrderListItem>) =>
          p.data?.pages[0] ? (
            // eslint-disable-next-line @next/next/no-img-element -- streamed from our API, not optimisable
            <img
              src={pageImageUrl(p.data.pages[0].id, "thumb")}
              alt=""
              loading="lazy"
              style={{ width: 36, height: 48, objectFit: "cover", borderRadius: 4, marginTop: 4 }}
            />
          ) : null,
      },
      { ...sorted("poNumber"), headerName: "PO Number", field: "poNumber", flex: 1, minWidth: 140, valueFormatter: (p) => p.value ?? "—" },
      { ...sorted("orderDate"), headerName: "Order Date", field: "orderDate", width: 130, valueFormatter: (p) => formatDate(p.value) },
      { ...sorted("vendorName"), headerName: "Vendor", field: "vendorName", flex: 1.5, minWidth: 160 },
      { ...sorted("buyerName"), headerName: "Buyer", field: "buyerName", flex: 1.5, minWidth: 160 },
      {
        ...sorted("total"),
        headerName: "Total",
        width: 150,
        type: "rightAligned",
        valueGetter: (p) => p.data?.headerAmount ?? p.data?.subTotal ?? null,
        valueFormatter: (p) => formatAmount(p.value, p.data?.currency),
      },
      { ...sorted("items"), headerName: "Items", width: 90, valueGetter: (p) => p.data?._count.lineItems ?? 0, type: "rightAligned" },
      { ...sorted("label"), headerName: "Label", field: "label", width: 160 },
    ];
  }, [filters.sort, filters.dir]);

  // Header click: put the new sort in the URL, which refetches page 1 sorted by the server.
  function onSortChanged(e: SortChangedEvent<PurchaseOrderListItem>) {
    const col = e.api.getColumnState().find((c) => c.sort);
    const sort = PO_SORT_KEYS.find((k) => k === col?.colId);
    const dir = sort ? (col?.sort ?? "desc") : undefined;
    if (sort === filters.sort && (!sort || dir === filters.dir)) return; // our own columnDefs update
    setFilters({ sort, dir: sort && dir === "asc" ? "asc" : sort ? "desc" : undefined });
  }

  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="h5">Purchase orders</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<DownloadIcon />} href={exportUrl("xlsx", filters)}>
            Excel
          </Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} href={exportUrl("csv", filters)}>
            CSV
          </Button>
        </Stack>
      </Stack>

      <Paper sx={{ p: 2 }}>
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <TextField
            placeholder="PO number, product, vendor…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 300, flexGrow: 1 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel id="year-label">Year</InputLabel>
            <Select
              labelId="year-label"
              label="Year"
              value={filters.year ?? ""}
              onChange={(e) => {
                const v = String(e.target.value);
                setFilters({ year: v === "" ? undefined : Number(v) });
              }}
            >
              <MenuItem value="">All years</MenuItem>
              {(years.data ?? []).map((y) => (
                <MenuItem key={y} value={y}>
                  {y}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {list.isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" loading={list.isFetching} onClick={() => void list.refetch()}>
              Try again
            </Button>
          }
        >
          Could not load the purchase orders. {friendlyError(list.error)}
        </Alert>
      )}

      <Paper sx={{ overflow: "hidden" }}>
        <Box sx={{ height: 4 }}>{list.isFetching && <LinearProgress />}</Box>
        {list.data && list.data.total === 0 ? (
          // Our own empty message: AG Grid's built-in empty overlay showed its spinner instead.
          <Stack spacing={1} sx={{ alignItems: "center", justifyContent: "center", textAlign: "center", minHeight: 360, p: 3 }}>
            <Typography variant="h6">
              {filters.q || filters.year ? "No purchase orders match your search" : "No approved purchase orders yet"}
            </Typography>
            <Typography color="text.secondary">
              {filters.q || filters.year
                ? "Try a different search or year."
                : "Click New PO at the top to add one. It appears here once you approve it."}
            </Typography>
          </Stack>
        ) : (
          <Box sx={{ height: "calc(100vh - 330px)", minHeight: 360 }}>
            <DataGrid<PurchaseOrderListItem>
              rowData={list.data?.items}
              columnDefs={columns}
              getRowId={(p) => p.data.id}
              rowHeight={56}
              loading={list.isPending}
              onRowClicked={(e) => e.data && router.push(`/pos/${e.data.id}`)}
              onCellMouseOver={(e) => e.data && prefetch(e.data.id)}
              onSortChanged={onSortChanged}
              rowStyle={{ cursor: "pointer" }}
            />
          </Box>
        )}
      </Paper>

      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">
          {total} purchase order{total === 1 ? "" : "s"}
        </Typography>
        <Pagination count={pageCount} page={filters.page} onChange={(_e, page) => setFilters({ page })} />
      </Stack>
    </Stack>
  );
}
