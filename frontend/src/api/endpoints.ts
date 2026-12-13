import { api } from './client';
import type { Booking, EventFilters, EventInput, EventItem, Paginated, User } from './types';

// ---- auth ----
export const registerUser = (body: { name: string; email: string; password: string; confirmPassword: string }) =>
  api.post<{ user: User }>('/auth/register', body).then((r) => r.data);

export const loginUser = (body: { email: string; password: string }) =>
  api.post<{ accessToken: string; user: User }>('/auth/login', body).then((r) => r.data);

export const logoutUser = () => api.post('/auth/logout');

// ---- events ----
const clean = (params: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));

export function fetchEvents(filters: EventFilters, page: number, limit = 9) {
  const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== '');
  const params = clean({
    ...filters,
    // the API expects full ISO timestamps; date inputs give "YYYY-MM-DD"
    from: filters.from ? new Date(`${filters.from}T00:00:00`).toISOString() : undefined,
    to: filters.to ? new Date(`${filters.to}T23:59:59`).toISOString() : undefined,
    page,
    limit,
  });
  return api
    .get<Paginated<EventItem>>(hasFilters ? '/events/search' : '/events', { params })
    .then((r) => r.data);
}

export const createEvent = (body: EventInput) => api.post<{ event: EventItem }>('/events', body).then((r) => r.data);

export const updateEvent = (id: string, body: Partial<EventInput>) =>
  api.put<{ event: EventItem }>(`/events/${id}`, body).then((r) => r.data);

export const deleteEvent = (id: string) => api.delete(`/events/${id}`);

export const addSeats = (id: string, seats: number) =>
  api.post<{ event: EventItem }>(`/events/${id}/add-seats`, { seats }).then((r) => r.data);

// ---- bookings ----
export const bookTickets = (eventId: string, tickets: number) =>
  api.post<{ booking: Booking }>(`/events/${eventId}/book`, { tickets }).then((r) => r.data);

export const fetchMyBookings = () => api.get<{ items: Booking[] }>('/bookings/me').then((r) => r.data.items);

export const cancelBooking = (id: string) =>
  api.post<{ booking: Booking }>(`/bookings/${id}/cancel`).then((r) => r.data);
