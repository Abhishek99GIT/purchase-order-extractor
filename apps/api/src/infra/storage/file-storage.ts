import type { Readable } from "node:stream";

export type StorageFolder = "pages" | "originals" | "thumbs";

/**
 * Where page images live. Keys are relative paths ("pages/ab/<uuid>.jpg") stored in the DB,
 * so the backing store (local disk now, S3 later) can change without a migration.
 * Abstract class (not interface) so it can be used as a Nest injection token.
 */
export abstract class FileStorage {
  /** Stores the bytes under a new random key in `folder` and returns the key. */
  abstract save(folder: StorageFolder, data: Buffer, ext: string): Promise<string>;
  abstract read(key: string): Promise<Buffer>;
  abstract stream(key: string): Promise<Readable>;
  /** Deleting a missing key is not an error. */
  abstract delete(key: string): Promise<void>;
}
