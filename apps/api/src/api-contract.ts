/**
 * Compile-time contract: the JSON the API really sends (Prisma results after JSON.stringify:
 * Dates and Decimals become strings) must fit the response types in @po/shared, which the web
 * app uses. If a field is renamed or removed here, `npm run typecheck` fails until both agree.
 * Types only: nothing here runs.
 */
import type { Paged, PhoneLink, PurchaseOrder, PurchaseOrderListItem, SystemStatus, UploadResult } from "@po/shared";
import type { Prisma } from "./generated/prisma/client.js";
import type { PagesService } from "./modules/pages/pages.service.js";
import type { PoDetail, PurchaseOrdersService } from "./modules/purchase-orders/purchase-orders.service.js";
import type { SystemController } from "./modules/system/system.controller.js";
import type { SystemService } from "./modules/system/system.service.js";

/** What JSON.stringify makes of a value. */
type Json<T> = T extends Date | Prisma.Decimal
  ? string
  : T extends readonly (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;
type Result<F extends (...args: never[]) => unknown> = Json<Awaited<ReturnType<F>>>;
type Fits<Actual, Promised> = [Actual] extends [Promised] ? true : false;
type Assert<T extends true> = T;

export type ContractChecks = [
  Assert<Fits<Json<PoDetail>, PurchaseOrder>>,
  Assert<Fits<Result<PurchaseOrdersService["list"]>, Paged<PurchaseOrderListItem>>>,
  Assert<Fits<Result<SystemController["status"]>, SystemStatus>>,
  Assert<Fits<Result<PagesService["addPages"]>, UploadResult>>,
  Assert<Fits<Result<SystemService["phoneLink"]>, PhoneLink>>,
];
