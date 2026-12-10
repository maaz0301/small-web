import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { getConnectionToken } from '@nestjs/mongoose';
import { appModule, validationPipe, snippet } from './app';
import { Person } from './schemas';

let mongo: MongoMemoryServer; let app: any; let http: any;
let amara: string; let bilal: string;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  const mod = await Test.createTestingModule({ imports: [appModule(mongo.getUri('t'))] }).compile();
  app = mod.createNestApplication({ bodyParser: false });
  app.use(json({ limit: '1mb' }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(validationPipe());
  await app.init();
  http = app.getHttpServer();
  const conn: any = app.get(getConnectionToken());
  const People = conn.model(Person.name);
  await People.init();
  amara = String((await People.create({ name: 'Amara', role: 'both' }))._id);
  bilal = String((await People.create({ name: 'Bilal', role: 'browser' }))._id);
  await conn.collection('sites').createIndex({ title: 'text', text: 'text' }, { weights: { title: 5, text: 1 }, name: 'site_text' });
});
afterAll(async () => { await app?.close(); await mongo?.stop(); });

const publish = (b: object) => request(http).post('/api/sites').send(b);

describe('people', () => {
  it('adds a person, trims the name, lists them, rejects duplicates and bad input', async () => {
    const r = await request(http).post('/api/people').send({ name: '  Gita   Rao ', role: 'both' });
    expect(r.status).toBe(201); expect(r.body.name).toBe('Gita Rao');
    const list = await request(http).get('/api/people');
    expect(list.body.map((p: any) => p.name)).toContain('Gita Rao');
    expect((await request(http).post('/api/people').send({ name: 'gita rao', role: 'browser' })).status).toBe(409);
    expect((await request(http).post('/api/people').send({ name: '   ', role: 'browser' })).status).toBe(400);
    expect((await request(http).post('/api/people').send({ name: 'Zed', role: 'admin' })).status).toBe(400);
    expect((await request(http).post('/api/people').send({ name: 'x'.repeat(31), role: 'browser' })).status).toBe(400);
  });
});

describe('site icons', () => {
  it('stores an emoji, shows it on read, list and search, carries it over, clears it, and refuses non-emoji', async () => {
    const people = (await request(http).get('/api/people')).body as { id: string; role: string }[];
    const pub = people.find((p) => p.role !== 'browser')!.id;
    const send = (b: object) => publish({ personId: pub, address: 'iconpage', title: 'Icon page', html: '<h1>Icon</h1><p>zebrafish crossing</p>', ...b });
    expect((await send({ icon: '🌊' })).status).toBe(201);
    expect((await request(http).get('/api/sites/iconpage.zz')).body.icon).toBe('🌊');
    expect((await request(http).get('/api/sites')).body.find((s: any) => s.address === 'iconpage.zz').icon).toBe('🌊');
    expect((await request(http).get('/api/search?q=zebrafish')).body[0].icon).toBe('🌊');
    await send({}); // version 2 without an icon keeps it
    expect((await request(http).get('/api/sites/iconpage.zz')).body.icon).toBe('🌊');
    await send({ icon: '🇵🇰' });
    expect((await request(http).get('/api/sites/iconpage.zz')).body.icon).toBe('🇵🇰');
    await send({ icon: '' }); // empty removes it
    expect((await request(http).get('/api/sites/iconpage.zz')).body.icon).toBeUndefined();
    for (const bad of ['abc', '<script>', '🌊🌊🌊', 'a🌊']) expect((await send({ icon: bad })).status).toBe(400);
  });
});

describe('avatars', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  it('stores a picture, lists it, removes it, and rejects svg, fake and oversize images', async () => {
    const id = (await request(http).get('/api/people')).body[0].id;
    const put = (image: string) => request(http).put(`/api/people/${id}/avatar`).send({ image });
    await put(PNG).expect(204);
    expect((await request(http).get('/api/people')).body.find((p: any) => p.id === id).avatar).toBe(PNG);
    expect((await put('data:image/svg+xml;base64,PHN2Zy8+')).status).toBe(400);
    expect((await put('data:image/png;base64,AAAAAAAAAAAAAAAA')).status).toBe(400); // not really a png
    expect((await put('https://evil.example/a.png')).status).toBe(400);
    expect((await put('data:image/png;base64,' + 'A'.repeat(70_000))).status).toBe(400);
    await request(http).delete(`/api/people/${id}/avatar`).expect(204);
    expect((await request(http).get('/api/people')).body.find((p: any) => p.id === id).avatar).toBeUndefined();
  });
});

