import { FAILURE_KINDS, PO_STATUSES } from "@po/shared";
import type { FailureKind, PoStatus } from "../../../generated/prisma/enums.js";

/** Request schemas live in @po/shared, so the web app sends exactly what the API accepts. */
export {
  CreatePoSchema,
  ListPosQuerySchema,
  UpdatePoSchema,
  type CreatePoDto,
  type ListPosQuery,
  type UpdatePoDto,
} from "@po/shared";

// Compile-time guard: the shared status lists must equal the Prisma enums, both ways.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const statusesMatch: Same<(typeof PO_STATUSES)[number], PoStatus> = true;
const failureKindsMatch: Same<(typeof FAILURE_KINDS)[number], FailureKind> = true;
void statusesMatch;
void failureKindsMatch;
