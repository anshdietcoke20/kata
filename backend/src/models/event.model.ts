import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';
import { cleanJSON } from './toJSON.js';

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

const eventSchema = new mongoose.Schema(
  {
    // human-readable code the admin types, e.g. COLDPLAY-MUM-27; unique across all events
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    dateTime: { type: Date, required: true }, // stored in UTC
    ticketPrice: { type: Number, required: true, min: 0 },
    seatsAvailable: { type: Number, required: true, min: 0 }, // min 0: the DB itself refuses negative seats
  },
  { timestamps: true, toJSON: cleanJSON },
);

eventSchema.index({ dateTime: 1 }); // upcoming list + date-range search
eventSchema.index({ category: 1, dateTime: 1 });

export type EventAttrs = InferSchemaType<typeof eventSchema>;
export type EventDocument = HydratedDocument<EventAttrs>;
export const Event = mongoose.model('Event', eventSchema);
