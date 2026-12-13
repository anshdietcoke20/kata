import { z } from 'zod';
import { HttpError } from './HttpError.js';

// Parse with a Zod schema or throw a 400 with the field errors.
export function validate<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data ?? {}); // req.body is undefined if no JSON was sent
  if (!result.success) {
    throw new HttpError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      errors: z.flattenError(result.error).fieldErrors as Record<string, string[]>,
    });
  }
  return result.data;
}
