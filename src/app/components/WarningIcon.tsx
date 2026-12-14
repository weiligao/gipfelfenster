/** A yellow warning triangle, for the disclaimer and the last connection home. */
export function WarningIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 ${className}`}>
      <path
        d="M12 2.5 1.5 21h21L12 2.5Z"
        fill="var(--color-sun)"
        stroke="#8a5a00"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M12 9v5.5" stroke="#18211f" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="17.6" r="1.3" fill="#18211f" />
    </svg>
  );
}
