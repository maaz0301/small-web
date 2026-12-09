'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** A button that opens a dropdown. Closes on outside click, Escape, or when `children` calls `close`. */
export default function Menu({ trigger, label, align = 'right', children }: {
  trigger: ReactNode; label: string; align?: 'left' | 'right'; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button className="icon-btn" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{trigger}</button>
      {open && <div className={`menu-list menu-${align}`} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function MenuItem({ icon, checked, onClick, children }: { icon?: ReactNode; checked?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button role="menuitem" className={`menu-item ${checked ? 'checked' : ''}`} onClick={onClick}>
      <span className="menu-ico">{icon}</span><span className="menu-text">{children}</span>
    </button>
  );
}
export const MenuDivider = () => <div className="menu-div" role="separator" />;
