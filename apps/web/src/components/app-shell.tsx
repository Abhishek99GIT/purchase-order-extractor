"use client";

import AddIcon from "@mui/icons-material/Add";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import Alert from "@mui/material/Alert";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef } from "react";
import { GuardedLink, LeaveGuardProvider } from "@/components/leave-guard";
import { PhoneLinkButton } from "@/components/phone-link-dialog";
import { ApiError } from "@/lib/api/client";
import { useSystemStatus } from "@/hooks/use-purchase-orders";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <LeaveGuardProvider>
      <Box sx={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
        <AppBar position="sticky" elevation={0}>
          <Toolbar sx={{ gap: 2 }}>
            <ReceiptLongIcon />
            <Typography
              variant="h6"
              component={GuardedLink}
              href="/"
              sx={{ color: "inherit", textDecoration: "none", flexGrow: 1 }}
            >
              Corporate Needs
            </Typography>
            <PhoneLinkButton />
            <Button component={GuardedLink} href="/pos/new" color="inherit" variant="outlined" startIcon={<AddIcon />}>
              New PO
            </Button>
          </Toolbar>
        </AppBar>
        <ServerDownBanner />
        <Container maxWidth={false} sx={{ py: 3, flexGrow: 1 }}>
          {children}
        </Container>
      </Box>
    </LeaveGuardProvider>
  );
}

/**
 * The only app-wide message: the app can't be reached (phone off the Wi-Fi, laptop asleep) or its
 * server is not running. Re-checks every 10 s while shown, so it disappears by itself once fixed,
 * and then reloads anything that failed meanwhile.
 */
function ServerDownBanner() {
  const { isError, error } = useSystemStatus(undefined, { retryWhileDown: true });
  const qc = useQueryClient();
  const wasDown = useRef(false);
  useEffect(() => {
    // Back online: reload whatever failed to load while the connection was down.
    if (wasDown.current && !isError) {
      void qc.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" });
    }
    wasDown.current = isError;
  }, [isError, qc]);
  if (!isError) return null;
  const unreachable = error instanceof ApiError && error.status === 0;
  return (
    <Alert severity="error" square>
      {unreachable
        ? "Can't connect to the app. On a phone: make sure it is on the same Wi-Fi as the laptop. On the laptop: make sure Docker Desktop is open and the app is started (start.bat)."
        : "The app is not running properly. On the laptop, double-click restart.bat and wait a minute."}{" "}
      This message goes away by itself when the connection is back.
    </Alert>
  );
}
