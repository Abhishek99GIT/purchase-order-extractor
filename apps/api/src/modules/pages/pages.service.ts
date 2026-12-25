import { createHash } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import type { Readable } from "node:stream";
import sharp from "sharp";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { FileStorage } from "../../infra/storage/file-storage.js";
import { processPageImage } from "../images/image-processing.js";
import { PAGE_EDITABLE } from "../purchase-orders/po-status.js";

export interface IncomingFile {
  buffer: Buffer;
  originalname: string;
}

/** Below this sharpness score a page is flagged as possibly unreadable. Rough; tune on real photos. */
export const LOW_SHARPNESS = 60;

/** Thumbnail width: sharp on phone screens at the sizes the lists use (36-72 CSS px wide). */
const THUMB_WIDTH = 240;

const HEIC_MESSAGE =
  "This photo is in HEIC format, which the app can't read. In the phone's camera settings turn off " +
  '"High efficiency pictures" (so photos are saved as JPEG) and take it again.';

const FORMATS: Record<string, { ext: string; mime: string }> = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
  heif: { ext: "heic", mime: "image/heic" },
  tiff: { ext: "tif", mime: "image/tiff" },
};

export interface UploadWarning {
  file: string;
  message: string;
}

@Injectable()
export class PagesService {
  private readonly logger = new Logger(PagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
  ) {}

  /**
   * Adds pages in the given order. Each file: verify it is a real image (by content, not by
   * name or header), process it, write files, then insert the row. If the row fails, the files
   * are removed again. One bad file does not stop the others.
   */
  async addPages(poId: string, files: IncomingFile[]) {
    if (files.length === 0) throw new BadRequestException("No files uploaded");
    await this.assertPagesEditable(poId);

    const added: string[] = [];
    const errors: UploadWarning[] = [];
    const warnings: UploadWarning[] = [];

    for (const file of files) {
      const name = file.originalname || "page";
      try {
        const format = await detectFormat(file.buffer);
        const sha256 = createHash("sha256").update(file.buffer).digest("hex");
        const duplicate = await this.prisma.page.findFirst({
          where: { sha256 },
          select: { po: { select: { id: true, label: true, poNumber: true } } },
        });
        if (duplicate) {
          const where =
            duplicate.po.id === poId ? "this purchase order" : (duplicate.po.poNumber ?? duplicate.po.label ?? "another PO");
          warnings.push({ file: name, message: `Same image already uploaded in ${where}` });
        }

        const processed = await processPageImage(file.buffer).catch((err: unknown) => {
          // sharp's prebuilt libvips reads the HEIF container but has no HEVC decoder, so phone HEIC photos fail here.
          if (format.ext === "heic") throw new UnsupportedMediaTypeException(HEIC_MESSAGE);
          throw err;
        });
        if (processed.sharpness < LOW_SHARPNESS) {
          warnings.push({ file: name, message: "Photo looks blurry; it may not be readable. Consider retaking it." });
        }

        const originalKey = await this.storage.save("originals", file.buffer, format.ext);
        const fileKey = await this.storage.save("pages", processed.data, "jpg");
        try {
          const page = await this.prisma.$transaction(async (tx) => {
            const last = await tx.page.aggregate({ where: { poId }, _max: { pageIndex: true } });
            return tx.page.create({
              data: {
                poId,
                pageIndex: (last._max.pageIndex ?? -1) + 1,
                fileKey,
                originalKey,
                originalName: name.slice(0, 255),
                sha256,
                mime: format.mime,
                width: processed.width,
                height: processed.height,
                sizeBytes: file.buffer.length,
                sharpness: processed.sharpness,
              },
            });
          });
          added.push(page.id);
        } catch (err) {
          await Promise.all([this.storage.delete(fileKey), this.storage.delete(originalKey)]);
          throw err;
        }
      } catch (err) {
        if (!(err instanceof UnsupportedMediaTypeException)) this.logger.error(`Upload of ${name} failed`, err as Error);
        errors.push({ file: name, message: err instanceof UnsupportedMediaTypeException ? err.message : "Could not save this file" });
      }
    }
    return { added, warnings, errors };
  }

  async reorder(poId: string, pageIds: string[]) {
    await this.assertPagesEditable(poId);
    const pages = await this.prisma.page.findMany({ where: { poId }, select: { id: true } });
    const current = new Set(pages.map((p) => p.id));
    if (pageIds.length !== current.size || new Set(pageIds).size !== pageIds.length || !pageIds.every((id) => current.has(id))) {
      throw new BadRequestException("pageIds must list every page of this purchase order exactly once");
    }
    // Two passes so the (poId, pageIndex) unique constraint never sees a clash mid-update.
    await this.prisma.$transaction([
      ...pageIds.map((id, i) => this.prisma.page.update({ where: { id }, data: { pageIndex: -(i + 1) } })),
      ...pageIds.map((id, i) => this.prisma.page.update({ where: { id }, data: { pageIndex: i } })),
    ]);
  }

  async remove(pageId: string) {
    const page = await this.prisma.page.findUnique({ where: { id: pageId } });
    if (!page) throw new NotFoundException(`Page ${pageId} not found`);
    await this.assertPagesEditable(page.poId);
    const rest = await this.prisma.page.findMany({
      where: { poId: page.poId, id: { not: pageId } },
      orderBy: { pageIndex: "asc" },
      select: { id: true },
    });
    await this.prisma.$transaction([
      this.prisma.page.delete({ where: { id: pageId } }),
      ...rest.map((p, i) => this.prisma.page.update({ where: { id: p.id }, data: { pageIndex: -(i + 1) } })),
      ...rest.map((p, i) => this.prisma.page.update({ where: { id: p.id }, data: { pageIndex: i } })),
    ]);
    await Promise.all([this.storage.delete(page.fileKey), this.storage.delete(page.originalKey)]);
  }

  /**
   * "thumb" is a small JPEG made on the fly from the processed page (lists and page strips show
   * dozens of these; the full page is ~2000 px). Browsers cache every variant forever (immutable),
   * since a page's image never changes, so each thumbnail is resized once per device.
   */
  async openImage(
    pageId: string,
    variant: "page" | "original" | "thumb",
  ): Promise<{ stream: Readable; mime: string; name: string }> {
    const page = await this.prisma.page.findUnique({ where: { id: pageId } });
    if (!page) throw new NotFoundException(`Page ${pageId} not found`);
    const key = variant === "original" ? page.originalKey : page.fileKey;
    try {
      const file = await this.storage.stream(key);
      return {
        stream: variant === "thumb" ? file.pipe(sharp().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).jpeg({ quality: 72 })) : file,
        mime: variant === "original" ? page.mime : "image/jpeg",
        name: page.originalName,
      };
    } catch {
      throw new NotFoundException("Image file is missing from storage");
    }
  }

  private async assertPagesEditable(poId: string) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id: poId }, select: { status: true } });
    if (!po) throw new NotFoundException(`Purchase order ${poId} not found`);
    if (!PAGE_EDITABLE.includes(po.status)) {
      throw new ConflictException(`Pages cannot be changed while the purchase order is ${po.status}`);
    }
  }
}

async function detectFormat(buf: Buffer) {
  let format: string | undefined;
  try {
    format = (await sharp(buf).metadata()).format;
  } catch {
    format = undefined;
  }
  const known = format ? FORMATS[format] : undefined;
  if (!known) throw new UnsupportedMediaTypeException("Not a supported image (use JPEG, PNG or WebP)");
  return known;
}
