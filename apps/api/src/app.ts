import 'reflect-metadata';
import { Module, Controller, Get, Post, Put, Delete, Param, Query, Body, HttpCode, NotFoundException,
  BadRequestException, ConflictException, ForbiddenException, PayloadTooLargeException, Injectable, ValidationPipe } from '@nestjs/common';
import { MongooseModule, InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { IsString, IsIn, IsBoolean, IsArray, IsInt, IsNotEmpty, MaxLength, ArrayMaxSize, ArrayMinSize, ValidateNested, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { parseAddress, VIAS } from '@small-web/shared';
import { Person, PersonSchema, SiteDoc, SiteSchema, VisitDoc, VisitSchema, NavStateDoc, NavStateSchema } from './schemas';
import { preparePage } from './publish';
import { renderDocument } from './sanitize';

export const MAX_HTML_BYTES = 200 * 1024;

function oid(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) throw new NotFoundException({ error: 'unknown person' });
  return new Types.ObjectId(id);
}

/**
 * Names the DTO class explicitly. Nest normally reads it from emitted type metadata, which tsx (used by
 * `npm run dev`) does not emit, so without this a bad body would reach the database instead of getting a 400.
 */
const valid = (expectedType: new () => object) => new ValidationPipe({ whitelist: true, transform: true, expectedType });

// ---------- DTOs ----------
class PublishDto {
  @IsString() personId: string;
  @IsString() @IsNotEmpty() address: string;
  @IsString() @MaxLength(120) title: string;
  @IsString() html: string;
  /** omitted = keep the previous version's icon, '' = remove it */
  @IsOptional() @IsString() @MaxLength(16) icon?: string;
}
class PreviewDto { @IsString() html: string; }
/** A site icon is one or two emoji (a flag counts as one). Returns the cleaned icon, '' for none, or null if it is not an emoji. */
export function cleanIcon(raw: string): string | null {
  const t = raw.trim();
  if (!t) return '';
  const parts = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(t)].map((s) => s.segment);
  const ok = parts.length <= 2 && parts.every((g) => /^\p{Extended_Pictographic}/u.test(g) || /^\p{Regional_Indicator}{2}$/u.test(g));
  return ok ? t : null;
}
export const MAX_AVATAR_CHARS = 60_000;
class AvatarDto { @IsString() @MaxLength(MAX_AVATAR_CHARS) image: string; }
/** Accept only real png/jpeg/webp data (checked by file signature), never svg or anything that can carry script. */
function validAvatar(image: string): boolean {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
  if (!m) return false;
  const b = Buffer.from(m[2], 'base64');
  if (m[1] === 'png') return b.length > 8 && b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (m[1] === 'jpeg') return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
}
class PersonDto {
  @IsString() @IsNotEmpty() @MaxLength(30) name: string;
  @IsIn(['browser', 'publisher', 'both']) role: string;
}
class VisitDto {
  @IsString() @IsNotEmpty() address: string;
  @IsIn(VIAS) via: string;
  @IsBoolean() found: boolean;
}
class EntryDto {
  @IsString() address: string;
  @IsInt() @Min(0) scrollY: number;
  @IsOptional() @IsString() searchQuery?: string;
}
class NavDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => EntryDto) entries: EntryDto[];
  @IsInt() index: number;
}
export const MAX_TABS = 12;
class TabDto {
  @IsString() @IsNotEmpty() @MaxLength(40) id: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => EntryDto) entries: EntryDto[];
  @IsInt() index: number;
}
class TabsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_TABS) @ValidateNested({ each: true }) @Type(() => TabDto) tabs: TabDto[];
  @IsString() active: string;
}
/** A trail is valid when index points at an entry, or is -1 for an empty trail. */
const badIndex = (entries: unknown[], index: number) => index < -1 || (entries.length === 0 ? index !== -1 : index >= entries.length);
const cleanEntries = (es: EntryDto[]) => es.map((e) => ({ address: e.address, scrollY: e.scrollY, ...(e.searchQuery !== undefined && { searchQuery: e.searchQuery }) }));

// ---------- Controllers ----------
@Controller()
class ApiController {
  constructor(
    @InjectModel(Person.name) private people: Model<Person>,
    @InjectModel(SiteDoc.name) private sites: Model<SiteDoc>,
    @InjectModel(VisitDoc.name) private visits: Model<VisitDoc>,
    @InjectModel(NavStateDoc.name) private navs: Model<NavStateDoc>,
  ) {}

  private async latest(address: string) {
    return this.sites.findOne({ address }).sort({ version: -1 }).lean();
  }
  private async person(id: string) {
    const p = await this.people.findById(oid(id)).lean();
    if (!p) throw new NotFoundException({ error: 'unknown person' });
    return p;
  }

  @Get('people')
  async listPeople() {
    const all = await this.people.find().sort({ name: 1 }).lean();
    return all.map((p) => ({ id: String(p._id), name: p.name, role: p.role, ...(p.avatar && { avatar: p.avatar }) }));
  }

