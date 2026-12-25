"use client"; // Error boundaries must be Client Components

import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useEffect } from "react";
import { logClientError } from "@/lib/api/client";

/**
 * Shown instead of a page when something on it crashes (the header stays). Plain words and two
 * ways out; the technical details go to the server log (logs.bat), not to the screen.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    logClientError("render", error);
  }, [error]);

  return (
    <Paper sx={{ p: 4, maxWidth: 560, mx: "auto", mt: 4 }}>
      <Stack spacing={2} sx={{ alignItems: "center", textAlign: "center" }}>
        <ErrorOutlineIcon color="error" sx={{ fontSize: 48 }} />
        <Typography variant="h6">Something went wrong on this page</Typography>
        <Typography color="text.secondary">
          Your saved purchase orders are safe. Try again, or go back to the list.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <Button variant="contained" onClick={() => retry()}>
            Try again
          </Button>
          {/* A full page load clears whatever state caused the problem. */}
          <Button variant="outlined" href="/">
            Go to purchase orders
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
