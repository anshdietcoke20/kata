import type { EventItem } from '../api/types';
import { capitalize, formatDateTime, formatPrice } from '../lib/format';
import { Badge, Button } from './ui';

const categoryTone = { concert: 'brand', conference: 'amber', sports: 'green', theatre: 'red' } as const;

interface Props {
  event: EventItem;
  isAdmin: boolean;
  onBook: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddSeats: () => void;
}

export function EventCard({ event, isAdmin, onBook, onEdit, onDelete, onAddSeats }: Props) {
  const soldOut = event.seatsAvailable === 0;
  const fewLeft = !soldOut && event.seatsAvailable <= 10;

  return (
    <article className="flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Badge tone={categoryTone[event.category]}>{capitalize(event.category)}</Badge>
        <span className="font-mono text-xs text-slate-400">{event.code}</span>
      </div>

      <h3 className="text-lg leading-snug font-semibold">{event.name}</h3>
      <p className="mt-1 text-sm text-slate-500">{event.venue}</p>
      <p className="mt-3 text-sm text-slate-700">{formatDateTime(event.dateTime)}</p>

      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-xl font-semibold">{formatPrice(event.ticketPrice)}</p>
          <p className={`text-xs ${soldOut ? 'text-red-600' : fewLeft ? 'text-amber-600' : 'text-slate-500'}`}>
            {soldOut ? 'Sold out' : `${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} left`}
          </p>
        </div>
        <Button onClick={onBook} disabled={soldOut}>
          {soldOut ? 'Sold out' : 'Book'}
        </Button>
      </div>

      {isAdmin && (
        <div className="mt-4 flex gap-1 border-t border-slate-100 pt-3">
          <Button variant="ghost" className="px-2 py-1" onClick={onEdit}>Edit</Button>
          <Button variant="ghost" className="px-2 py-1" onClick={onAddSeats}>Add seats</Button>
          <Button variant="dangerGhost" className="ml-auto px-2 py-1" onClick={onDelete}>
            Delete
          </Button>
        </div>
      )}
    </article>
  );
}
