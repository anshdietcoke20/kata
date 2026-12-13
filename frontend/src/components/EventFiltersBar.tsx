import { useState, type FormEvent } from 'react';
import { CATEGORIES, type EventFilters } from '../api/types';
import { capitalize } from '../lib/format';
import { Button, Input, Select } from './ui';

export function EventFiltersBar({ onApply }: { onApply: (f: EventFilters) => void }) {
  const empty: EventFilters = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };
  const [f, setF] = useState<EventFilters>(empty);
  const set = (key: keyof EventFilters) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(f);
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-4">
      <Input placeholder="Search by name" value={f.name} onChange={set('name')} aria-label="Name" />
      <Input placeholder="Venue" value={f.venue} onChange={set('venue')} aria-label="Venue" />
      <Select value={f.category} onChange={set('category')} aria-label="Category">
        <option value="">All categories</option>
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>{capitalize(c)}</option>
        ))}
      </Select>
      <div className="flex gap-2">
        <Input type="number" min={0} placeholder="Min ₹" value={f.minPrice} onChange={set('minPrice')} aria-label="Minimum price" />
        <Input type="number" min={0} placeholder="Max ₹" value={f.maxPrice} onChange={set('maxPrice')} aria-label="Maximum price" />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Input type="date" value={f.from} onChange={set('from')} aria-label="From date" />
        <span className="text-sm text-slate-400">to</span>
        <Input type="date" value={f.to} onChange={set('to')} aria-label="To date" />
      </div>
      <div className="flex gap-2 sm:col-span-2 lg:justify-end">
        <Button type="submit" className="flex-1 lg:flex-none">Search</Button>
        <Button
          type="button"
          variant="secondary"
          className="flex-1 lg:flex-none"
          onClick={() => {
            setF(empty);
            onApply(empty);
          }}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}
