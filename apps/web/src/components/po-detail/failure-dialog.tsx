"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useState } from "react";
import { friendlyError } from "@/lib/api/errors";
import type { FailureKind } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";

/** What went wrong, in words for someone who does not know how the app works. */
export function failureMessage(kind: FailureKind, retryAt: string | null): { title: string; text: string } {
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

/**
 * Reading failed: explain, then OK removes the PO so nothing unfinished stays behind.
 * No onClose: Escape and backdrop clicks do nothing, only OK closes it.
 */
export function FailureDialog({
  failure,
  retryAt,
  onOk,
}: {
  failure: FailureKind | null;
  retryAt: string | null;
  onOk: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = failure ? failureMessage(failure, retryAt) : null;

  async function ok() {
    setBusy(true);
    setError(null);
    try {
      await onOk();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={text !== null}>
      <DialogTitle>{text?.title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text?.text}</DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" loading={busy} onClick={() => void ok()}>
          {error ? "Try again" : "OK"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
