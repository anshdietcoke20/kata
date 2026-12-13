import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiError } from '../api/client';
import { bookTickets } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { formatDateTime, formatPrice } from '../lib/format';
import { Alert, Button, Field, Input, Modal } from './ui';

export function BookModal({ event, onClose, onBooked }: { event: EventItem; onClose: () => void; onBooked: (msg: string) => void }) {
  const [tickets, setTickets] = useState(1);
  const queryClient = useQueryClient();
  const max = event.seatsAvailable;
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= max;

  const mutation = useMutation({
    mutationFn: () => bookTickets(event.id, tickets),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      onBooked(`Booked ${tickets} ticket${tickets === 1 ? '' : 's'} for ${event.name}.`);
    },
    // seat counts may have changed under us (someone else booked): refresh the list
    onError: () => queryClient.invalidateQueries({ queryKey: ['events'] }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) mutation.mutate();
  };

  return (
    <Modal title={`Book: ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          <p>{event.venue}</p>
          <p>{formatDateTime(event.dateTime)}</p>
          <p className="mt-1">{formatPrice(event.ticketPrice)} per ticket · {max} left</p>
        </div>

        <Field label="Tickets" error={!valid ? `Choose between 1 and ${max}` : undefined}>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setTickets((t) => Math.max(1, t - 1))} aria-label="Fewer tickets">−</Button>
            <Input
              type="number"
              min={1}
              max={max}
              step={1}
              value={Number.isNaN(tickets) ? '' : tickets}
              onChange={(e) => setTickets(e.target.valueAsNumber)}
              invalid={!valid}
              className="w-24 text-center"
            />
            <Button type="button" variant="secondary" onClick={() => setTickets((t) => Math.min(max, (t || 0) + 1))} aria-label="More tickets">+</Button>
          </div>
        </Field>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="text-sm text-slate-600">Total</span>
          <span className="text-xl font-semibold">{valid ? formatPrice(Math.round(event.ticketPrice * tickets * 100) / 100) : '-'}</span>
        </div>

        {mutation.isError && <Alert>{apiError(mutation.error).message}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!valid} loading={mutation.isPending}>Confirm booking</Button>
        </div>
      </form>
    </Modal>
  );
}
