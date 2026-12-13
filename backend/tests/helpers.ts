import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { User, type UserDocument } from '../src/models/user.model.js';
import { Event, type EventDocument, CATEGORIES } from '../src/models/event.model.js';

let counter = 0;

export interface TestUser {
  user: UserDocument;
  token: string;
  auth: { Authorization: string };
}

// Creates a user directly in the DB (skips bcrypt, so tests stay fast) and returns it with a valid access token.
export async function createUser({ role = 'user', name = 'Test User' }: { role?: 'user' | 'admin'; name?: string } = {}): Promise<TestUser> {
  counter += 1;
  const user = await User.create({
    name,
    email: `user${counter}@example.com`,
    password: 'not-a-real-hash',
    role,
  });
  const token = jwt.sign({ sub: user._id.toString(), role }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
}

export const inDays = (days: number): Date => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

export interface EventInput {
  code: string;
  name: string;
  venue: string;
  category: (typeof CATEGORIES)[number] | string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

// Request body for creating an event; override any field (tests also send invalid values on purpose)
export const eventInput = (overrides: Partial<Record<keyof EventInput, unknown>> = {}): EventInput => ({
  code: `EVT-${++counter}`,
  name: 'Coldplay Live',
  venue: 'DY Patil Stadium, Mumbai',
  category: 'concert',
  dateTime: inDays(30).toISOString(),
  ticketPrice: 2500,
  seatsAvailable: 100,
  ...(overrides as Partial<EventInput>),
});

// Inserts an event directly (bypasses the "must be in the future" API rule, so past events can be made)
export async function createEvent(overrides: Partial<EventInput> = {}): Promise<EventDocument> {
  const input = eventInput(overrides);
  return Event.create({
    ...input,
    category: input.category as (typeof CATEGORIES)[number],
    dateTime: new Date(input.dateTime),
  });
}
