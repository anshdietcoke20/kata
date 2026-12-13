import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiError } from '../api/client';
import { createEvent, updateEvent } from '../api/endpoints';
import { CATEGORIES, type Category, type EventInput, type EventItem } from '../api/types';
import { capitalize, toLocalInput } from '../lib/format';
import { Alert, Button, Field, Input, Modal, Select } from './ui';

interface FormState {
  code: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: string; // datetime-local value
  ticketPrice: string;
  seatsAvailable: string;
}

const fromEvent = (e?: EventItem): FormState => ({
  code: e?.code ?? '',
  name: e?.name ?? '',
  venue: e?.venue ?? '',
  category: e?.category ?? 'concert',
  dateTime: e ? toLocalInput(e.dateTime) : '',
  ticketPrice: e ? String(e.ticketPrice) : '',
  seatsAvailable: e ? String(e.seatsAvailable) : '',
});

// Create (no event) or edit (event given)
export function EventFormModal({ event, onClose, onSaved }: { event?: EventItem; onClose: () => void; onSaved: (msg: string) => void }) {
  const editing = Boolean(event);
  const [form, setForm] = useState<FormState>(fromEvent(event));
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => {
      const body: EventInput = {
        code: form.code,
        name: form.name,
        venue: form.venue,
        category: form.category,
        dateTime: form.dateTime ? new Date(form.dateTime).toISOString() : '',
        // empty -> undefined (omitted from JSON), so the API reports it as missing instead of saving 0
        ticketPrice: form.ticketPrice === '' ? (undefined as unknown as number) : Number(form.ticketPrice),
        seatsAvailable: form.seatsAvailable === '' ? (undefined as unknown as number) : Number(form.seatsAvailable),
      };
      if (!event) return createEvent(body);
      // only send what changed
      const original = fromEvent(event);
      const changed = Object.fromEntries(
        (Object.keys(form) as (keyof FormState)[])
          .filter((k) => form[k] !== original[k])
          .map((k) => [k, body[k]]),
      );
      return updateEvent(event.id, changed);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      onSaved(editing ? 'Event updated.' : 'Event created.');
    },
  });

  // editing a field clears the old server errors, so stale messages never sit under fixed fields
  const set = (key: keyof FormState) => (e: { target: { value: string } }) => {
    setForm({ ...form, [key]: e.target.value });
    if (mutation.isError) mutation.reset();
  };

  const err = mutation.isError ? apiError(mutation.error) : null;
  const fieldError = (k: keyof FormState) => err?.errors?.[k]?.[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <Modal title={editing ? `Edit ${event?.code}` : 'New event'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" error={fieldError('code')}>
            <Input value={form.code} onChange={set('code')} placeholder="COLDPLAY-MUM-27" invalid={!!fieldError('code')} required />
          </Field>
          <Field label="Category" error={fieldError('category')}>
            <Select value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{capitalize(c)}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Name" error={fieldError('name')}>
          <Input value={form.name} onChange={set('name')} invalid={!!fieldError('name')} required />
        </Field>
        <Field label="Venue" error={fieldError('venue')}>
          <Input value={form.venue} onChange={set('venue')} invalid={!!fieldError('venue')} required />
        </Field>
        <Field label="Date & time" error={fieldError('dateTime')}>
          <Input type="datetime-local" value={form.dateTime} onChange={set('dateTime')} invalid={!!fieldError('dateTime')} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ticket price (₹)" error={fieldError('ticketPrice')}>
            <Input type="number" min={0} step="0.01" value={form.ticketPrice} onChange={set('ticketPrice')} invalid={!!fieldError('ticketPrice')} required />
          </Field>
          <Field label="Seats available" error={fieldError('seatsAvailable')}>
            <Input type="number" min={0} step={1} value={form.seatsAvailable} onChange={set('seatsAvailable')} invalid={!!fieldError('seatsAvailable')} required />
          </Field>
        </div>

        {err && !err.errors && <Alert>{err.message}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={mutation.isPending}>{editing ? 'Save changes' : 'Create event'}</Button>
        </div>
      </form>
    </Modal>
  );
}
