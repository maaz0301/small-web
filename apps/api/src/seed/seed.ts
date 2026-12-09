import 'reflect-metadata';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import mongoose, { Connection } from 'mongoose';
import { navReducer, emptyNav, canBack, current, type NavState } from '@small-web/shared';
import { Person, PersonSchema, SiteDoc, SiteSchema, VisitDoc, VisitSchema, NavStateDoc, NavStateSchema } from '../schemas';
import { preparePage } from '../publish';

const dir = resolve(__dirname, '../../seed');
const read = <T>(f: string): T => JSON.parse(readFileSync(resolve(dir, f), 'utf-8'));

/** Deterministic PRNG so the same command always yields the same history. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V = { address: string; via: string; found: boolean; at: Date };
interface SiteSeed { address: string; title: string; author: string; html: string }
interface VisitsSeed {
  baseTime: string; durationMinutes: number; seed: number;
  walks: { person: string; visits: number; seed: number; start: string }[];
  scripted: { person: string; steps: [string, string][] }[];
}

function build(visits: VisitsSeed, graph: Map<string, string[]>, live: Set<string>) {
  const base = +new Date(visits.baseTime);
  const span = visits.durationMinutes * 60_000;
  const liveList = [...live].sort();
  const out = new Map<string, { visits: V[]; nav: NavState }>();

  const stamp = (i: number, n: number, rnd: () => number, offset = 0, len = span) =>
    new Date(base + offset + Math.floor((i * len) / n) + Math.floor(rnd() * (len / n) * 0.8));

  for (const w of visits.walks) {
    const rnd = mulberry32(visits.seed + w.seed);
    let nav = navReducer(emptyNav, { type: 'navigate', address: w.start });
    const vs: V[] = [{ address: w.start, via: 'typed', found: live.has(w.start), at: stamp(0, w.visits, rnd) }];
    for (let i = 1; i < w.visits; i++) {
      const cur = current(nav)!.address;
      const outs = graph.get(cur) ?? [];
      const r = rnd();
      let address: string; let via: string;
      if (outs.length === 0 || (r < 0.15 && canBack(nav))) {
        if (canBack(nav)) { nav = navReducer(nav, { type: 'back' }); address = current(nav)!.address; via = 'back'; }
        else { address = liveList[Math.floor(rnd() * liveList.length)]; via = 'typed'; nav = navReducer(nav, { type: 'navigate', address }); }
      } else if (r < 0.25) {
        address = liveList[Math.floor(rnd() * liveList.length)]; via = 'typed';
        nav = navReducer(nav, { type: 'navigate', address });
      } else {
        address = outs[Math.floor(rnd() * outs.length)]; via = 'link';
        nav = navReducer(nav, { type: 'navigate', address });
      }
      vs.push({ address, via, found: live.has(address), at: stamp(i, w.visits, rnd) });
    }
    out.set(w.person, { visits: vs, nav });
  }

  for (const s of visits.scripted) {
    const rnd = mulberry32(visits.seed + 100 + s.person.length);
    let nav = emptyNav;
    const vs: V[] = s.steps.map(([address, via], i) => {
      nav = navReducer(nav, { type: 'navigate', address });
      return { address, via, found: live.has(address), at: stamp(i, s.steps.length, rnd, 15 * 60_000, 40 * 60_000) };
    });
    out.set(s.person, { visits: vs, nav });
  }
  return out;
}

export async function runSeed(conn: Connection) {
  const People = conn.model(Person.name, PersonSchema);
  const Sites = conn.model(SiteDoc.name, SiteSchema);
  const Visits = conn.model(VisitDoc.name, VisitSchema);
  const Navs = conn.model(NavStateDoc.name, NavStateSchema);
  await Promise.all([People.init(), Sites.init(), Visits.init(), Navs.init()]);

  const people = read<{ name: string; role: string }[]>('people.json');
  const sites = read<SiteSeed[]>('sites.json');
  const visitsSeed = read<VisitsSeed>('visits.json');
  const created = new Date(visitsSeed.baseTime);

  const ids = new Map<string, mongoose.Types.ObjectId>();
  for (const p of people) {
    const d = await People.findOneAndUpdate({ name: p.name }, { $set: { role: p.role } }, { upsert: true, new: true });
    ids.set(p.name, d._id);
  }

  const graph = new Map<string, string[]>();
  for (const s of sites) {
    const page = preparePage(s.html);
    graph.set(s.address, page.links);
    await Sites.updateOne(
      { address: s.address, version: 1 },
      { $set: { title: s.title, html: page.html, text: page.text, links: page.links, authorId: ids.get(s.author)!, createdAt: created } },
      { upsert: true },
    );
  }
  const live = new Set(sites.map((s) => s.address));

  const built = build(visitsSeed, graph, live);
  // Only seeded visits are replaced; visits made by real use afterwards survive a re-seed.
  await Visits.deleteMany({ seed: true });
  const rows: any[] = [];
  for (const [name, { visits }] of [...built].sort(([a], [b]) => a.localeCompare(b))) {
    for (const v of visits) rows.push({ personId: ids.get(name)!, ...v, seed: true });
  }
  await Visits.insertMany(rows);
  // A person's opening position is only written once, so a re-seed never clobbers where they really are.
  for (const [name, { nav }] of built) {
    await Navs.updateOne({ personId: ids.get(name)! }, { $setOnInsert: { entries: nav.entries, index: nav.index } }, { upsert: true });
  }
  return { people: people.length, sites: sites.length, visits: rows.length };
}

if (require.main === module) {
  (async () => {
    const uri = process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/smallweb';
    const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 }).asPromise();
    console.log('seeded', await runSeed(conn));
    await conn.close();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
