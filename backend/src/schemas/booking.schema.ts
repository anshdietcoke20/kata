import { z } from 'zod';

// Strict: no coercion, so "2", 2.5, 0 and -1 are all rejected
export const bookSchema = z.object({
  tickets: z.number({ error: 'tickets must be a number' }).int('tickets must be a whole number').min(1, 'Book at least 1 ticket'),
});

export const addSeatsSchema = z.object({
  seats: z.number({ error: 'seats must be a number' }).int('seats must be a whole number').min(1, 'Add at least 1 seat'),
});
