import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiError } from '../api/client';
import { addSeats } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { Alert, Button, Field, Input, Modal } from './ui';

export function AddSeatsModal({ event, onClose, onSaved }: { event: EventItem; onClose: () => void; onSaved: (msg: string) => void }) {
  const [seats, setSeats] = useState(10);
  const queryClient = useQueryClient();
  const valid = Number.isInteger(seats) && seats >= 1;

  const mutation = useMutation({
    mutationFn: () => addSeats(event.id, seats),
    onSuccess: ({ event: updated }) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      onSaved(`Added ${seats} seats to ${event.name}. Now ${updated.seatsAvailable} available.`);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) mutation.mutate();
  };

  return (
    <Modal title={`Add seats: ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Currently <strong>{event.seatsAvailable}</strong> seats available. New seats are added to this number.
        </p>
        <Field label="Seats to add" error={!valid ? 'Enter a whole number of at least 1' : undefined}>
          <Input type="number" min={1} step={1} value={Number.isNaN(seats) ? '' : seats} onChange={(e) => setSeats(e.target.valueAsNumber)} invalid={!valid} />
        </Field>
        {valid && <p className="text-sm text-slate-500">After: {event.seatsAvailable + seats} seats</p>}
        {mutation.isError && <Alert>{apiError(mutation.error).message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!valid} loading={mutation.isPending}>Add seats</Button>
        </div>
      </form>
    </Modal>
  );
}