  @Put('people/:id/avatar')
  @HttpCode(204)
  async setAvatar(@Param('id') id: string, @Body(valid(AvatarDto)) b: AvatarDto) {
    await this.person(id);
    if (!validAvatar(b.image)) throw new BadRequestException({ error: 'Pictures must be png, jpeg or webp.' });
    await this.people.updateOne({ _id: oid(id) }, { $set: { avatar: b.image } });
  }

  @Delete('people/:id/avatar')
  @HttpCode(204)
  async clearAvatar(@Param('id') id: string) {
    await this.person(id);
    await this.people.updateOne({ _id: oid(id) }, { $unset: { avatar: 1 } });
  }

  /** There are no accounts: adding a person just adds a name to pick from. Names are unique (case-insensitive). */
  @Post('people')
  async addPerson(@Body(valid(PersonDto)) b: PersonDto) {
    const name = b.name.trim().split(/\s+/).join(' ');
    if (!name) throw new BadRequestException({ error: 'Type a name.' });
    const taken = await this.people.findOne({ name }).collation({ locale: 'en', strength: 2 }).lean();
    if (taken) throw new ConflictException({ error: `"${taken.name}" already exists.` });
    const p = await this.people.create({ name, role: b.role });
    return { id: String(p._id), name: p.name, role: p.role };
  }

  @Get('sites/:address')
  async getSite(@Param('address') raw: string) {
    const a = parseAddress(raw);
    if (!a.ok) throw new NotFoundException({ error: 'nowhere', address: raw });
    const s = await this.latest(a.address);
    if (!s) throw new NotFoundException({ error: 'nowhere', address: a.address });
    const author = await this.people.findById(s.authorId).lean();
    return { address: s.address, title: s.title, html: renderDocument(s.html), authorName: author?.name ?? 'unknown', version: s.version, ...(s.icon && { icon: s.icon }) };
  }

  @Get('sites')
  async sitesBy(@Query('authorId') authorId?: string) {
    const match = authorId ? { authorId: oid(authorId) } : {};
    const rows = await this.sites.aggregate([
      { $match: match }, { $sort: { version: -1 } },
      { $group: { _id: '$address', title: { $first: '$title' }, version: { $first: '$version' }, icon: { $first: '$icon' } } },
      { $sort: { _id: 1 } },
    ]);
    return rows.map((r) => ({ address: r._id, title: r.title, version: r.version, ...(r.icon && { icon: r.icon }) }));
  }

  @Post('sites/preview')
  @HttpCode(200)
  preview(@Body(valid(PreviewDto)) b: PreviewDto) {
    if (Buffer.byteLength(b.html) > MAX_HTML_BYTES) throw new PayloadTooLargeException({ error: 'html over 200 KB' });
    return { html: renderDocument(preparePage(b.html).html) };
  }

  @Post('sites')
  async publish(@Body(valid(PublishDto)) b: PublishDto) {
    const a = parseAddress(b.address);
    if (!a.ok) throw new BadRequestException({ error: a.error });
    if (!b.html.trim()) throw new BadRequestException({ error: 'html is empty' });
    if (Buffer.byteLength(b.html) > MAX_HTML_BYTES) throw new PayloadTooLargeException({ error: 'html over 200 KB' });
    const icon = b.icon === undefined ? undefined : cleanIcon(b.icon);
    if (icon === null) throw new BadRequestException({ error: 'The icon must be an emoji, like 🌊.' });
    const p = await this.person(b.personId);
    if (p.role === 'browser') throw new ForbiddenException({ error: `${p.name} is not a publisher` });
    const page = preparePage(b.html);
    if (!page.text) throw new BadRequestException({ error: 'page has no visible text after sanitising' });
    // Edits add a version; reads take the highest. (No optimistic concurrency: deliberately out of scope.)
    for (let attempt = 0; attempt < 3; attempt++) {
      const prev = await this.latest(a.address);
      const keep = icon === undefined ? prev?.icon : icon || undefined;
      try {
        await this.sites.create({
          address: a.address, title: b.title.trim() || a.address, html: page.html, text: page.text,
          links: page.links, ...(keep && { icon: keep }), authorId: p._id, version: (prev?.version ?? 0) + 1, createdAt: new Date(),
        });
        return { address: a.address, version: (prev?.version ?? 0) + 1 };
      } catch (e: any) {
        if (e?.code !== 11000) throw e; // lost a race on {address, version}: retry
      }
    }
    throw new BadRequestException({ error: 'could not publish, try again' });
  }

