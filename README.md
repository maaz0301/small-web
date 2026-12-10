# The Small Web

A tiny web of one-page sites kept in MongoDB, and a browser to read it with:
address bar, links, **back and forward**, **history**, **search**, and **publish**.
Everything a page can contain is sanitised, because anyone can publish.

![The Small Web browser showing search results](docs/screenshot.jpg)

| | |
|---|---|
| **Web** | Next.js 15 (React 19), TypeScript, port 3000 |
| **API** | NestJS 10, TypeScript, port 4000 |
| **Data** | MongoDB (Mongoose), no Docker needed |
| **Shared** | `packages/shared`: the pure back/forward reducer, address parsing, types |

## Run it

You need Node.js 18.18 or newer. Run each command in its own terminal, in this order.

**1. Install**

```bash
npm install
```

**2. MongoDB** on :27017 (leave it running; data is kept in `.mongo-data`; the first start downloads a MongoDB binary, so it needs internet once)

```bash
npm run mongo -w apps/api
```

**3. Load the small web** (10 sites, 6 people, about 200 visits; safe to run twice)

```bash
npm run seed -w apps/api
```

**4. API** on :4000

```bash
npm run dev -w apps/api
```

**5. Web** on :3000

```bash
npm run dev -w apps/web
```

Then open **http://localhost:3000**.

Prefer Docker for MongoDB? Run this instead of step 2:

```bash
docker compose up -d
```

## Check it

Unit and API tests (26 history, 45 API and sanitiser):

```bash
npm test
```

Type checking:

```bash
npm run typecheck
```

Prove the seed is repeatable (seeding twice gives identical data):

```bash
npm run seed:check -w apps/api
```

## Try it

- Type `tidepool` in the bar, then follow links four deep and use Back and Forward.
- Search for `lantern`: it is only in the text of two pages, not in any title.
- Follow the `old-pier` link on `tidepool.zz` to reach an address that leads nowhere.
- Browse as **Bilal** (has been almost everywhere), open **⋮ → History**, and click a row.
- **⋮ → Publish a site** as Amara, Chen or Farah. Readers (Bilal, Dana, Eli) cannot publish.

## Layout

```
apps/api         NestJS API, Mongoose models, sanitiser, seed (apps/api/seed/*.json)
apps/web         Next.js app: the browser, tabs, history page, publish dialog
packages/shared  Pure history reducer and address parsing (26 unit tests)
```

More detail (model, how the HTML is contained, what was left out) is in [NOTES.md](NOTES.md).
