import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <p className="text-5xl font-bold text-brand-600">404</p>
        <p className="mt-2 text-slate-600">This page doesn't exist.</p>
        <Link to="/" className="mt-4 inline-block font-medium text-brand-600 hover:underline">Back to events</Link>
      </div>
    </div>
  );
}
