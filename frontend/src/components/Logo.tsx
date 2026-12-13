export function Logo({ size = 'size-8' }: { size?: string }) {
  return (
    <span className={`grid ${size} place-items-center rounded-lg bg-brand-600 text-white`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z" />
        <path d="M13 6v2M13 11v2M13 16v2" />
      </svg>
    </span>
  );
}
