"use client";

import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import ErrorIcon from "@mui/icons-material/Error";
import ReplayIcon from "@mui/icons-material/Replay";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import { useRef, useState, type DragEvent } from "react";
import { useUploadPage } from "@/hooks/use-purchase-orders";
import { localId } from "@/lib/local-id";

type Item = { key: string; file: File; state: "pending" | "uploading" | "done" | "warning" | "error"; message?: string };

const ACCEPT = "image/jpeg,image/png,image/webp,image/tiff";

/**
 * Drop zone + per-file upload list. Files upload one at a time, in the order chosen,
 * so page order is preserved; a failed file can be retried without touching the others.
 */
export function PageUploader({ poId, disabled, onUploaded }: { poId: string; disabled?: boolean; onUploaded?: () => void }) {
  const upload = useUploadPage(poId);
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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
        else set(it.key, { state: "done" });
      } catch (err) {
        set(it.key, { state: "error", message: (err as Error).message });
      }
    }
    onUploaded?.();
  }

  function addFiles(files: FileList | File[]) {
    const list = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|tiff?)$/i.test(f.name))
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

  return (
    <Box>
      <Box
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => !disabled && input.current?.click()}
        sx={{
          border: "2px dashed",
          borderColor: dragOver ? "primary.main" : "divider",
          bgcolor: dragOver ? "action.hover" : "background.paper",
          borderRadius: 2,
          p: 3,
          textAlign: "center",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <CloudUploadIcon color="primary" sx={{ fontSize: 40 }} />
        <Typography>Drop page photos here, or click to choose</Typography>
        <Typography variant="body2" color="text.secondary">
          JPEG, PNG or WebP. All pages of ONE purchase order, in any order.
        </Typography>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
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
