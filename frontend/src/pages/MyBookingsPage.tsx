import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiError } from '../api/client';
import { cancelBooking, fetchMyBookings } from '../api/endpoints';
import type { Booking } from '../api/types';
import { ConfirmModal } from '../components/ConfirmModal';
import { Alert, Badge, Button, EmptyState, Spinner } from '../components/ui';
import { formatDateTime, formatPrice, isPast } from '../lib/format';

function StatusBadge({ booking }: { booking: Booking }) {
  if (booking.status === 'confirmed') {
    return isPast(booking.eventSnapshot.dateTime) ? <Badge>Attended</Badge> : <Badge tone="green">Confirmed</Badge>;
  }
  return <Badge tone="red">{booking.cancelReason === 'EVENT_DELETED' ? 'Event cancelled' : 'Cancelled'}</Badge>;
}

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [notice, setNotice] = useState('');
  const query = useQuery({ queryKey: ['bookings'], queryFn: fetchMyBookings });

  const cancel = useMutation({
    mutationFn: (id: string) => cancelBooking(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['events'] }); // seats came back
      setNotice(`Booking for ${toCancel?.eventSnapshot.name} cancelled. Your seats were released.`);
      setToCancel(null);
    },
  });

  const close = () => {
    setToCancel(null);
    cancel.reset();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">My bookings</h1>
        <p className="text-sm text-slate-500">Your tickets, newest first.</p>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}

      {query.isPending ? (
        <div className="grid place-items-center py-20 text-brand-600"><Spinner className="size-8" /></div>
      ) : query.isError ? (
        <Alert>{apiError(query.error).message}</Alert>
      ) : query.data.length === 0 ? (
        <EmptyState title="No bookings yet">
          <Link to="/" className="font-medium text-brand-600 hover:underline">Browse events</Link> to book your first tickets.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {query.data.map((b) => {
            const canCancel = b.status === 'confirmed' && !isPast(b.eventSnapshot.dateTime);
            return (
              <li key={b.id} className={`flex flex-wrap items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${b.status === 'cancelled' ? 'opacity-70' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{b.eventSnapshot.name}</h3>
                    <StatusBadge booking={b} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{b.eventSnapshot.venue} · {formatDateTime(b.eventSnapshot.dateTime)}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {b.eventSnapshot.code} · booked {formatDateTime(b.bookedAt)}
                    {b.cancelledAt && ` · cancelled ${formatDateTime(b.cancelledAt)}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatPrice(b.totalPrice)}</p>
                  <p className="text-xs text-slate-500">{b.tickets} × {formatPrice(b.unitPrice)}</p>
                </div>
                {canCancel && <Button variant="secondary" onClick={() => setToCancel(b)}>Cancel</Button>}
              </li>
            );
          })}
        </ul>
      )}

      {toCancel && (
        <ConfirmModal
          title="Cancel this booking?"
          confirmLabel="Cancel booking"
          onConfirm={() => cancel.mutate(toCancel.id)}
          onClose={close}
          loading={cancel.isPending}
          error={cancel.isError ? apiError(cancel.error).message : undefined}
        >
          {toCancel.tickets} ticket{toCancel.tickets === 1 ? '' : 's'} for <strong>{toCancel.eventSnapshot.name}</strong> will be released.
        </ConfirmModal>
      )}
    </div>
  );
}
