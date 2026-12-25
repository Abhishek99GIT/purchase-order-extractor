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
 * Yes/no question. If onConfirm returns a promise, the dialog stays open with a spinner until it
 * finishes, closes on success and shows the error (in plain words) on failure, so a failed delete
 * is never silent.
 */
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setError(null);
    props.onClose();
  };

  async function confirm() {
    const result = props.onConfirm();
    if (!(result instanceof Promise)) return close();
    setBusy(true);
    setError(null);
    try {
      await result;
      setBusy(false);
      props.onClose();
    } catch (err) {
      setBusy(false);
      setError(friendlyError(err));
    }
  }

  return (
    <Dialog open={props.open} onClose={close}>
      <DialogTitle>{props.title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{props.message}</DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          {props.cancelLabel ?? "Cancel"}
        </Button>
        <Button variant="contained" color={props.danger ? "error" : "primary"} loading={busy} onClick={() => void confirm()}>
          {error ? "Try again" : props.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
