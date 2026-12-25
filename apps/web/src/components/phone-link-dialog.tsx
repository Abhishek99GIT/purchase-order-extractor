"use client";

import PhoneIphoneOutlined from "@mui/icons-material/PhoneIphoneOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { toString as qrSvg } from "qrcode";
import { useEffect, useState } from "react";
import { usePhoneLink } from "@/hooks/use-purchase-orders";
import { friendlyError } from "@/lib/api/errors";

/** Header button + dialog: which Wi-Fi to join on the phone, and the link (with a QR code to scan). */
export function PhoneLinkButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        color="inherit"
        startIcon={<PhoneIphoneOutlined />}
        onClick={() => setOpen(true)}
        // Needed on the laptop; on a narrow phone screen the header has no room for it.
        sx={{ display: { xs: "none", sm: "inline-flex" } }}
      >
        Open on phone
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Open the app on a phone</DialogTitle>
        <DialogContent>{open && <PhoneLinkBody />}</DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function PhoneLinkBody() {
  const link = usePhoneLink(true);
  // Already on a phone (or any other device): the address in use works, so show that one.
  // Only rendered after a click (never on the server), so reading window here is safe.
  const [here] = useState(() => {
    const h = window.location.hostname;
    return h !== "localhost" && h !== "127.0.0.1" ? window.location.origin : null;
  });

  if (link.isPending) {
    return (
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={24} />
        <Typography>Looking up the Wi-Fi details…</Typography>
      </Stack>
    );
  }
  if (link.isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => void link.refetch()}>
            Try again
          </Button>
        }
      >
        {friendlyError(link.error)}
      </Alert>
    );
  }

  const data = link.data;
  const notNoted = !data.available || !data.url;
  if (!data.available || !data.enabled || notNoted) {
    return (
      <Stack spacing={2}>
        {data.available && !data.enabled ? (
          <Alert severity="info">
            Phone access is turned off, so only this laptop can open the app. On the laptop, double-click{" "}
            <b>phone-link.bat</b> and answer <b>Y</b> to turn it on.
          </Alert>
        ) : (
          <Alert severity="warning">
            The laptop&apos;s Wi-Fi details are not known yet. On the laptop, double-click <b>phone-link.bat</b>, then
            open this window again.
          </Alert>
        )}
        {here && <LinkBlock url={here} wifiName={null} />}
      </Stack>
    );
  }

  const url = here ?? data.url!;
  return (
    <Stack spacing={2}>
      <LinkBlock url={url} wifiName={data.wifiName} />
      {data.networkCategory === "Public" && (
        <Alert severity="warning">
          Windows has this Wi-Fi set to <b>Public</b>, which can stop phones from connecting. On the laptop: Settings
          → Network &amp; internet → Wi-Fi → this network → Network profile type: <b>Private</b>.
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary">
        If the phone can&apos;t open it, the laptop may have moved to another Wi-Fi: double-click{" "}
        <b>phone-link.bat</b> on the laptop and open this window again. Noted {formatWhen(data.updatedAt)}.
      </Typography>
    </Stack>
  );
}

function LinkBlock({ url, wifiName }: { url: string; wifiName: string | null }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    qrSvg(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then(
      (s) => alive && setSvg(s),
      () => alive && setSvg(null),
    );
    return () => {
      alive = false;
    };
  }, [url]);

  return (
    <Stack spacing={1.5}>
      {wifiName && (
        <Typography>
          1. Connect the phone to the Wi-Fi: <b>{wifiName}</b>
        </Typography>
      )}
      <Typography>
        {wifiName ? "2. " : ""}Scan this code with the phone&apos;s camera, or type the link in its browser:
      </Typography>
      <Box sx={{ alignSelf: "center", width: 200, height: 200 }}>
        {svg ? (
          <Box
            component="img"
            alt={`QR code for ${url}`}
            src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
            sx={{ width: "100%", height: "100%" }}
          />
        ) : (
          <CircularProgress size={24} />
        )}
      </Box>
      <Typography variant="h6" component="p" sx={{ textAlign: "center", fontFamily: "monospace", wordBreak: "break-all" }}>
        {url}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        The phone may say the connection is &quot;not secure&quot;: that is expected at home or in the office. Tap
        Continue.
      </Typography>
    </Stack>
  );
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "earlier"
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
