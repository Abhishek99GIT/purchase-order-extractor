let counter = 0;

/**
 * Unique id for React keys / client-only rows. Not crypto.randomUUID(): browsers only expose
 * that on secure pages (https or localhost), and the app is also opened over http://<PC IP>:3000.
 */
export function localId(prefix = "id"): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
