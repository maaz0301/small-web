import type { ButtonHTMLAttributes } from 'react';

/** Toolbar button with an accessible name that is also its tooltip. */
export default function IconButton({ label, children, ...rest }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button aria-label={label} title={label} {...rest}>{children}</button>;
}
