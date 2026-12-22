import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import {
  CreatePoSchema,
  ListPosQuerySchema,
  UpdatePoSchema,
  type CreatePoDto,
  type ListPosQuery,
  type UpdatePoDto,
} from "./dto/purchase-order.dto.js";
import { PurchaseOrdersService } from "./purchase-orders.service.js";

@Controller("pos")
export class PurchaseOrdersController {
  constructor(private readonly pos: PurchaseOrdersService) {}

  @Post()
  create(@Body(new ZodValidationPipe(CreatePoSchema)) dto: CreatePoDto) {
    return this.pos.create(dto);
  }

  @Get()
  list(@Query(new ZodValidationPipe(ListPosQuerySchema)) query: ListPosQuery) {
    return this.pos.list(query);
  }

  @Get("years")
  years() {
    return this.pos.years();
  }

  @Get(":id")
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.pos.findOne(id);
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdatePoSchema)) dto: UpdatePoDto) {
    return this.pos.update(id, dto);
  }

  @Post(":id/extract")
  @HttpCode(202)
  extract(@Param("id", ParseUUIDPipe) id: string) {
    return this.pos.requestExtraction(id);
  }

  @Post(":id/approve")
  @HttpCode(200)
  approve(@Param("id", ParseUUIDPipe) id: string) {
    return this.pos.approve(id);
  }

  @Post(":id/unapprove")
  @HttpCode(200)
  unapprove(@Param("id", ParseUUIDPipe) id: string) {
    return this.pos.unapprove(id);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.pos.remove(id);
  }
}
