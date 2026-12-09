'use client';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  navReducer, emptyNav, canBack, canForward, current, parseAddress,
  type NavState, type Action, type Person, type Via,
} from '@small-web/shared';
import { api } from '@/lib/api';
import SitePane from './SitePane';
import SearchResults from './SearchResults';
import HistoryPage from './HistoryPage';
import PublishDialog from './PublishDialog';
import IconButton from './ui/IconButton';
import SubmitInput from './ui/SubmitInput';
import Message from './ui/Message';
import Icon from './ui/Icon';
import SiteIcon from './ui/SiteIcon';
import Menu, { MenuItem, MenuDivider } from './ui/Menu';
import ProfileMenu from './ProfileMenu';
import StartPage from './StartPage';
import SettingsPanel from './SettingsPanel';
import AddPersonDialog from './AddPersonDialog';
import PictureDialog from './PictureDialog';
import { useSettings } from '@/hooks/useSettings';

// The shared reducer stays pure; 'replace' only exists here, to load a person's saved state.
type UiAction = Action | { type: 'replace'; state: NavState };
const uiReducer = (s: NavState, a: UiAction): NavState => (a.type === 'replace' ? a.state : navReducer(s, a));

type Content =
  | { kind: 'blank' }
  | { kind: 'loading'; address: string }
  | { kind: 'site'; address: string; title: string; html: string; version: number; author: string; icon?: string; scrollY: number }
  | { kind: 'nowhere'; address: string }
  | { kind: 'search'; query: string; scrollY: number }
  | { kind: 'history'; scrollY: number }
  | { kind: 'error'; message: string };

const PERSON_KEY = 'smallweb.person';
const MAX_TABS = 12;
type TabSnap = { id: string; nav: NavState };
const newTabId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isSearch = (a: string) => a.startsWith('search:');
const HISTORY = 'history:'; // the History tab is an entry in the tab's trail, so Back and Forward work through it
const isHistory = (a: string) => a === HISTORY;

