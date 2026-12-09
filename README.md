# The Small Web

A mini web (10 one-page sites in MongoDB) and a browser to read it with.
Next.js + NestJS + MongoDB + TypeScript.

Run each command in its own terminal tab, in this order.

Install:

```bash
npm install
```

MongoDB on :27017, no Docker needed (leave it running):

```bash
npm run mongo -w apps/api
```

Load the small web (safe to run twice):

```bash
npm run seed -w apps/api
```

API on :4000:

```bash
npm run dev -w apps/api
```

Web on :3000, then open http://localhost:3000:

```bash
npm run dev -w apps/web
```

Run the tests:

```bash
npm test
```

Prove the seed is repeatable:

```bash
npm run seed:check -w apps/api
```

Prefer Docker? Run this instead of the `mongo` command:

```bash
docker compose up -d
```
