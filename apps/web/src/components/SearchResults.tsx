'use client';
import { useEffect, useRef, useState } from 'react';
import type { SearchHit } from '@small-web/shared';
import { api } from '@/lib/api';
import Message from './ui/Message';
import SiteIcon from './ui/SiteIcon';
import { useDebouncedCallback } from '@/hooks/useDebounced';
import { useScrollRegistration } from '@/hooks/useScrollRegistration';

interface Props {
  query: string;
  initialScroll: number;
  onOpen: (address: string) => void;
  onScroll: (y: number) => void;
  registerScroll: (get: (() => number) | null) => void;
}

/** Snippets are plain text from the server and are rendered as text, never as HTML. */
export default function SearchResults({ query, initialScroll, onOpen, onScroll, registerScroll }: Props) {
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useScrollRegistration(registerScroll, () => box.current?.scrollTop ?? 0);
  const reportScroll = useDebouncedCallback(onScroll, 150);

  useEffect(() => {
    let live = true;
    setHits(null); setError('');
    api.search(query).then(
      (h) => {
        if (!live) return;
        setHits(h);
        // Going Back to results re-runs the same query and restores the scroll position.
        requestAnimationFrame(() => { if (box.current) box.current.scrollTop = initialScroll; });
      },
      (e) => live && setError(e.message),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="results" ref={box} onScroll={(e) => reportScroll(e.currentTarget.scrollTop)}>
      <h2>Search: &ldquo;{query}&rdquo;</h2>
      {query.trim().length < 2 && <Message>Type at least 2 characters to search.</Message>}
      {error && <Message kind="err">{error}</Message>}
      {!hits && !error && query.trim().length >= 2 && <Message>Searching…</Message>}
      {hits && hits.length === 0 && <Message>Nothing on the small web matches that.</Message>}
      <ol className="hits">
        {hits?.map((h) => (
          <li key={h.address}>
            <button className="hit" onClick={() => onOpen(h.address)}>
              <span className="hit-title"><SiteIcon icon={h.icon} size={16} /> {h.title}</span>
              <span className="hit-addr">{h.address}</span>
              <span className="hit-snippet">{h.snippet}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
