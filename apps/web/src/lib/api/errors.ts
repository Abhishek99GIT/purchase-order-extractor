import { ApiError } from "./client";

/**
 * Every failure, in words for someone who does not know how the app works.
 * Server messages are only shown where the API writes them for users (upload checks, form validation).
 */
export function friendlyError(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Please try again.";
  switch (err.status) {
    case 0:
      return "Can't connect to the app. Check that the laptop is on and the app is running, and that this device is on the same Wi-Fi.";
    case 404:
      return "This purchase order no longer exists.";
    case 409:
      return "This purchase order changed or is being read right now. Wait a few seconds, reload the page and try again.";
    case 413:
      return "This photo is too large. Please use a smaller photo.";
    case 415:
      return err.message; // the API explains which formats work (e.g. HEIC)
    case 400:
    case 422:
      return `Some details are not valid: ${err.message}`;
    case 502:
    case 503:
    case 504:
      return "The app's server is not responding. Wait a moment and try again; if it keeps happening, restart the app (restart.bat).";
    default:
      return err.status >= 500 ? "Something went wrong on the server. Please try again." : err.message;
  }
}

/** Not found, or an address that can never be a PO (cut-off or mistyped link). */
export function isGone(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.status === 400);
}
