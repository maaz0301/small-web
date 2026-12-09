'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Visit } from '@small-web/shared';
import { api } from '@/lib/api';
import PanelHeader from './ui/PanelHeader';
import Message from './ui/Message';
import SiteIcon from './ui/SiteIcon';

interface Props { personId: string; tick: number; onOpen: (address: string) => void; onClose: () => void }

export default function HistoryPanel({ personId, tick, onOpen, onClose }: Props) {
  const [items, setItems] = useState<Visit[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [icons, setIcons] = useState<Record<string, string | undefined>>({});
  useEffect(() => { api.sites().then((l) => setIcons(Object.fromEntries(l.map((s) => [s.address, s.icon]))), () => {}); }, [tick]);

  const load = useCallback(async (before?: string | null, replace = false) => {
    setBusy(true);
    try {
      const p = await api.visits(personId, before);
      setItems((cur) => (replace ? p.items : [...cur, ...p.items]));
      setNext(p.nextBefore); setError('');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }, [personId]);

  useEffect(() => { load(null, true); }, [load, tick]);

  return (
    <aside className="history" aria-label="History">
      <PanelHeader title="History" onClose={onClose} closeLabel="Close history" />
      <div className="history-list" onScroll={(e) => {
        const el = e.currentTarget;
        if (next && !busy && el.scrollHeight - el.scrollTop - el.clientHeight < 80) load(next);
      }}>
        {error && <Message kind="err">{error}</Message>}
        {!error && items.length === 0 && !busy && <Message className="pad">No history yet.</Message>}
        {items.map((v, i) => (
          <button key={v.at + v.address + i} className={`h-row ${v.found ? '' : 'dead'}`} onClick={() => onOpen(v.address)}>
            <span className="h-addr"><SiteIcon icon={icons[v.address]} size={14} /> {v.address}{!v.found && ' (nowhere)'}</span>
            <span className="h-meta">
              <span className={`via via-${v.via}`}>{v.via}</span>
              {new Date(v.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </button>
        ))}
        {next && <button className="more" disabled={busy} onClick={() => load(next)}>{busy ? 'Loading…' : 'Load more'}</button>}
      </div>
    </aside>
  );
}
