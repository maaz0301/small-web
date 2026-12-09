'use client';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  navReducer, emptyNav, canBack, canForward, current, parseAddress,
  type NavState, type Action, type Person, type Via,
} from '@small-web/shared';
import { api } from '@/lib/api';
import SitePane from './SitePane';
import SearchResults from './SearchResults';
import HistoryPanel from './HistoryPanel';
import PublishDialog from './PublishDialog';
import IconButton from './ui/IconButton';
import SubmitInput from './ui/SubmitInput';
import Message from './ui/Message';
import Icon from './ui/Icon';
import Menu, { MenuItem, MenuDivider } from './ui/Menu';
import ProfileMenu from './ProfileMenu';
import StartPage from './StartPage';
import SettingsPanel from './SettingsPanel';
import AddPersonDialog from './AddPersonDialog';
import { useSettings } from '@/hooks/useSettings';

// The shared reducer stays pure; 'replace' only exists here, to load a person's saved state.
type UiAction = Action | { type: 'replace'; state: NavState };
const uiReducer = (s: NavState, a: UiAction): NavState => (a.type === 'replace' ? a.state : navReducer(s, a));

type Content =
  | { kind: 'blank' }
  | { kind: 'loading'; address: string }
  | { kind: 'site'; address: string; title: string; html: string; version: number; author: string; scrollY: number }
  | { kind: 'nowhere'; address: string }
  | { kind: 'search'; query: string; scrollY: number }
  | { kind: 'error'; message: string };

const PERSON_KEY = 'smallweb.person';
const isSearch = (a: string) => a.startsWith('search:');

