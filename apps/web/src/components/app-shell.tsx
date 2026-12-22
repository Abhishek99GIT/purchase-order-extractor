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
import type { ReactNode } from "react";
import { GuardedLink, LeaveGuardProvider } from "@/components/leave-guard";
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

/** The only app-wide message: the background server is not running (start.bat not started). */
function ServerDownBanner() {
  const { isError } = useSystemStatus();
  if (!isError) return null;
  return (
    <Alert severity="error" square>
      The app is not running properly. Close this window and start it again with start.bat.
    </Alert>
  );
}
