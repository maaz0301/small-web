'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Visit } from '@small-web/shared';
import { api } from '@/lib/api';
import Message from './ui/Message';
import SiteIcon from './ui/SiteIcon';
import { useDebouncedCallback } from '@/hooks/useDebounced';
import { useScrollRegistration } from '@/hooks/useScrollRegistration';

interface Props {
  personId: string;
  personName: string;
  initialScroll: number;
  onOpen: (address: string) => void;
  onScroll: (y: number) => void;
  registerScroll: (get: (() => number) | null) => void;
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** The History tab: every visit for one person, newest first, grouped by day. Click a row to open it in this tab. */
export default function HistoryPage({ personId, personName, initialScroll, onOpen, onScroll, registerScroll }: Props) {
  const [items, setItems] = useState<Visit[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [icons, setIcons] = useState<Record<string, string | undefined>>({});
  const box = useRef<HTMLDivElement>(null);
  const reportScroll = useDebouncedCallback(onScroll, 150);
  useScrollRegistration(registerScroll, () => box.current?.scrollTop ?? 0);

  useEffect(() => { api.sites().then((l) => setIcons(Object.fromEntries(l.map((s) => [s.address, s.icon]))), () => {}); }, []);

  const load = useCallback(async (before?: string | null) => {
    setBusy(true);
    try {
      const p = await api.visits(personId, before);
      setItems((cur) => (before ? [...cur, ...p.items] : p.items));
      setNext(p.nextBefore); setError('');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); setLoaded(true); }
  }, [personId]);

  useEffect(() => { load(null); }, [load]);

  // Coming back to this tab (or going Back to it) restores the scroll position once the first page has loaded.
  useEffect(() => {
    if (loaded) requestAnimationFrame(() => { if (box.current) box.current.scrollTop = initialScroll; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const groups: { day: string; rows: Visit[] }[] = [];
  for (const v of items) {
    const day = dayOf(v.at);
    if (groups[groups.length - 1]?.day === day) groups[groups.length - 1].rows.push(v); else groups.push({ day, rows: [v] });
  }

  return (
    <div className="history-page" ref={box} onScroll={(e) => {
      const el = e.currentTarget;
      reportScroll(el.scrollTop);
      if (next && !busy && el.scrollHeight - el.scrollTop - el.clientHeight < 120) load(next);
    }}>
      <div className="history-inner">
        <h1>History</h1>
        <p className="muted">Everywhere {personName} has been, newest first. Click a page to open it here.</p>
        {error && <Message kind="err">{error}</Message>}
        {loaded && !error && items.length === 0 && <Message>No history yet.</Message>}
        {groups.map((g) => (
          <section key={g.day} className="h-group">
            <h2>{g.day}</h2>
            <div className="h-card">
              {g.rows.map((v, i) => (
                <button key={v.at + v.address + i} className={`h-row ${v.found ? '' : 'dead'}`} onClick={() => onOpen(v.address)}>
                  <span className="h-time">{new Date(v.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="h-addr"><SiteIcon icon={icons[v.address]} size={14} /> {v.address}{!v.found && ' (nowhere)'}</span>
                  <span className={`via via-${v.via}`}>{v.via}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {next && <button className="more" disabled={busy} onClick={() => load(next)}>{busy ? 'Loading…' : 'Load more'}</button>}
      </div>
    </div>
  );
}
