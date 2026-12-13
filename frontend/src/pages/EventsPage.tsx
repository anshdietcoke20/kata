import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { apiError } from '../api/client';
import { deleteEvent, fetchEvents } from '../api/endpoints';
import type { EventFilters, EventItem } from '../api/types';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { BookModal } from '../components/BookModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EventCard } from '../components/EventCard';
import { EventFiltersBar } from '../components/EventFiltersBar';
import { EventFormModal } from '../components/EventFormModal';
import { Pagination } from '../components/Pagination';
import { Alert, Button, EmptyState, Spinner } from '../components/ui';

type Dialog =
  | { kind: 'book'; event: EventItem }
  | { kind: 'create' }
  | { kind: 'edit'; event: EventItem }
  | { kind: 'addSeats'; event: EventItem }
  | { kind: 'delete'; event: EventItem }
  | null;

export function EventsPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<EventFilters>({});
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState('');

  const query = useQuery({
    queryKey: ['events', filters, page],
    queryFn: () => fetchEvents(filters, page),
    placeholderData: keepPreviousData, // keep the old page visible while the next one loads
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteEvent(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      done('Event deleted. Its bookings were cancelled.');
    },
  });

  const close = () => {
    setDialog(null);
    remove.reset();
  };
  const done = (msg: string) => {
    close();
    setNotice(msg);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Upcoming events</h1>
          <p className="text-sm text-slate-500">Find something to do and grab your tickets.</p>
        </div>
        {isAdmin && <Button onClick={() => setDialog({ kind: 'create' })}>+ New event</Button>}
      </div>

      <EventFiltersBar
        onApply={(f) => {
          setFilters(f);
          setPage(1);
        }}
      />

      {notice && (
        <div onClick={() => setNotice('')}>
          <Alert tone="success">{notice}</Alert>
        </div>
      )}

      {query.isPending ? (
        <div className="grid place-items-center py-20 text-brand-600"><Spinner className="size-8" /></div>
      ) : query.isError ? (
        <Alert>{apiError(query.error).message}</Alert>
      ) : query.data.items.length === 0 ? (
        <EmptyState title="No events found">Try clearing some filters.</EmptyState>
      ) : (
        <>
          <p className="text-sm text-slate-500">{query.data.total} event{query.data.total === 1 ? '' : 's'}</p>
          <div className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
            {query.data.items.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isAdmin={isAdmin}
                onBook={() => setDialog({ kind: 'book', event })}
                onEdit={() => setDialog({ kind: 'edit', event })}
                onAddSeats={() => setDialog({ kind: 'addSeats', event })}
                onDelete={() => setDialog({ kind: 'delete', event })}
              />
            ))}
          </div>
          <Pagination page={page} totalPages={query.data.totalPages} onChange={setPage} />
        </>
      )}

      {dialog?.kind === 'book' && <BookModal event={dialog.event} onClose={close} onBooked={done} />}
      {dialog?.kind === 'create' && <EventFormModal onClose={close} onSaved={done} />}
      {dialog?.kind === 'edit' && <EventFormModal event={dialog.event} onClose={close} onSaved={done} />}
      {dialog?.kind === 'addSeats' && <AddSeatsModal event={dialog.event} onClose={close} onSaved={done} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal
          title={`Delete ${dialog.event.name}?`}
          confirmLabel="Delete event"
          onConfirm={() => remove.mutate(dialog.event.id)}
          onClose={close}
          loading={remove.isPending}
          error={remove.isError ? apiError(remove.error).message : undefined}
        >
          This removes the event and <strong>cancels every booking</strong> for it. This can't be undone.
        </ConfirmModal>
      )}
    </div>
  );
}