export default function Browser() {
  const [people, setPeople] = useState<Person[]>([]);
  const [personId, setPersonId] = useState('');
  const [nav, dispatch] = useReducer(uiReducer, emptyNav);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  // Tabs: every tab keeps its own back/forward trail. `nav` above is the ACTIVE tab's live trail; the active entry
  // in `tabs` is only a stale snapshot, so anything that needs all tabs overlays `nav` on it (see allTabs()).
  const [tabs, setTabs] = useState<TabSnap[]>([]);
  const [activeId, setActiveId] = useState('');
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [tabIcons, setTabIcons] = useState<Record<string, string | undefined>>({});
  const [content, setContent] = useState<Content>({ kind: 'blank' });
  const [arrival, setArrival] = useState<{ n: number; via: Via | null }>({ n: 0, via: null });
  const [draft, setDraft] = useState('');
  const [addrError, setAddrError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPublish, setShowPublish] = useState(false);
  const [fatal, setFatal] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [showPicture, setShowPicture] = useState(false);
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
    setLoadedFor(null); setContent({ kind: 'blank' });
    let live = true;
    api.getTabs(personId).then((r) => {
      if (!live) return;
      lastSig.current = '';
      const loaded = r.tabs.map((t) => ({ id: t.id, nav: { entries: t.entries, index: t.index } }));
      setTabs(loaded); setActiveId(r.active); setTitles({});
      dispatch({ type: 'replace', state: loaded.find((t) => t.id === r.active)?.nav ?? emptyNav });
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
    if (isHistory(entry.address)) { setContent({ kind: 'history', scrollY: entry.scrollY }); return; }
    if (isSearch(entry.address)) { setContent({ kind: 'search', query: entry.searchQuery ?? '', scrollY: entry.scrollY }); return; }
    setContent({ kind: 'loading', address: entry.address });
    api.site(entry.address).then(
      (s) => ({ ok: true as const, s }),
      (e) => (e.status === 404 ? { ok: false as const } : Promise.reject(e)),
    ).then((r) => {
      if (id !== reqId.current) return; // a newer navigation superseded this one
      setContent(r.ok
        ? { kind: 'site', address: r.s.address, title: r.s.title, html: r.s.html, version: r.s.version, author: r.s.authorName, icon: r.s.icon, scrollY: entry.scrollY }
        : { kind: 'nowhere', address: entry.address });
      // A visit is recorded only once the page has resolved, dead addresses included.
      if (arrival.via) api.addVisit(personId, entry.address, arrival.via, r.ok).catch(() => {});
    }).catch((e) => id === reqId.current && setContent({ kind: 'error', message: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival]);

  // ---- address bar always mirrors the current entry ----
  const cur = current(nav);
  useEffect(() => { setDraft(cur ? (isHistory(cur.address) ? 'History' : isSearch(cur.address) ? cur.searchQuery ?? '' : cur.address) : ''); setAddrError(''); }, [cur?.address, cur?.searchQuery, arrival.n]);

  // ---- persist nav state: immediate when the stack changed, 300 ms debounce for scroll-only changes ----
  useEffect(() => {
    if (!personId || loadedFor !== personId) return;
    if (!activeId || !tabs.length) return;
    const all = tabs.map((t) => (t.id === activeId ? { id: t.id, nav } : t));
    const sig = JSON.stringify([all.map((t) => [t.id, t.nav.entries.map((e) => [e.address, e.searchQuery]), t.nav.index]), activeId]);
    const structural = sig !== lastSig.current;
    lastSig.current = sig;
    const body = all.map((t) => ({ id: t.id, entries: t.nav.entries, index: t.nav.index }));
    const t = setTimeout(() => { api.putTabs(personId, body, activeId).catch(() => {}); }, structural ? 0 : 300);
    return () => clearTimeout(t);
  }, [nav, tabs, activeId, personId, loadedFor]);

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

  // ---- tab actions: switching and opening are not visits; each tab restores its own trail and scroll ----
  const snapshotNow = (): NavState => {
    const y = getScroll.current?.();
    return y != null ? navReducer(navRef.current, { type: 'saveScroll', scrollY: Math.round(y) }) : navRef.current;
  };
  const show = (id: string, state: NavState) => {
    setActiveId(id);
    dispatch({ type: 'replace', state });
    setArrival((a) => ({ n: a.n + 1, via: null }));
  };
  const switchTo = (id: string) => {
    const target = tabs.find((t) => t.id === id);
    if (!target || id === activeId) return;
    const snap = snapshotNow();
    setTabs((ts) => ts.map((t) => (t.id === activeId ? { ...t, nav: snap } : t)));
    show(id, target.nav);
  };
  const newTab = (start: NavState = emptyNav) => {
    if (tabs.length >= MAX_TABS) return setNotice(`You can have up to ${MAX_TABS} tabs.`);
    const snap = snapshotNow();
    const id = newTabId();
    setTabs((ts) => [...ts.map((t) => (t.id === activeId ? { ...t, nav: snap } : t)), { id, nav: start }]);
    show(id, start);
    if (start === emptyNav) setTimeout(() => addrInput.current?.focus(), 0);
  };
  /** History opens in its own tab (like Chrome). If one is already open, switch to it instead of opening another. */
  const openHistory = () => {
    const showsHistory = (n: NavState) => n.entries[n.index]?.address === HISTORY;
    if (showsHistory(nav)) return;
    const existing = tabs.find((t) => t.id !== activeId && showsHistory(t.nav));
    if (existing) return switchTo(existing.id);
    newTab({ entries: [{ address: HISTORY, scrollY: 0 }], index: 0 });
  };
  const closeTab = (id: string) => {
    if (tabs.length <= 1) { const nid = newTabId(); setTabs([{ id: nid, nav: emptyNav }]); show(nid, emptyNav); return; } // always keep one tab
    const i = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    setTitles((t) => { const { [id]: _gone, ...keep } = t; return keep; });
    if (id === activeId) { const next = rest[Math.min(i, rest.length - 1)]; show(next.id, next.nav); }
  };

  /**
   * One bar for both. An explicit address (tidepool.zz, zz://tidepool.zz) always goes there, even if nothing lives at it,
   * so dead addresses still reach the Nowhere page. A bare single word (tidepool) goes to that site if it exists.
   * Anything else, including any text with spaces, is a search.
   */
  async function submitOmnibox() {
    const text = draft.trim();
    setAddrError('');
    if (!text) return;
    if (!/\s/.test(text)) {
      const r = parseAddress(text);
      if (r.ok) {
        if (/^(zz|https?):\/\//i.test(text) || /\.zz\/?$/i.test(text)) return go(r.address, 'typed');
        try { await api.site(r.address); return go(r.address, 'typed'); }
        catch (e: any) { if (e.status !== 404) return setAddrError(e.message); }
      }
    }
    if (text.length < 2) return setAddrError('Type at least 2 characters to search.');
    go(`search:${text}`, 'search', text);
  }

  const person = people.find((p) => p.id === personId);
  const tabTitle = content.kind === 'site' ? content.title : content.kind === 'history' ? 'History' : content.kind === 'search' ? `Search: ${content.query}`
    : content.kind === 'nowhere' ? 'Nowhere' : content.kind === 'loading' ? content.address : 'New tab';
  useEffect(() => {
    if (activeId && (content.kind === 'site' || content.kind === 'search' || content.kind === 'nowhere' || content.kind === 'blank' || content.kind === 'history')) {
      setTitles((t) => (t[activeId] === tabTitle ? t : { ...t, [activeId]: tabTitle }));
    }
  }, [activeId, content.kind, tabTitle]);
  useEffect(() => {
    if (!activeId || content.kind === 'loading') return;
    const icon = content.kind === 'site' ? content.icon : undefined;
    setTabIcons((t) => (t[activeId] === icon ? t : { ...t, [activeId]: icon }));
  }, [activeId, content]);
  const iconFor = (t: TabSnap) => (t.id === activeId ? (content.kind === 'site' ? content.icon : undefined) : tabIcons[t.id]);
  const labelFor = (t: TabSnap) => {
    if (t.id === activeId) return tabTitle;
    const e = t.nav.entries[t.nav.index];
    return titles[t.id] ?? (e ? (isHistory(e.address) ? 'History' : isSearch(e.address) ? `Search: ${e.searchQuery ?? ''}` : e.address) : 'New tab');
  };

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
      <div className="tabstrip" role="tablist" aria-label="Tabs">
        {tabs.map((t) => (
          <div key={t.id} role="tab" aria-selected={t.id === activeId} tabIndex={0} title={labelFor(t)}
            className={`tab ${t.id === activeId ? 'active' : ''}`}
            onClick={() => switchTo(t.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchTo(t.id); } }}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeTab(t.id); } }}>
            <span className="tab-ico">{(t.id === activeId ? cur?.address : t.nav.entries[t.nav.index]?.address) === HISTORY ? <Icon name="history" size={16} /> : <SiteIcon icon={iconFor(t)} size={16} />}</span>
            <span className="tab-title">{labelFor(t)}</span>
            <button className="tab-close" aria-label={`Close tab ${labelFor(t)}`} onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}><Icon name="close" size={12} /></button>
          </div>
        ))}
        <button className="tab-new" aria-label="New tab" title="New tab" onClick={() => newTab()}><Icon name="plus" size={16} /></button>
      </div>
      <div className="topbar">
        <IconButton label="Back (Alt+Left)" onClick={() => step('back')} disabled={!canBack(nav)}><Icon name="back" /></IconButton>
        <IconButton label="Forward (Alt+Right)" onClick={() => step('forward')} disabled={!canForward(nav)}><Icon name="forward" /></IconButton>
        <IconButton label="Reload (F5)" onClick={reload} disabled={!cur}><Icon name="reload" /></IconButton>
        <SubmitInput className="addr" icon={<Icon name={cur && isHistory(cur.address) ? 'history' : cur && isSearch(cur.address) ? 'search' : 'globe'} size={16} />} inputRef={addrInput}
          label="Search or type an address" value={draft} onChange={setDraft} onSubmit={submitOmnibox} placeholder="Search the small web or type an address" spellCheck={false} />
        <ProfileMenu people={people} person={person} onSwitch={setPersonId} onAdd={() => setShowAddPerson(true)} onPicture={() => setShowPicture(true)} />
        <Menu label="Menu" trigger={<Icon name="more" />}>
          {(close) => (
            <>
              <MenuItem icon={<Icon name="plus" />} onClick={() => { newTab(); close(); }}>New tab</MenuItem>
              <MenuItem icon={<Icon name="publish" />} onClick={() => { setShowPublish(true); close(); }}>Publish a site</MenuItem>
              <MenuItem icon={<Icon name="history" />} onClick={() => { openHistory(); close(); }}>History</MenuItem>
              <MenuDivider />
              <MenuItem icon={<Icon name="gear" />} onClick={() => { setShowSettings(true); close(); }}>Customize</MenuItem>
              <MenuItem icon={<Icon name="plus" />} onClick={() => { setShowAddPerson(true); close(); }}>Add a person</MenuItem>
            </>
          )}
        </Menu>
      </div>
      {addrError && <div className="bar-msg err" role="alert">{addrError}</div>}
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
          {content.kind === 'history' && personId && (
            <HistoryPage
              key={`history:${arrival.n}`}
              personId={personId}
              personName={person?.name ?? ''}
              initialScroll={content.scrollY}
              onOpen={(a) => go(a, 'history')}
              onScroll={onScroll}
              registerScroll={registerScroll}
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
      </div>
      <footer className="status">
        {content.kind === 'site' ? <>{content.title} · v{content.version} · by {content.author}</> : person ? `${person.name}` : ''}
        <span className="muted"> · {nav.entries.length ? `page ${nav.index + 1} of ${nav.entries.length}` : 'no pages'}</span>
      </footer>

      {showSettings && <SettingsPanel settings={settings} onChange={updateSettings} onReset={resetSettings} onClose={() => setShowSettings(false)} />}
      {showPicture && person && (
        <PictureDialog person={person} onClose={() => setShowPicture(false)}
          onSaved={(p) => { setPeople((l) => l.map((x) => (x.id === p.id ? p : x))); setShowPicture(false); }} />
      )}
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
