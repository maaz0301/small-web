import type { ReactNode } from 'react';

/** One-line feedback text: errors are announced, muted is for hints and empty states. */
export default function Message({ kind = 'muted', className = '', children }: { kind?: 'err' | 'muted'; className?: string; children: ReactNode }) {
  return <p className={`${kind} ${className}`.trim()} role={kind === 'err' ? 'alert' : undefined}>{children}</p>;
}
