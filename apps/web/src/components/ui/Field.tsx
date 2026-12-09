import type { ReactNode } from 'react';

/** A label wrapping one form control. `grow` lets a textarea fill the remaining height. */
export default function Field({ label, grow, children }: { label: string; grow?: boolean; children: ReactNode }) {
  return <label className={grow ? 'grow' : undefined}>{label}{children}</label>;
}
