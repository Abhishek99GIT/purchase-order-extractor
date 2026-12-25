"use client";

import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import ReplayIcon from "@mui/icons-material/Replay";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useRef, useState, type DragEvent } from "react";
import { useUploadPage } from "@/hooks/use-purchase-orders";
import { friendlyError } from "@/lib/api/errors";
import { localId } from "@/lib/local-id";

type Item = { key: string; file: File; state: "pending" | "uploading" | "done" | "warning" | "error"; message?: string };

/**
 * "image/*" (not a list of types): phones then show every photo in the gallery and allow the camera.
 * The API checks the real file content and rejects formats it can't read, with a message.
 */
const ACCEPT = "image/*";

/**
 * Page photo upload: "Take photo" (phone camera, one page per tap), "Choose photos" (gallery or files,
 * several at once) and drag and drop on a computer. Files upload one at a time, in the order chosen,
 * so page order is preserved; a failed file can be retried without touching the others.
 */
export function PageUploader({
  poId,
  pageCount = 0,
  disabled,
  onUploaded,
}: {
  poId: string;
  /** Pages the PO already has (for the "Take next photo" label). */
  pageCount?: number;
  disabled?: boolean;
  onUploaded?: () => void;
}) {
  const upload = useUploadPage(poId);
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  // Phones and tablets (touch screen): show the camera button. Computers: show the drop hint instead.
  const touch = useMediaQuery("(pointer: coarse)");
  // Every batch is appended to one promise chain, so uploads never overlap and keep their order.
  const chain = useRef<Promise<void>>(Promise.resolve());

  const set = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  function enqueue(queue: Item[]) {
    chain.current = chain.current.then(() => run(queue));
  }

  async function run(queue: Item[]) {
    for (const it of queue) {
      set(it.key, { state: "uploading", message: undefined });
      try {
        const r = await upload.mutateAsync(it.file);
        if (r.errors.length) set(it.key, { state: "error", message: r.errors.map((e) => e.message).join("; ") });
        else if (r.warnings.length) set(it.key, { state: "warning", message: r.warnings.map((w) => w.message).join("; ") });
        else {
          set(it.key, { state: "done" });
          // The photo now shows in the page strip; drop the finished line so the list stays current.
          setTimeout(() => setItems((prev) => prev.filter((x) => x.key !== it.key)), 4000);
        }
      } catch (err) {
        set(it.key, { state: "error", message: friendlyError(err) });
      }
    }
    onUploaded?.();
  }

  function addFiles(files: FileList | File[]) {
    const list = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|tiff?|hei[cf])$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!list.length) return;
    const queued: Item[] = list.map((file) => ({ key: localId(`${file.name}-${file.size}`), file, state: "pending" }));
    setItems((prev) => [...prev, ...queued]);
    enqueue(queued);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (!disabled) addFiles(e.dataTransfer.files);
  }

  const hasPages = pageCount > 0 || items.some((it) => it.state !== "error");

  return (
    <Box>
      <Box
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        sx={{
          border: "2px dashed",
          borderColor: dragOver ? "primary.main" : "divider",
          bgcolor: dragOver ? "action.hover" : "background.paper",
          borderRadius: 2,
          p: { xs: 2, sm: 3 },
          textAlign: "center",
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Typography sx={{ mb: 2 }}>
          {touch ? "Take a photo of each page of ONE purchase order." : "Add photos of every page of ONE purchase order."}
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "center" }}>
          {touch && (
            <Button
              variant="contained"
              size="large"
              startIcon={<PhotoCameraIcon />}
              disabled={disabled}
              onClick={() => camera.current?.click()}
            >
              {hasPages ? "Take next photo" : "Take photo"}
            </Button>
          )}
          <Button
            variant={touch ? "outlined" : "contained"}
            size="large"
            startIcon={<PhotoLibraryIcon />}
            disabled={disabled}
            onClick={() => gallery.current?.click()}
          >
            {touch ? "Choose from gallery" : "Choose photos"}
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          {touch ? "Pages can be in any order." : "Or drop photos here. Pages can be in any order."}
        </Typography>
        {/* Gallery / file chooser: several photos at once. */}
        <input
          ref={gallery}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {/* Camera: capture opens the back camera directly on phones; one photo per tap. */}
        <input
          ref={camera}
          type="file"
          accept={ACCEPT}
          capture="environment"
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </Box>
      {items.length > 0 && (
        <List dense>
          {items.map((it) => (
            <ListItem
              key={it.key}
              secondaryAction={
                it.state === "error" ? (
                  <IconButton edge="end" aria-label="retry" onClick={() => enqueue([it])}>
                    <ReplayIcon />
                  </IconButton>
                ) : null
              }
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                {it.state === "uploading" || it.state === "pending" ? (
                  <CircularProgress size={18} variant={it.state === "pending" ? "determinate" : "indeterminate"} value={0} />
                ) : it.state === "done" ? (
                  <CheckCircleIcon color="success" fontSize="small" />
                ) : it.state === "warning" ? (
                  <WarningAmberIcon color="warning" fontSize="small" />
                ) : (
                  <ErrorIcon color="error" fontSize="small" />
                )}
              </ListItemIcon>
              <ListItemText primary={it.file.name} secondary={it.message} />
            </ListItem>
          ))}
        </List>
      )}
    </Box>
  );
}
