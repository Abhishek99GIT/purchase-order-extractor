import { BadRequestException, type PipeTransform } from "@nestjs/common";
import * as z from "zod";

/** Validates and converts a request body/query with a Zod schema: `@Body(new ZodValidationPipe(Schema))`. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        message: "Validation failed",
        issues: z.flattenError(parsed.error),
      });
    }
    return parsed.data;
  }
}
