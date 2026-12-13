import { z } from 'zod';
import { CATEGORIES } from '../models/event.model.js';

// money: >= 0 with at most 2 decimals (checked in paise to avoid float surprises)
const price = z
  .number()
  .min(0, 'Price cannot be negative')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Price can have at most 2 decimals');

const futureDate = z.coerce
  .date({ error: 'Invalid date' })
  .refine((d) => d > new Date(), 'Date must be in the future');

const eventFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3-20 characters: letters, digits or "-"'),
  name: z.string().trim().min(1, 'Name is required').max(120),
  venue: z.string().trim().min(1, 'Venue is required').max(200),
  category: z.enum(CATEGORIES),
  dateTime: futureDate,
  ticketPrice: price,
  seatsAvailable: z.number().int('Seats must be a whole number').min(0, 'Seats cannot be negative'),
};

export const createEventSchema = z.object(eventFields);

// PUT: any subset of the fields, but at least one
export const updateEventSchema = z
  .object(eventFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one field to update');

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const listEventsSchema = z.object(pagination);
export type Pagination = z.output<typeof listEventsSchema>;

const optionalNumber = z.coerce.number().min(0).optional();

export const searchEventsSchema = z
  .object({
    ...pagination,
    name: z.string().trim().min(1).max(100).optional(),
    venue: z.string().trim().min(1).max(100).optional(),
    category: z.enum(CATEGORIES).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    minPrice: optionalNumber,
    maxPrice: optionalNumber,
  })
  .refine((q) => !(q.from && q.to) || q.from <= q.to, { message: '"from" must be before "to"', path: ['from'] })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'minPrice must be less than or equal to maxPrice',
    path: ['minPrice'],
  });
