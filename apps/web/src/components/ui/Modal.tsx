'use client';
import { useEffect, type ReactNode } from 'react';
import PanelHeader from './PanelHeader';

/** Centered dialog with a title bar. Escape closes it; a click on the backdrop closes it unless disabled. */
export default function Modal({ title, onClose, size = 'md', closeOnBackdrop = true, children }: {
  title: string; onClose: () => void; size?: 'sm' | 'md' | 'lg'; closeOnBackdrop?: boolean; children: ReactNode;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) onClose(); }}>
      <div className={`modal modal-${size}`}>
        <PanelHeader title={title} onClose={onClose} />
        {children}
      </div>
    </div>
  );
}
