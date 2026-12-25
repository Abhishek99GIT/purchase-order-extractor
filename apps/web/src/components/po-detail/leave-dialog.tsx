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

/**
 * Trying to leave while adding a PO ("Discard PO" deletes it), or with unsaved changes on an
 * approved one ("Discard changes"). A failed delete keeps the dialog open with the reason.
 */
export function LeaveDialog({
  open,
  adding,
  processing,
  onStay,
  onLeave,
}: {
  open: boolean;
  /** Not approved yet: leaving deletes the PO. */
  adding: boolean;
  /** Being read right now: it can't be deleted until that finishes. */
  processing: boolean;
  onStay: () => void;
  onLeave: () => void | Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stay = () => {
    if (busy) return;
    setError(null);
    onStay();
  };

  async function leave() {
    setBusy(true);
    setError(null);
    try {
      await onLeave();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={stay}>
      <DialogTitle>{adding ? "Discard this PO?" : "Discard your changes?"}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {adding
            ? processing
              ? "The photos are being read right now. Wait a few seconds, then you can discard it."
              : "This PO is not approved yet. If you leave now, its photos and data are deleted."
            : "Your changes are not saved. Click Save & approve to keep them."}
        </DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" disabled={busy} onClick={stay}>
          {adding ? "Continue with this PO" : "Keep editing"}
        </Button>
        <Button color="error" disabled={adding && processing} loading={busy} onClick={() => void leave()}>
          {error ? "Try again" : adding ? "Discard PO" : "Discard changes"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
