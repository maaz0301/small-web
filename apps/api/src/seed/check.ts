import 'reflect-metadata';
import { createHash } from 'crypto';
import mongoose, { Connection } from 'mongoose';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { runSeed } from './seed';

// The structural rules apply to the seeded web only, so sites published later (real use) cannot fail the check.
const SEEDED = new Set((JSON.parse(readFileSync(resolve(__dirname, '../../seed/sites.json'), 'utf-8')) as { address: string }[]).map((s) => s.address));

async function snapshot(conn: Connection) {
  const db = conn.db!;
  const people = await db.collection('people').find().toArray();
  const name = new Map(people.map((p) => [String(p._id), p.name as string]));
  const sites = (await db.collection('sites').find().toArray()).map((s) => ({
    address: s.address, version: s.version, title: s.title, html: s.html, text: s.text, links: s.links,
    author: name.get(String(s.authorId)), createdAt: s.createdAt,
  })).sort((a, b) => a.address.localeCompare(b.address) || a.version - b.version);
  const visits = (await db.collection('visits').find({ seed: true }).toArray()).map((v) => ({
    p: name.get(String(v.personId)), a: v.address, at: v.at, via: v.via, found: v.found,
  })).sort((a, b) => (a.p! + a.at.toISOString() + a.a).localeCompare(b.p! + b.at.toISOString() + b.a));
  const navs = (await db.collection('navstates').find().toArray()).map((n) => ({ p: name.get(String(n.personId)), e: n.entries, i: n.index }))
    .sort((a, b) => a.p!.localeCompare(b.p!));
  const ppl = people.map((p) => ({ name: p.name, role: p.role })).sort((a, b) => a.name.localeCompare(b.name));
  const hash = createHash('sha256').update(JSON.stringify({ ppl, sites, visits, navs })).digest('hex');
  return { counts: { people: ppl.length, sites: sites.length, visits: visits.length, navstates: navs.length }, hash, sites, visits };
}

(async () => {
  const uri = process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/smallweb';
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 }).asPromise();
  const problems: string[] = [];
  const ok = (cond: boolean, msg: string) => { if (!cond) problems.push(msg); };

  await runSeed(conn); const a = await snapshot(conn);
  await runSeed(conn); const b = await snapshot(conn);
  ok(a.hash === b.hash, 'seeding twice changed the data (hash differs)');
  ok(JSON.stringify(a.counts) === JSON.stringify(b.counts), 'seeding twice changed the counts');

  const seeded = a.sites.filter((s) => SEEDED.has(s.address) && s.version === 1);
  const live = new Set(seeded.map((s) => s.address));
  const dead = new Set(seeded.flatMap((s) => s.links as string[]).filter((l: string) => !live.has(l)));
  const deadVisits = a.visits.filter((v) => !v.found).length;
  const mutual = seeded.flatMap((s) => s.links.filter((l: string) => seeded.find((t) => t.address === l)?.links.includes(s.address)).map((l: string) => [s.address, l].sort().join('~')));
  const mutualPairs = new Set(mutual).size;
  // BFS from tidepool.zz
  const dist = new Map([['tidepool.zz', 0]]); const q = ['tidepool.zz'];
  while (q.length) { const c = q.shift()!; for (const l of seeded.find((s) => s.address === c)?.links ?? []) if (live.has(l) && !dist.has(l)) { dist.set(l, dist.get(c)! + 1); q.push(l); } }
  const maxHops = Math.max(...dist.values());
  const bilal = new Set(a.visits.filter((v) => v.p === 'Bilal' && v.found).map((v) => v.a));
  const perPerson: Record<string, number> = {};
  for (const v of a.visits) perPerson[v.p!] = (perPerson[v.p!] ?? 0) + 1;

  ok(seeded.length === 10, `expected 10 seeded sites, found ${seeded.length}`);
  ok(dead.size >= 4, `need >= 4 dead link targets, have ${dead.size}`);
  ok(mutualPairs >= 2, `need >= 2 mutually linked pairs, have ${mutualPairs}`);
  ok(dist.size === 10 && maxHops <= 4, `every site must be within 4 hops of tidepool.zz (reached ${dist.size}, max ${maxHops})`);
  ok(bilal.size >= 9, `Bilal should have visited nearly every site, visited ${bilal.size}/10`);
  ok(deadVisits >= 6, `need >= 6 found:false visits, have ${deadVisits}`);
  ok(seeded.every((s) => s.links.length >= 3), 'every seeded site needs >= 3 links');

  console.log('counts      ', a.counts, `(seeded sites: ${seeded.length}, published since: ${a.counts.sites - seeded.length})`);
  console.log('dead links  ', [...dead].sort().join(', '), `(${dead.size})`);
  console.log('dead visits ', deadVisits, '| mutual pairs', mutualPairs, '| max hops from tidepool.zz', maxHops);
  console.log('visits each ', perPerson, '| Bilal sites', bilal.size);
  console.log('data hash   ', a.hash.slice(0, 16), a.hash === b.hash ? '(identical after 2nd run)' : '(CHANGED)');
  await conn.close();
  if (problems.length) { console.error('\nFAILED:\n - ' + problems.join('\n - ')); process.exit(1); }
  console.log('\nseed:check OK');
})().catch((e) => { console.error(e.message); process.exit(1); });