export default function Browser() {
  const [people, setPeople] = useState<Person[]>([]);
  const [personId, setPersonId] = useState('');
  const [nav, dispatch] = useReducer(uiReducer, emptyNav);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [content, setContent] = useState<Content>({ kind: 'blank' });
  const [arrival, setArrival] = useState<{ n: number; via: Via | null }>({ n: 0, via: null });
  const [draft, setDraft] = useState('');
  const [addrError, setAddrError] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [hint, setHint] = useState('');
  const [notice, setNotice] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [visitTick, setVisitTick] = useState(0);
  const [fatal, setFatal] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showAddPerson, setShowAddPerson] = useState(false);
  const { settings, update: updateSettings, reset: resetSettings } = useSettings();

  const navRef = useRef(nav); navRef.current = nav;
  const getScroll = useRef<(() => number) | null>(null);
  const reqId = useRef(0);
  const lastSig = useRef('');
  const registerScroll = useCallback((g: (() => number) | null) => { getScroll.current = g; }, []);

  // ---- people + remembered person ----
  useEffect(() => {
    api.people().then((p) => {
      setPeople(p);
      const saved = localStorage.getItem(PERSON_KEY);
      setPersonId(p.find((x) => x.id === saved)?.id ?? p.find((x) => x.role !== 'publisher')?.id ?? p[0]?.id ?? '');
    }, (e) => setFatal(e.message));
  }, []);

  // ---- load this person's saved nav state (refresh and person switch restore exactly where they were) ----
  useEffect(() => {
    if (!personId) return;
    localStorage.setItem(PERSON_KEY, personId);
    setLoadedFor(null); setContent({ kind: 'blank' }); setShowHistory(false);
    let live = true;
    api.getNav(personId).then((s) => {
      if (!live) return;
      lastSig.current = '';
      dispatch({ type: 'replace', state: s });
      setLoadedFor(personId);
      setArrival((a) => ({ n: a.n + 1, via: null })); // restoring is not a visit
    }, (e) => live && setFatal(e.message));
    return () => { live = false; };
  }, [personId]);

  // ---- resolve the current entry into content ----
  useEffect(() => {
    if (!personId || loadedFor !== personId || arrival.n === 0) return;
    const entry = current(navRef.current);
    const id = ++reqId.current;
    setNotice('');
    if (!entry) { setContent({ kind: 'blank' }); return; }
    if (isSearch(entry.address)) { setContent({ kind: 'search', query: entry.searchQuery ?? '', scrollY: entry.scrollY }); return; }
    setContent({ kind: 'loading', address: entry.address });
    api.site(entry.address).then(
      (s) => ({ ok: true as const, s }),
      (e) => (e.status === 404 ? { ok: false as const } : Promise.reject(e)),
    ).then((r) => {
      if (id !== reqId.current) return; // a newer navigation superseded this one
      setContent(r.ok
        ? { kind: 'site', address: r.s.address, title: r.s.title, html: r.s.html, version: r.s.version, author: r.s.authorName, scrollY: entry.scrollY }
        : { kind: 'nowhere', address: entry.address });
      // A visit is recorded only once the page has resolved, dead addresses included.
      if (arrival.via) api.addVisit(personId, entry.address, arrival.via, r.ok).then(() => setVisitTick((t) => t + 1), () => {});
    }).catch((e) => id === reqId.current && setContent({ kind: 'error', message: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival]);

  // ---- address bar always mirrors the current entry ----
  const cur = current(nav);
  useEffect(() => { setDraft(cur?.address ?? ''); setAddrError(''); }, [cur?.address, arrival.n]);

  // ---- persist nav state: immediate when the stack changed, 300 ms debounce for scroll-only changes ----
  useEffect(() => {
    if (!personId || loadedFor !== personId) return;
    const sig = JSON.stringify([nav.entries.map((e) => [e.address, e.searchQuery]), nav.index]);
    const structural = sig !== lastSig.current;
    lastSig.current = sig;
    const t = setTimeout(() => { api.putNav(personId, nav).catch(() => {}); }, structural ? 0 : 300);
    return () => clearTimeout(t);
  }, [nav, personId, loadedFor]);

  // ---- navigation actions ----
  const saveScrollNow = useCallback(() => {
    const y = getScroll.current?.();
    if (y != null) dispatch({ type: 'saveScroll', scrollY: Math.round(y) });
  }, []);
  const go = useCallback((address: string, via: Via, searchQuery?: string) => {
    saveScrollNow();
    dispatch({ type: 'navigate', address, searchQuery });
    setArrival((a) => ({ n: a.n + 1, via }));
  }, [saveScrollNow]);
  const step = (type: 'back' | 'forward') => {
    saveScrollNow();
    dispatch({ type });
    setArrival((a) => ({ n: a.n + 1, via: type }));
  };

  function submitAddress() {
    const r = parseAddress(draft);
    if (!r.ok) return setAddrError(r.error); // inline: no navigation, no visit
    setAddrError('');
    go(r.address, 'typed');
  }
  function submitSearch() {
    const q = searchDraft.trim();
    if (q.length < 2) return setHint('Type at least 2 characters to search.');
    setHint('');
    go(`search:${q}`, 'search', q);
  }

  const person = people.find((p) => p.id === personId);
  const tabTitle = content.kind === 'site' ? content.title : content.kind === 'search' ? `Search: ${content.query}`
    : content.kind === 'nowhere' ? 'Nowhere' : content.kind === 'loading' ? content.address : 'Start page';

  // Reload: fetch the current entry again. Not a new visit, nothing pushed, scroll position kept.
  const reload = useCallback(() => { saveScrollNow(); setArrival((a) => ({ n: a.n + 1, via: null })); }, [saveScrollNow]);

  // Familiar shortcuts: Alt+Left/Right, F5 or Ctrl+R, Ctrl+L.
  const addrInput = useRef<HTMLInputElement>(null);
  const keys = useRef({ step, reload });
  keys.current = { step, reload };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); keys.current.step('back'); }
      else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); keys.current.step('forward'); }
      else if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) { e.preventDefault(); keys.current.reload(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); addrInput.current?.select(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const onScroll = useCallback((y: number) => dispatch({ type: 'saveScroll', scrollY: Math.round(y) }), []);

  if (fatal) return <div className="fatal"><h1>The Small Web</h1><Message kind="err">{fatal}</Message><Message>Start MongoDB, the API (npm run dev -w apps/api) and seed it, then reload.</Message></div>;

  return (
    <div className="shell">
      <div className="tabstrip" aria-hidden>
        <div className="tab"><span className="tab-ico"><Icon name={content.kind === 'search' ? 'search' : 'page'} size={14} /></span><span className="tab-title">{tabTitle}</span></div>
      </div>
      <div className="topbar">
        <IconButton label="Back (Alt+Left)" onClick={() => step('back')} disabled={!canBack(nav)}><Icon name="back" /></IconButton>
        <IconButton label="Forward (Alt+Right)" onClick={() => step('forward')} disabled={!canForward(nav)}><Icon name="forward" /></IconButton>
        <IconButton label="Reload (F5)" onClick={reload} disabled={!cur}><Icon name="reload" /></IconButton>
        <SubmitInput className="addr" icon={<Icon name={cur && isSearch(cur.address) ? 'search' : 'globe'} size={16} />} inputRef={addrInput}
          label="Address" value={draft} onChange={setDraft} onSubmit={submitAddress} placeholder="Type an address, like tidepool.zz" spellCheck={false} />
        <SubmitInput className="search" icon={<Icon name="search" size={16} />}
          label="Search" value={searchDraft} onChange={setSearchDraft} onSubmit={submitSearch} placeholder="Search the small web" />
        <ProfileMenu people={people} person={person} onSwitch={setPersonId} onAdd={() => setShowAddPerson(true)} />
        <Menu label="Menu" trigger={<Icon name="more" />}>
          {(close) => (
            <>
              <MenuItem icon={<Icon name="publish" />} onClick={() => { setShowPublish(true); close(); }}>Publish a site</MenuItem>
              <MenuItem icon={<Icon name="history" />} checked={showHistory} onClick={() => { setShowHistory((v) => !v); close(); }}>History</MenuItem>
              <MenuDivider />
              <MenuItem icon={<Icon name="gear" />} onClick={() => { setShowSettings(true); close(); }}>Customize</MenuItem>
              <MenuItem icon={<Icon name="plus" />} onClick={() => { setShowAddPerson(true); close(); }}>Add a person</MenuItem>
            </>
          )}
        </Menu>
      </div>
      {(addrError || hint) && <div className="bar-msg err" role="alert">{addrError || hint}</div>}
      {notice && <div className="bar-msg">{notice}</div>}

      <div className="main">
        <div className="pane">
          {content.kind === 'blank' && (loadedFor ? <StartPage onOpen={(a) => go(a, 'typed')} /> : <div className="center muted">Loading…</div>)}
          {content.kind === 'loading' && <div className="center muted">Loading {content.address}…</div>}
          {content.kind === 'error' && <div className="center err">{content.message}</div>}
          {content.kind === 'nowhere' && (
            <div className="center nowhere">
              <h1>Nowhere</h1>
              <p>There is no such address: <code>{content.address}</code></p>
              <button onClick={() => step('back')} disabled={!canBack(nav)}>Back</button>
            </div>
          )}
          {content.kind === 'site' && (
            <SitePane
              key={`${content.address}:${arrival.n}`}
              html={content.html}
              title={content.title}
              zoom={settings.pageZoom}
              initialScroll={content.scrollY}
              onLink={(a) => go(a, 'link')}
              onScroll={onScroll}
              registerScroll={registerScroll}
              onBlockedLink={() => setNotice('External links are disabled on the small web.')}
            />
          )}
          {content.kind === 'search' && (
            <SearchResults
              key={`${content.query}:${arrival.n}`}
              query={content.query}
              initialScroll={content.scrollY}
              onOpen={(a) => go(a, 'search')}
              onScroll={onScroll}
              registerScroll={registerScroll}
            />
          )}
        </div>
        {showHistory && personId && (
          <HistoryPanel personId={personId} tick={visitTick} onClose={() => setShowHistory(false)} onOpen={(a) => go(a, 'history')} />
        )}
      </div>
      <footer className="status">
        {content.kind === 'site' ? <>{content.title} · v{content.version} · by {content.author}</> : person ? `${person.name}` : ''}
        <span className="muted"> · {nav.entries.length ? `page ${nav.index + 1} of ${nav.entries.length}` : 'no pages'}</span>
      </footer>

      {showSettings && <SettingsPanel settings={settings} onChange={updateSettings} onReset={resetSettings} onClose={() => setShowSettings(false)} />}
      {showAddPerson && (
        <AddPersonDialog
          onClose={() => setShowAddPerson(false)}
          onAdded={(p) => { setPeople((l) => [...l, p].sort((x, y) => x.name.localeCompare(y.name))); setPersonId(p.id); setShowAddPerson(false); }}
        />
      )}
      {showPublish && (
        <PublishDialog
          people={people}
          defaultPersonId={personId}
          onClose={() => setShowPublish(false)}
          onPublished={(a) => { setShowPublish(false); go(a, 'typed'); }}
        />
      )}
    </div>
  );
}
