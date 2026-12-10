'use client';
/**
 * LAYER 2 of 2 for untrusted HTML (layer 1 is apps/api/src/sanitize.ts).
 *
 * THREAT: a published page runs inside everyone's browser UI. This iframe is the wall.
 *   sandbox="allow-same-origin"  -> NO allow-scripts (nothing in the page can execute),
 *                                   NO allow-top-navigation (cannot redirect this app),
 *                                   NO allow-forms / allow-popups / allow-modals.
 *   allow-same-origin is only here so THIS file can read the frame's document to intercept
 *   link clicks and read scroll position; that is safe precisely because scripts are off.
 *   srcdoc carries a CSP (injected by the server) that also forbids network loads.
 *
 * WHAT AUTHORS CAN NO LONGER DO: run JavaScript, load fonts/stylesheets, show images other than an http(s) link, submit forms,
 * open windows, navigate the app, or restyle anything outside this rectangle.
 */
import { useEffect, useRef } from 'react';
import { parseAddress } from '@small-web/shared';
import { useScrollRegistration } from '@/hooks/useScrollRegistration';

interface Props {
  html: string;
  title: string;
  initialScroll?: number;
  /** undefined => links are inert (publish preview) */
  onLink?: (address: string) => void;
  onScroll?: (y: number) => void;
  registerScroll?: (get: (() => number) | null) => void;
  onBlockedLink?: (href: string) => void;
  /** page text size, 1 = 100% */
  zoom?: number;
}

const noop = () => {};

export default function SitePane({ html, title, initialScroll = 0, onLink, onScroll, registerScroll, onBlockedLink, zoom = 1 }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const cb = useRef({ onLink, onScroll, onBlockedLink });
  cb.current = { onLink, onScroll, onBlockedLink };

  useScrollRegistration(registerScroll ?? noop, () => ref.current?.contentDocument?.scrollingElement?.scrollTop ?? 0, [html]);

  useEffect(() => {
    const el = ref.current?.contentDocument?.documentElement;
    if (el) el.style.zoom = String(zoom);
  }, [zoom]);

  function attach() {
    const doc = ref.current?.contentDocument;
    const win = ref.current?.contentWindow;
    if (!doc || !win) return;
    doc.documentElement.style.zoom = String(zoom);
    doc.scrollingElement?.scrollTo(0, initialScroll);
    // One click listener for the whole page: every <a> goes through the same address system.
    doc.addEventListener('click', (e) => {
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a) return;
      e.preventDefault();
      const href = a.getAttribute('href') ?? '';
      const r = parseAddress(href);
      if (r.ok && cb.current.onLink) cb.current.onLink(r.address);
      else if (!r.ok) cb.current.onBlockedLink?.(href);
    });
    let t: ReturnType<typeof setTimeout>;
    win.addEventListener('scroll', () => {
      clearTimeout(t);
      t = setTimeout(() => cb.current.onScroll?.(doc.scrollingElement?.scrollTop ?? 0), 150);
    });
  }

  return (
    <iframe
      ref={ref}
      className="site-frame"
      title={title}
      sandbox="allow-same-origin"
      srcDoc={html}
      referrerPolicy="no-referrer"
      onLoad={attach}
    />
  );
}
