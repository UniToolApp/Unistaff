/** The logo reduced to what reads at 20 px: a staff card with its gold header, a person and two lines. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5V8.8H3V6.5A1.5 1.5 0 0 1 4.5 5Z" fill="var(--gold)" />
      <path d="M3 8.8h18v8.7a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z" fill="#fff" />
      {/* keeps the white card visible on a light navigation */}
      <rect x="3" y="5" width="18" height="14" rx="1.5" fill="none" stroke="#0f4a31" strokeOpacity=".28" strokeWidth=".8" />
      <circle cx="8.4" cy="12.3" r="1.7" fill="#0f4a31" />
      <path d="M5.3 17.2c.3-2 1.5-3.1 3.1-3.1s2.8 1.1 3.1 3.1z" fill="#0f4a31" />
      <rect x="13.3" y="11.6" width="5.4" height="1.5" rx=".75" fill="#0f4a31" />
      <rect x="13.3" y="14.7" width="4" height="1.3" rx=".65" fill="#9db8aa" />
    </svg>
  );
}