describe('tabs', () => {
  it('older data is one tab; tabs round-trip, stay per person, and bad input is rejected', async () => {
    const people = (await request(http).get('/api/people')).body as { id: string }[];
    const [a, b] = [people[0].id, people[1].id];
    const e = (address: string, scrollY = 0) => ({ address, scrollY });
    await request(http).put(`/api/people/${a}/nav`).send({ entries: [e('x.zz')], index: 0 }).expect(204);
    const legacy = (await request(http).get(`/api/people/${a}/tabs`)).body;
    expect(legacy.tabs).toHaveLength(1); expect(legacy.tabs[0].entries[0].address).toBe('x.zz');

    const put = (id: string, body: object) => request(http).put(`/api/people/${id}/tabs`).send(body);
    await put(a, { active: 'b', tabs: [{ id: 'a', entries: [e('one.zz'), e('two.zz', 40)], index: 1 }, { id: 'b', entries: [], index: -1 }] }).expect(204);
    const got = (await request(http).get(`/api/people/${a}/tabs`)).body;
    expect(got.active).toBe('b'); expect(got.tabs.map((t: any) => t.id)).toEqual(['a', 'b']);
    expect(got.tabs[0].entries[1]).toEqual({ address: 'two.zz', scrollY: 40 });
    expect((await request(http).get(`/api/people/${b}/tabs`)).body.tabs).toHaveLength(1); // other person untouched

    expect((await put(a, { active: 'zz', tabs: [{ id: 'a', entries: [], index: -1 }] })).status).toBe(400);
    expect((await put(a, { active: 'a', tabs: [{ id: 'a', entries: [], index: -1 }, { id: 'a', entries: [], index: -1 }] })).status).toBe(400);
    expect((await put(a, { active: 'a', tabs: [{ id: 'a', entries: [e('q.zz')], index: 3 }] })).status).toBe(400);
    expect((await put(a, { active: 'a', tabs: [] })).status).toBe(400);
    const many = Array.from({ length: 13 }, (_, i) => ({ id: `t${i}`, entries: [], index: -1 }));
    expect((await put(a, { active: 't0', tabs: many })).status).toBe(400);
  });
});

describe('sites', () => {
  it('missing address is 404 nowhere, invalid too', async () => {
    const r = await request(http).get('/api/sites/old-pier.zz');
    expect(r.status).toBe(404); expect(r.body.error).toBe('nowhere');
    expect((await request(http).get('/api/sites/not%20valid')).status).toBe(404);
  });
  it('publish then read normalises the address; v2 replaces v1', async () => {
    const r1 = await publish({ personId: amara, address: 'TidePool', title: 'Tide', html: '<h1>Tide</h1><p>quartz</p>' });
    expect(r1.status).toBe(201); expect(r1.body).toEqual({ address: 'tidepool.zz', version: 1 });
    const r2 = await publish({ personId: amara, address: 'tidepool.zz', title: 'Tide', html: '<h1>Tide</h1><p>granite</p>' });
    expect(r2.body.version).toBe(2);
    const g = await request(http).get('/api/sites/tidepool.zz');
    expect(g.body.version).toBe(2); expect(g.body.html).toContain('granite'); expect(g.body.authorName).toBe('Amara');
  });
  it('rejects bad address, empty html, non-publisher, oversize', async () => {
    expect((await publish({ personId: amara, address: 'https://evil.com', title: 't', html: '<p>x</p>' })).status).toBe(400);
    expect((await publish({ personId: amara, address: 'ok', title: 't', html: '   ' })).status).toBe(400);
    expect((await publish({ personId: bilal, address: 'ok', title: 't', html: '<p>x</p>' })).status).toBe(403);
    expect((await publish({ personId: amara, address: 'big', title: 't', html: '<p>' + 'a'.repeat(201 * 1024) + '</p>' })).status).toBe(413);
  });
  it('hostile page is stored and served inert', async () => {
    await publish({ personId: amara, address: 'evil', title: 'e', html:
      '<h1>x</h1><script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">j</a><iframe src="//e.com"></iframe><meta http-equiv="refresh" content="0;url=//e.com"><base href="//e.com"><a href="tidepool">go</a>' });
    const g = (await request(http).get('/api/sites/evil.zz')).body.html as string;
    for (const bad of ['<script', 'onerror', 'javascript:', '<iframe', 'http-equiv="refresh"', '<base', '//e.com']) expect(g).not.toContain(bad);
    expect(g).toContain('Content-Security-Policy'); expect(g).toContain('href="tidepool"');
  });
});

