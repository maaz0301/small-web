'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import SiteIcon from './ui/SiteIcon';

/** Shown when nothing is open yet: every site on the small web, one click away. */
export default function StartPage({ onOpen }: { onOpen: (address: string) => void }) {
  const [sites, setSites] = useState<{ address: string; title: string; icon?: string }[] | null>(null);
  useEffect(() => { api.sites().then(setSites, () => setSites([])); }, []);
  return (
    <div className="start">
      <h1>Welcome to the small web</h1>
      <p className="muted">Type an address like <code>tidepool.zz</code>, search for a word, or pick a site to begin.</p>
      <div className="start-grid">
        {sites?.map((s) => (
          <button key={s.address} className="start-card" onClick={() => onOpen(s.address)}>
            <span className="start-title"><SiteIcon icon={s.icon} size={18} /> {s.title}</span>
            <span className="start-addr">{s.address}</span>
          </button>
        ))}
        {sites && sites.length === 0 && <p className="muted">No sites yet. Run the seed, or publish one.</p>}
      </div>
    </div>
  );
}
