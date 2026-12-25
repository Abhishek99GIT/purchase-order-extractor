"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useGuardedNavigate, useLeaveGuard } from "@/components/leave-guard";
import { useDeletePo, useExtractPo, usePo, useSystemStatus } from "@/hooks/use-purchase-orders";
import { friendlyError, isGone } from "@/lib/api/errors";
import type { FailureKind, PurchaseOrder } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { PageViewer } from "./page-viewer";
import { PoEditor } from "./po-editor";

export function PoDetailView({ id }: { id: string }) {
  const router = useRouter();
  const po = usePo(id);
  // Deleted (discarded) PO, or a cut-off/mistyped link: nothing to show, go to the list.
  const gone = po.isError && isGone(po.error);
  useEffect(() => {
    if (gone) router.replace("/");
  }, [gone, router]);

  if (po.isPending || gone) {
    return (
      <Stack spacing={2} sx={{ alignItems: "center", py: 8 }}>
        <CircularProgress />
        <Typography color="text.secondary">Opening the purchase order…</Typography>
      </Stack>
    );
  }
  if (po.isError) {
    return (
      <Paper sx={{ p: 4, maxWidth: 560, mx: "auto", mt: 4 }}>
        <Stack spacing={2} sx={{ alignItems: "center", textAlign: "center" }}>
          <Typography variant="h6">Could not open this purchase order</Typography>
          <Typography color="text.secondary">{friendlyError(po.error)}</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <Button variant="contained" loading={po.isFetching} onClick={() => void po.refetch()}>
              Try again
            </Button>
            <Button variant="outlined" onClick={() => router.push("/")}>
              Go to purchase orders
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }
  return <PoDetail po={po.data} />;
}

/** What went wrong, in words for someone who does not know how the app works. */
function failureMessage(kind: FailureKind, retryAt: string | null): { title: string; text: string } {
  switch (kind) {
    case "QUOTA":
      return {
        title: "Daily limit reached",
        text: `The app has read as many POs as it is allowed to today. Please add this PO again${
          retryAt ? ` after ${formatDateTime(retryAt)}` : " tomorrow"
        }.`,
      };
    case "UNREADABLE":
      return {
        title: "Could not read this PO",
        text: "The photos could not be read. Please take clearer photos (good light, the whole page in the picture, not blurry) and add the PO again.",
      };
    case "SERVICE":
      return {
        title: "Something is wrong with the setup",
        text: "The reading service refused this request. Please tell the person who set up this app. Your photos are still on your phone; add the PO again once it is fixed.",
      };
    case "CONNECTION":
      return {
        title: "Could not connect",
        text: "The app could not reach the reading service. Check the internet connection and add the PO again.",
      };
  }
}

function PoDetail({ po }: { po: PurchaseOrder }) {
  const router = useRouter();
  const navigate = useGuardedNavigate();
  // While the PO is queued or being read, watch for a quota/rate pause; otherwise no polling.
  const system = useSystemStatus(po.status === "QUEUED" || po.status === "PROCESSING" ? 3000 : undefined);
  const extract = useExtractPo();
  const remove = useDeletePo();
  const [confirm, setConfirm] = useState<"reextract" | "delete" | null>(null);

  // Unsaved edits in the form, tied to the version they were made on: when fresh data arrives,
  // the form resets (it is keyed by updatedAt), and so does this flag.
  const [dirtyAt, setDirtyAt] = useState<string | null>(null);
  const unsaved = dirtyAt === po.updatedAt;
  // Stable for the editor's lifetime (the editor is remounted whenever updatedAt changes).
  const onDirtyChange = useCallback((d: boolean) => setDirtyAt(d ? po.updatedAt : null), [po.updatedAt]);

  // A PO is "being added" until it is approved; only approved POs appear in the list.
  const adding = po.status !== "APPROVED";
  const quotaBlocked =
    po.status === "WAITING_QUOTA" || (po.status === "QUEUED" && system.data?.worker.pauseKind === "quota");
  const failure: FailureKind | null =
    po.status === "FAILED" ? (po.failureKind ?? "CONNECTION") : quotaBlocked ? "QUOTA" : null;
  const reading = failure === null && (po.status === "QUEUED" || po.status === "PROCESSING");
  const slow = reading && (po.attempts > 1 || system.data?.worker.pauseKind === "rate");

  // Leaving: undefined = no dialog; null = browser Back; string = where the user wanted to go.
  const [leaveTo, setLeaveTo] = useState<string | null | undefined>(undefined);
  useLeaveGuard(adding ? failure === null : unsaved, setLeaveTo);

  const discardPo = (to: string | null | undefined) =>
    remove.mutate(po.id, { onSettled: () => router.replace(to ?? "/") });

  const failureText = failure ? failureMessage(failure, po.nextAttemptAt ?? system.data?.worker.pausedUntil ?? null) : null;

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/")}>
          All POs
        </Button>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>
          {po.poNumber ? `PO ${po.poNumber}` : "New purchase order"}
          {po.poNumber && po.label && (
            <Typography component="span" color="text.secondary" sx={{ ml: 1 }}>
              ({po.label})
            </Typography>
          )}
        </Typography>

        {po.status === "DRAFT" && (
          <Button
            variant="contained"
            startIcon={<AutoFixHighIcon />}
            disabled={po.pages.length === 0}
            loading={extract.isPending}
            onClick={() => extract.mutate(po.id)}
          >
            Read PO
          </Button>
        )}
        {po.status === "NEEDS_REVIEW" && (
          <Button startIcon={<AutoFixHighIcon />} onClick={() => setConfirm("reextract")}>
            Read again
          </Button>
        )}
        {adding ? (
          <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setLeaveTo("/")}>
            Discard
          </Button>
        ) : (
          <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirm("delete")}>
            Delete
          </Button>
        )}
      </Stack>

      {extract.error && <Alert severity="error">{friendlyError(extract.error)}</Alert>}

      {po.reviewReasons.length > 0 && (po.status === "NEEDS_REVIEW" || po.status === "APPROVED") && (
        <Alert severity="warning">
          <AlertTitle>Please check</AlertTitle>
          <Box component="ul" sx={{ m: 0, pl: 2 }}>
            {po.reviewReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </Box>
        </Alert>
      )}
      {po.status === "NEEDS_REVIEW" && po.reviewReasons.length === 0 && (
        <Alert severity="success">All checks passed.</Alert>
      )}
      {po.handwrittenNotes.length > 0 && (po.status === "NEEDS_REVIEW" || po.status === "APPROVED") && (
        <Alert severity="info" variant="outlined">
          <AlertTitle>Handwritten notes on the pages (not used as data)</AlertTitle>
          {po.handwrittenNotes.join(" • ")}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <PageViewer po={po} />
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          {po.status === "NEEDS_REVIEW" || po.status === "APPROVED" ? (
            // Keyed by updatedAt: a server change (re-reading, save) resets the form to fresh data.
            <PoEditor
              key={`${po.id}-${po.updatedAt}`}
              po={po}
              onDirtyChange={onDirtyChange}
              // Done with this PO: back to the list (replace, so Back does not return to it).
              onApproved={() => router.replace("/")}
            />
          ) : reading ? (
            <Paper sx={{ p: 4 }}>
              <Stack spacing={2} sx={{ alignItems: "center", textAlign: "center" }}>
                <CircularProgress />
                <Typography variant="h6">Reading the PO…</Typography>
                <Typography color="text.secondary">
                  {slow
                    ? "This is taking longer than usual. Still trying, please wait."
                    : "This usually takes 10 to 30 seconds."}
                </Typography>
              </Stack>
            </Paper>
          ) : (
            po.status === "DRAFT" && (
              <Alert severity="info" variant="outlined">
                {po.pages.length === 0
                  ? "Add the photos of every page of this purchase order, then click Read PO."
                  : "Photos added. Add any missing pages (any order is fine), then click Read PO."}
              </Alert>
            )
          )}
        </Grid>
      </Grid>

      {/* Reading failed: explain, then remove the PO so nothing unfinished stays behind. */}
      {/* No onClose: Escape and backdrop clicks do nothing, only OK closes it. */}
      <Dialog open={failureText !== null}>
        <DialogTitle>{failureText?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{failureText?.text}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" loading={remove.isPending} onClick={() => discardPo("/")}>
            OK
          </Button>
        </DialogActions>
      </Dialog>

      {/* Trying to leave while adding a PO, or with unsaved changes on an approved one. */}
      <Dialog open={leaveTo !== undefined} onClose={() => setLeaveTo(undefined)}>
        <DialogTitle>{adding ? "Discard this PO?" : "Discard your changes?"}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {adding
              ? po.status === "PROCESSING"
                ? "The photos are being read right now. Wait a few seconds, then you can discard it."
                : "This PO is not approved yet. If you leave now, its photos and data are deleted."
              : "Your changes are not saved. Click Save & approve to keep them."}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={() => setLeaveTo(undefined)}>
            {adding ? "Continue with this PO" : "Keep editing"}
          </Button>
          <Button
            color="error"
            disabled={adding && po.status === "PROCESSING"}
            loading={remove.isPending}
            onClick={() => {
              const to = leaveTo;
              setLeaveTo(undefined);
              if (adding) discardPo(to);
              else {
                setDirtyAt(null);
                router.push(to ?? "/");
              }
            }}
          >
            {adding ? "Discard PO" : "Discard changes"}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm === "reextract"}
        title="Read the PO again?"
        message="The details will be read again from the photos. Any corrections you made will be replaced."
        confirmLabel="Read again"
        onConfirm={() => extract.mutate(po.id)}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title="Delete this purchase order?"
        message="The PO, its details and its photos will be deleted permanently."
        confirmLabel="Delete"
        danger
        onConfirm={() => remove.mutateAsync(po.id).then(() => router.replace("/"))}
        onClose={() => setConfirm(null)}
      />
    </Stack>
  );
}
