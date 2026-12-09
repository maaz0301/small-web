import { describe, it, expect } from 'vitest';
import { navReducer, emptyNav, canBack, canForward, current, type Action, type NavState } from './history';
import { normaliseAddress } from './address';

const run = (actions: Action[], s: NavState = emptyNav) => actions.reduce(navReducer, s);
const nav = (a: string): Action => ({ type: 'navigate', address: a });
const addrs = (s: NavState) => s.entries.map((e) => e.address);

describe('navReducer', () => {
  it('A,B,C then back twice -> at A, forward available', () => {
    const s = run([nav('a.zz'), nav('b.zz'), nav('c.zz'), { type: 'back' }, { type: 'back' }]);
    expect(s.index).toBe(0);
    expect(current(s)?.address).toBe('a.zz');
    expect(canForward(s)).toBe(true);
  });
  it('A,B,C,back,back,navigate D -> entries A,D and forward cleared', () => {
    const s = run([nav('a.zz'), nav('b.zz'), nav('c.zz'), { type: 'back' }, { type: 'back' }, nav('d.zz')]);
    expect(addrs(s)).toEqual(['a.zz', 'd.zz']);
    expect(s.index).toBe(1);
    expect(canForward(s)).toBe(false);
  });
  it('back at first entry leaves state unchanged', () => {
    const s = run([nav('a.zz')]);
    expect(navReducer(s, { type: 'back' })).toBe(s);
    expect(canBack(s)).toBe(false);
  });
  it('back on empty state is a no-op', () => {
    expect(navReducer(emptyNav, { type: 'back' })).toBe(emptyNav);
  });
  it('forward at the last entry leaves state unchanged', () => {
    const s = run([nav('a.zz'), nav('b.zz')]);
    expect(navReducer(s, { type: 'forward' })).toBe(s);
  });
  it('navigating to the current address adds no entry', () => {
    const s = run([nav('a.zz'), nav('b.zz')]);
    expect(navReducer(s, nav('b.zz'))).toBe(s);
  });
  it('scroll saved on B survives A,B,back,forward', () => {
    const s = run([nav('a.zz'), nav('b.zz'), { type: 'saveScroll', scrollY: 420 }, { type: 'back' }, { type: 'forward' }]);
    expect(current(s)).toEqual({ address: 'b.zz', scrollY: 420 });
  });
  it('saveScroll only touches the current entry', () => {
    const s = run([nav('a.zz'), { type: 'saveScroll', scrollY: 10 }, nav('b.zz'), { type: 'saveScroll', scrollY: 99 }]);
    expect(s.entries.map((e) => e.scrollY)).toEqual([10, 99]);
  });
  it('new entries start at scrollY 0', () => {
    const s = run([nav('a.zz'), { type: 'saveScroll', scrollY: 50 }, nav('b.zz')]);
    expect(current(s)?.scrollY).toBe(0);
  });
  it('search entry keeps its query across back/forward', () => {
    const s = run([
      nav('a.zz'),
      { type: 'navigate', address: 'search:tide', searchQuery: 'tide' },
      { type: 'saveScroll', scrollY: 300 },
      nav('b.zz'),
      { type: 'back' },
    ]);
    expect(current(s)).toEqual({ address: 'search:tide', scrollY: 300, searchQuery: 'tide' });
  });
  it('does not mutate the previous state', () => {
    const s = run([nav('a.zz'), nav('b.zz')]);
    const snap = JSON.stringify(s);
    navReducer(s, { type: 'saveScroll', scrollY: 5 });
    navReducer(s, nav('c.zz'));
    expect(JSON.stringify(s)).toBe(snap);
  });
  it('trail of four, back 3, forward 2 shows right page each time', () => {
    let s = run([nav('a.zz'), nav('b.zz'), nav('c.zz'), nav('d.zz')]);
    const seen: string[] = [];
    for (const t of ['back', 'back', 'back', 'forward', 'forward'] as const) {
      s = navReducer(s, { type: t });
      seen.push(current(s)!.address);
    }
    expect(seen).toEqual(['c.zz', 'b.zz', 'a.zz', 'b.zz', 'c.zz']);
  });
});

describe('normaliseAddress', () => {
  it.each([
    ['tidepool', 'tidepool.zz'],
    ['TIDEPOOL.zz', 'tidepool.zz'],
    ['  zz://Salt-Marsh/ ', 'salt-marsh.zz'],
    ['https://kelp-forest', 'kelp-forest.zz'],
    ['http://a1.zz/', 'a1.zz'],
  ])('%s -> %s', (i, o) => expect(normaliseAddress(i)).toBe(o));
  it.each(['', '   ', 'javascript:alert(1)', 'https://evil.com', '-bad', 'bad-', 'has space', 'a/b', 'x'.repeat(50)])(
    'rejects %j',
    (i) => expect(normaliseAddress(i)).toBeNull(),
  );
});