describe('search', () => {
  it('ranks, uses latest version only, short query empty', async () => {
    await publish({ personId: amara, address: 'salt-marsh', title: 'Marsh', html: '<h1>Marsh</h1><p>salt salt salt and a little kelp</p>' });
    await publish({ personId: amara, address: 'kelp-forest', title: 'Kelp forest', html: '<h1>Kelp</h1><p>one salt mention among kelp kelp</p>' });
    const r = await request(http).get('/api/search').query({ q: 'salt' });
    expect(r.body.map((h: any) => h.address)).toEqual(['salt-marsh.zz', 'kelp-forest.zz']);
    expect(r.body[0].snippet.toLowerCase()).toContain('salt');
    // old v1 of tidepool said "first"; v2 says "second"
    expect((await request(http).get('/api/search').query({ q: 'quartz' })).body).toEqual([]);
    expect((await request(http).get('/api/search').query({ q: 'granite' })).body[0].address).toBe('tidepool.zz');
    expect((await request(http).get('/api/search').query({ q: 'a' })).body).toEqual([]);
  });
});

describe('nav + visits', () => {
  it('round-trips nav state; empty by default; per person', async () => {
    expect((await request(http).get(`/api/people/${bilal}/nav`)).body).toEqual({ entries: [], index: -1 });
    const st = { entries: [{ address: 'a.zz', scrollY: 5 }, { address: 'search:tide', scrollY: 0, searchQuery: 'tide' }], index: 1 };
    expect((await request(http).put(`/api/people/${amara}/nav`).send(st)).status).toBe(204);
    expect((await request(http).get(`/api/people/${amara}/nav`)).body).toEqual(st);
    expect((await request(http).get(`/api/people/${bilal}/nav`)).body.index).toBe(-1);
    expect((await request(http).put(`/api/people/${amara}/nav`).send({ entries: [], index: 4 })).status).toBe(400);
  });
  it('records visits (incl. dead) and pages them newest first', async () => {
    for (const [address, via, found] of [['a.zz', 'typed', true], ['old-pier.zz', 'link', false], ['b.zz', 'back', true]] as const) {
      expect((await request(http).post(`/api/people/${bilal}/visits`).send({ address, via, found })).status).toBe(201);
      await new Promise((r) => setTimeout(r, 5));
    }
    expect((await request(http).post(`/api/people/${bilal}/visits`).send({ address: 'x.zz', via: 'teleport', found: true })).status).toBe(400);
    const p1 = (await request(http).get(`/api/people/${bilal}/visits`).query({ limit: 2 })).body;
    expect(p1.items.map((v: any) => v.address)).toEqual(['b.zz', 'old-pier.zz']);
    expect(p1.items[1].found).toBe(false);
    const p2 = (await request(http).get(`/api/people/${bilal}/visits`).query({ limit: 2, before: p1.nextBefore })).body;
    expect(p2.items.map((v: any) => v.address)).toEqual(['a.zz']); expect(p2.nextBefore).toBeNull();
    expect((await request(http).get(`/api/people/${amara}/visits`)).body.items).toEqual([]);
  });
});

describe('search snippets', () => {
  const text = 'By midnight the wind had backed. ' + 'The sea stayed grey all day long. '.repeat(8) + 'A wall came away in the night, about four metres of it.';
  it('point at the whole word, not a match inside another word', () => {
    const s = snippet(text, ['night']);
    expect(s).toContain('in the night');
    expect(s).not.toContain('midnight');
  });
  it('accept a suffix on the word and special characters in the query', () => {
    expect(snippet('Many nights passed.', ['night'])).toContain('nights');
    expect(snippet('nothing to see (here)', ['(here'])).toContain('nothing');
    expect(snippet('abc', [])).toBe('abc');
  });
});
