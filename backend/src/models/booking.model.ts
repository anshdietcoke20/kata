import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';
import { cleanJSON } from './toJSON.js';

export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;
export const CANCEL_REASONS = ['USER', 'EVENT_DELETED'] as const;

const bookingSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // copy of the event at booking time: the booking still shows if the event is edited or deleted
    eventSnapshot: {
      code: { type: String, required: true },
      name: { type: String, required: true },
      venue: { type: String, required: true },
      dateTime: { type: Date, required: true },
    },
    tickets: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true }, // price per ticket when booked
    totalPrice: { type: Number, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: 'confirmed' },
    bookedAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, enum: [...CANCEL_REASONS, null], default: null },
  },
  { toJSON: cleanJSON },
);

bookingSchema.index({ user: 1, bookedAt: -1 }); // "my bookings", newest first
bookingSchema.index({ event: 1, status: 1 }); // cascade cancel on event delete

export type BookingAttrs = InferSchemaType<typeof bookingSchema>;
export type BookingDocument = HydratedDocument<BookingAttrs>;
export const Booking = mongoose.model('Booking', bookingSchema);
