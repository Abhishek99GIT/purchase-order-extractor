"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreatePo } from "@/hooks/use-purchase-orders";
import { friendlyError } from "@/lib/api/errors";

/** Step 1: create the PO (optionally with a label), then continue on its page to add photos. */
export function NewPoView() {
  const router = useRouter();
  const create = useCreatePo();
  const [label, setLabel] = useState("");

  return (
    <Stack spacing={2} sx={{ maxWidth: 640, mx: "auto" }}>
      <Typography variant="h5">New purchase order</Typography>
      <Paper sx={{ p: 3 }}>
        <Stack
          spacing={2}
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(label.trim() || undefined, { onSuccess: (po) => router.push(`/pos/${po.id}`) });
          }}
        >
          <Typography color="text.secondary">
            One purchase order = all photos of its pages. Next you will add the photos, and the app reads the PO for you.
          </Typography>
          <TextField
            label="Label (optional)"
            helperText="Your own note to find it later, e.g. the file or folder name"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            autoComplete="off"
          />
          {create.isError && <Alert severity="error">{friendlyError(create.error)}</Alert>}
          <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
            <Button type="submit" variant="contained" loading={create.isPending}>
              Continue
            </Button>
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  );
}
