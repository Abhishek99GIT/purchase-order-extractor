import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import * as z from "zod";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { PagesService, type IncomingFile } from "./pages.service.js";

const ReorderSchema = z.object({ pageIds: z.array(z.uuid()).min(1).max(100) });
const ImageQuerySchema = z.object({ variant: z.enum(["page", "original", "thumb"]).default("page") });

/** Upload limit per file. .env is loaded before any module (src/config/load-env.ts), so this is set. */
const MAX_FILE_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 20) * 1024 * 1024;

@Controller()
export class PagesController {
  constructor(private readonly pages: PagesService) {}

  @Post("pos/:poId/pages")
  @UseInterceptors(FilesInterceptor("files", 20, { limits: { fileSize: MAX_FILE_BYTES, files: 20 } }))
  upload(@Param("poId", ParseUUIDPipe) poId: string, @UploadedFiles() files: IncomingFile[] | undefined) {
    return this.pages.addPages(poId, files ?? []);
  }

  @Put("pos/:poId/pages/order")
  @HttpCode(204)
  reorder(
    @Param("poId", ParseUUIDPipe) poId: string,
    @Body(new ZodValidationPipe(ReorderSchema)) body: z.infer<typeof ReorderSchema>,
  ) {
    return this.pages.reorder(poId, body.pageIds);
  }

  @Delete("pages/:id")
  @HttpCode(204)
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.pages.remove(id);
  }

  @Get("pages/:id/image")
  async image(
    @Param("id", ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(ImageQuerySchema)) q: z.infer<typeof ImageQuerySchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const img = await this.pages.openImage(id, q.variant);
    // Each page's files never change (new uploads get new keys), so the browser may cache them.
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    return new StreamableFile(img.stream, { type: img.mime });
  }
}
