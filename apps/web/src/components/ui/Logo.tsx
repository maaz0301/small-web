/** The Small Web mark: three linked pages. Same drawing as app/icon.svg, but it follows the accent colour. */
export default function Logo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M16 9.5L9 22M16 9.5L23 22M9 22h14" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <g fill="#fff"><circle cx="16" cy="9.5" r="3.2" /><circle cx="9" cy="22" r="3.2" /><circle cx="23" cy="22" r="3.2" /></g>
    </svg>
  );
}
