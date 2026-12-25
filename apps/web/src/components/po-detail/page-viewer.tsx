"use client";

import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageUploader } from "@/components/pages/page-uploader";
import { useDeletePage, useReorderPages } from "@/hooks/use-purchase-orders";
import { pageImageUrl } from "@/lib/api/client";
import { friendlyError } from "@/lib/api/errors";
import type { PoStatus, PurchaseOrder } from "@/lib/api/types";

/** Mirrors the API rule (PAGE_EDITABLE): pages change only when nothing is running and not approved. */
const PAGES_EDITABLE: readonly PoStatus[] = ["DRAFT", "FAILED", "NEEDS_REVIEW", "WAITING_QUOTA"];
/** Same threshold as the API's LOW_SHARPNESS warning. */
const LOW_SHARPNESS = 60;

export function PageViewer({ po }: { po: PurchaseOrder }) {
  const editable = PAGES_EDITABLE.includes(po.status);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(po.pages.length === 0);
  const reorder = useReorderPages(po.id);
  const remove = useDeletePage(po.id);
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);

  const selected = po.pages.find((p) => p.id === selectedId) ?? po.pages[0];

  function move(index: number, delta: -1 | 1) {
    const ids = po.pages.map((p) => p.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate(ids);
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Stack direction="row" sx={{ mb: 1, alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="h6">
          Pages ({po.pages.length})
        </Typography>
        {editable && (
          <Button size="small" startIcon={<AddPhotoAlternateIcon />} onClick={() => setAdding((v) => !v)}>
            {adding ? "Hide upload" : "Add pages"}
          </Button>
        )}
      </Stack>

      <Collapse in={editable && adding} unmountOnExit>
        <Box sx={{ mb: 2 }}>
          <PageUploader poId={po.id} pageCount={po.pages.length} />
        </Box>
      </Collapse>

      {(reorder.error ?? remove.error) && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {friendlyError(reorder.error ?? remove.error)}
        </Alert>
      )}

      {selected ? (
        <>
          <Box
            sx={{
              position: "relative",
              bgcolor: "grey.900",
              borderRadius: 1,
              height: { xs: 420, lg: "calc(100vh - 360px)" },
              minHeight: 420,
              overflow: "auto",
              display: "flex",
              justifyContent: "center",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- streamed from our API */}
            <img
              src={pageImageUrl(selected.id)}
              alt={`Page ${selected.pageIndex + 1}`}
              style={{ maxWidth: "100%", objectFit: "contain", alignSelf: "flex-start" }}
            />
            <Tooltip title="Open full-size original">
              <IconButton
                aria-label="Open full-size original"
                href={pageImageUrl(selected.id, "original")}
                target="_blank"
                rel="noopener"
                sx={{ position: "absolute", top: 8, right: 8, bgcolor: "background.paper", "&:hover": { bgcolor: "grey.200" } }}
              >
                <OpenInNewIcon />
              </IconButton>
            </Tooltip>
          </Box>
          {selected.sharpness < LOW_SHARPNESS && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              This photo looks blurry and may be misread. Retake it if the numbers are hard to read.
            </Alert>
          )}

          <Stack direction="row" spacing={1} sx={{ mt: 1.5, overflowX: "auto", pb: 1 }}>
            {po.pages.map((p, i) => (
              <Box key={p.id} sx={{ flexShrink: 0, textAlign: "center" }}>
                <Box
                  component="button"
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  aria-label={`Show page ${i + 1}`}
                  aria-pressed={p.id === selected.id}
                  sx={{
                    p: 0,
                    border: 2,
                    borderColor: p.id === selected.id ? "primary.main" : "transparent",
                    borderRadius: 1,
                    cursor: "pointer",
                    bgcolor: "transparent",
                    display: "block",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- streamed from our API */}
                  <img
                    src={pageImageUrl(p.id, "thumb")}
                    alt=""
                    width={72}
                    height={96}
                    loading="lazy"
                    style={{ objectFit: "cover", display: "block" }}
                  />
                </Box>
                <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center" }}>
                  {editable && (
                    <IconButton size="small" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)} aria-label={`Move page ${i + 1} left`}>
                      <ChevronLeftIcon fontSize="small" />
                    </IconButton>
                  )}
                  <Typography variant="caption">{i + 1}</Typography>
                  {editable && (
                    <IconButton
                      size="small"
                      disabled={i === po.pages.length - 1 || reorder.isPending}
                      onClick={() => move(i, 1)}
                      aria-label={`Move page ${i + 1} right`}
                    >
                      <ChevronRightIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
                {editable && (
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete page ${i + 1}`}
                    disabled={remove.isPending}
                    onClick={() => setDeleting({ id: p.id, label: `page ${i + 1}` })}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
            ))}
          </Stack>
        </>
      ) : (
        !editable && <Typography color="text.secondary">This purchase order has no photos.</Typography>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.label ?? "this page"}?`}
        message="The photo of this page is removed from the purchase order."
        confirmLabel="Delete page"
        danger
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : undefined)}
        onClose={() => setDeleting(null)}
      />
    </Paper>
  );
}
