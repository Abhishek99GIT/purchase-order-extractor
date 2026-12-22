import { Controller, Get, Header, Query, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { ListPosQuerySchema, type ListPosQuery } from "../purchase-orders/dto/purchase-order.dto.js";
import { ExportService } from "./export.service.js";

const ExportQuerySchema = ListPosQuerySchema.omit({ page: true, pageSize: true });
type ExportQuery = Omit<ListPosQuery, "page" | "pageSize">;

const stamp = () => new Date().toISOString().slice(0, 10);

@Controller("export")
export class ExportController {
  constructor(private readonly exporter: ExportService) {}

  @Get("csv")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async csv(@Query(new ZodValidationPipe(ExportQuerySchema)) q: ExportQuery, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Content-Disposition", `attachment; filename="purchase-orders-${stamp()}.csv"`);
    return this.exporter.toCsv(await this.exporter.rows(q));
  }

  @Get("xlsx")
  async xlsx(@Query(new ZodValidationPipe(ExportQuerySchema)) q: ExportQuery, @Res({ passthrough: true }) res: Response) {
    const buf = await this.exporter.toXlsx(await this.exporter.rows(q));
    res.setHeader("Content-Disposition", `attachment; filename="purchase-orders-${stamp()}.xlsx"`);
    return new StreamableFile(buf, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
}