  @Get('search')
  async search(@Query('q') q = '', @Query('limit') limit = '20') {
    const query = q.trim();
    if (query.length < 2) return [];
    const lim = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 50);
    const hits = await this.sites
      .find({ $text: { $search: query } }, { score: { $meta: 'textScore' }, address: 1, title: 1, text: 1, version: 1, icon: 1 })
      .sort({ score: { $meta: 'textScore' } }).limit(200).lean();
    const addrs = [...new Set(hits.map((h) => h.address))];
    const maxes = await this.sites.aggregate([{ $match: { address: { $in: addrs } } }, { $group: { _id: '$address', v: { $max: '$version' } } }]);
    const latest = new Map(maxes.map((m) => [m._id as string, m.v as number]));
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return hits.filter((h) => latest.get(h.address) === h.version).slice(0, lim).map((h) => ({
      address: h.address, title: h.title, snippet: snippet(h.text, terms), score: (h as any).score as number, ...(h.icon && { icon: h.icon }),
    }));
  }

  @Get('people/:id/nav')
  async getNav(@Param('id') id: string) {
    await this.person(id);
    const n = await this.navs.findOne({ personId: oid(id) }).lean();
    return n ? { entries: n.entries, index: n.index } : { entries: [], index: -1 };
  }

  @Put('people/:id/nav')
  @HttpCode(204)
  async putNav(@Param('id') id: string, @Body(valid(NavDto)) b: NavDto) {
    await this.person(id);
    if (badIndex(b.entries, b.index)) throw new BadRequestException({ error: 'index out of range' });
    await this.navs.updateOne({ personId: oid(id) }, { $set: { entries: cleanEntries(b.entries), index: b.index } }, { upsert: true });
  }

  /** Open tabs for a person. Older data (one trail, no tabs) comes back as a single tab. */
  @Get('people/:id/tabs')
  async getTabs(@Param('id') id: string) {
    await this.person(id);
    const n = await this.navs.findOne({ personId: oid(id) }).lean();
    if (n?.tabs?.length) return { tabs: n.tabs, active: n.tabs.some((t) => t.id === n.active) ? n.active : n.tabs[0].id };
    return { tabs: [{ id: 't1', entries: n?.entries ?? [], index: n?.index ?? -1 }], active: 't1' };
  }

  @Put('people/:id/tabs')
  @HttpCode(204)
  async putTabs(@Param('id') id: string, @Body(valid(TabsDto)) b: TabsDto) {
    await this.person(id);
    if (new Set(b.tabs.map((t) => t.id)).size !== b.tabs.length) throw new BadRequestException({ error: 'duplicate tab id' });
    const act = b.tabs.find((t) => t.id === b.active);
    if (!act) throw new BadRequestException({ error: 'active tab is not one of the tabs' });
    if (b.tabs.some((t) => badIndex(t.entries, t.index))) throw new BadRequestException({ error: 'index out of range' });
    const tabs = b.tabs.map((t) => ({ id: t.id, entries: cleanEntries(t.entries), index: t.index }));
    // entries/index mirror the active tab so the older /nav endpoints still describe where the person is.
    await this.navs.updateOne({ personId: oid(id) }, { $set: { tabs, active: b.active, entries: cleanEntries(act.entries), index: act.index } }, { upsert: true });
  }

  @Post('people/:id/visits')
  @HttpCode(201)
  async addVisit(@Param('id') id: string, @Body(valid(VisitDto)) b: VisitDto) {
    await this.person(id);
    await this.visits.create({ personId: oid(id), address: b.address, via: b.via, found: b.found, at: new Date(), seed: false });
  }

  @Get('people/:id/visits')
  async history(@Param('id') id: string, @Query('before') before?: string, @Query('limit') limit = '50') {
    await this.person(id);
    const lim = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const filter: any = { personId: oid(id) };
    if (before) {
      const d = new Date(before);
      if (isNaN(+d)) throw new BadRequestException({ error: 'bad cursor' });
      filter.at = { $lt: d };
    }
    const rows = await this.visits.find(filter).sort({ at: -1, _id: -1 }).limit(lim + 1).lean();
    const page = rows.slice(0, lim);
    return {
      items: page.map((v) => ({ address: v.address, at: v.at.toISOString(), via: v.via, found: v.found })),
      nextBefore: rows.length > lim ? page[page.length - 1].at.toISOString() : null,
    };
  }
}

/** ~160 chars around the first match. Returned as plain text; the client never renders it as HTML. */
export function snippet(text: string, terms: string[]): string {
  // Whole words only (a word may carry a suffix: night, nights), so "night" is not found inside "midnight".
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map(esc).join('|')})`, 'iu') : null;
  const at = re ? text.search(re) : -1;
  if (at < 0) return text.slice(0, 160);
  const start = Math.max(0, at - 60);
  return (start > 0 ? '…' : '') + text.slice(start, start + 160) + (start + 160 < text.length ? '…' : '');
}

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Person.name, schema: PersonSchema }, { name: SiteDoc.name, schema: SiteSchema },
      { name: VisitDoc.name, schema: VisitSchema }, { name: NavStateDoc.name, schema: NavStateSchema },
    ]),
  ],
  controllers: [ApiController],
})
class FeatureModule {}

export function appModule(uri: string) {
  @Module({ imports: [MongooseModule.forRoot(uri), FeatureModule] })
  class AppModule {}
  return AppModule;
}

export const validationPipe = () => new ValidationPipe({ whitelist: true, transform: true });

