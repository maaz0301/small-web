# The Small Web: what was built and why

A small web of one-page sites stored in MongoDB, plus a browser (address bar, links, back,
forward, history, search, publish) that runs in a normal browser tab.

## Architecture

| Part | Folder | Tech | Role |
|---|---|---|---|
| Frontend | `apps/web` | Next.js 15, React 19 | The browser UI. It has **no** API routes of its own. |
| Backend | `apps/api` | **NestJS 10** on Express, port 4000, prefix `/api` | All reads and writes, sanitising, search |
| Database | (Docker or local) | **MongoDB 7** through Mongoose (`@nestjs/mongoose`) | Sites, people, visits, back/forward state |
| Shared | `packages/shared` | Plain TypeScript | Address rules and the back/forward engine, used by both sides |

**The backend is not in Next.js.** It is a separate NestJS server, as the brief's stack asks
(Next.js + NestJS + MongoDB). Next.js only renders the UI and calls the NestJS API.

**Yes, MongoDB is used.** `npm run mongo -w apps/api` starts a real `mongod` on :27017 with no Docker
needed and keeps its data in `.mongo-data/`. `docker compose up -d` also works if you have Docker.

## Data model (MongoDB collections)

| Collection | What it holds |
|---|---|
| `people` | Names you can browse or publish as (no accounts or passwords) |
| `sites` | One document per **version** of a page: address, title, cleaned HTML, plain text, outgoing links, author, version. An edit adds a new version, and reads take the highest one. |
| `visits` | One fact per visit: person, address, time, how they got there (`typed`, `link`, `back`, `forward`, `history`, `search`) and whether the page existed. The History panel is built from these. |
| `navstates` | Each person's back/forward stack: entries (address, scroll position, search query) and the current position |

Indexes: a unique index on `{address, version}`, a weighted text index on `{title ×5, text ×1}` for
search, and `{personId, at}` on visits.

The page states in the brief (typed, loading, shown, in history, nowhere) are worked out from
this data instead of being stored. "Nowhere" is a visit with `found: false`.

## How each requirement is met

| Requirement | How |
|---|---|
| **Address bar** | `parseAddress` in `packages/shared/src/address.ts` is the only place an address is normalised. `TIDEPOOL`, `zz://tidepool.zz/` and `tidepool` all become `tidepool.zz`. |
| **Links** | One click handler in `SitePane.tsx` catches every `<a>` and sends it through the same address code. A link to an address that doesn't exist opens the "Nowhere" page and is recorded. |
| **Back and forward** | `navReducer` in `packages/shared/src/history.ts` is one pure function with 26 unit tests. Going to a new page from the middle of the stack drops the entries after it, which is how Forward is lost. The stack is saved per person on the server (`PUT /api/people/:id/nav`), so it also survives a page reload. |
| **Restore on return** | Each entry keeps its scroll position (and its search query for search pages), so going back puts you where you left off. Going back to search results runs the same query again. |
| **History** | `GET /api/people/:id/visits`, newest first, one person at a time, scrollable. Clicking an entry goes there. |
| **Search** | MongoDB `$text` search over page text and titles, ranked by score, latest version only. It returns a short plain-text snippet around the match. |
| **Publish** | `POST /api/sites` with address, title and HTML. The HTML is cleaned, its text and links are extracted, and it is stored as a new version. `POST /api/sites/preview` shows it before you publish. |

## Containing HTML we did not write (two layers)

1. **Server: `apps/api/src/sanitize.ts`.** It only allows text-structure tags. It removes
   `<script>`, `on*` handlers, `javascript:`, media,
   images that are not a plain `http(s)` link, iframes, forms, `<meta>`, `<link>` and `<base>`. External links (`https:`, `javascript:`, `//host`) stay
   in the page as links but their target becomes `#blocked`, so they do nothing and show a notice. In `<style>` it removes `@import` and `url()`.
   It then adds a strict Content-Security-Policy (`default-src 'none'`, `script-src 'none'`, and so on)
   as the first thing in `<head>`.
2. **Browser: `apps/web/src/components/SitePane.tsx`.** The page is shown in
   `<iframe sandbox="allow-same-origin" srcdoc=…>`. Scripts, popups, forms and top-level navigation
   are all off. `allow-same-origin` is there only so our own code can catch link clicks and read the
   scroll position, and that is safe because no script can run inside the frame.

**What this costs authors:** no JavaScript, no uploaded or embedded images (only an `<img src="https://...">` link), no fonts or outside CSS (no `url()` either), no forms, and no working links to
real websites (they still show as links, but are inert). The one exception: a link written with the small web's own address, like `http://localhost:3000/lighthouse`, is turned into the relative address `lighthouse` (set `SMALL_WEB_ORIGINS` to change the origins). Scripts, `fetch` and API calls stay blocked. They keep headings, paragraphs, lists, tables, `details`/`summary` and inline `<style>`.

## Seed data

`npm run seed -w apps/api` loads data from `apps/api/seed/*.json`:
- 10 linked sites with real prose, plus 4 links to addresses that don't exist
  (`old-pier`, `fog-signal`, `lost-chart`, `drowned-lane`)
- 6 people. Amara, Chen and Farah each wrote several sites.
- 214 visits over about an hour, including repeat visits and long trails. Bilal has visited every site.

Seeding is **repeatable**: it replaces the data instead of adding to it, and history is generated
from a fixed random seed. `npm run seed:check -w apps/api` seeds twice and checks that the data
fingerprint is the same both times.

## Reusable frontend components

Repeated UI lives in small shared pieces under `apps/web/src`:

| File | Reused by |
|---|---|
| `components/ui/PanelHeader.tsx` (title and close button) | Modal (publish, customize, add person, picture) |
| `components/ui/Field.tsx` (label wrapping a control) | Publish dialog (4 fields) |
| `components/ui/PersonSelect.tsx` (name picker) | Top bar ("Browsing as"), publish dialog ("Publishing as") |
| `components/ui/Message.tsx` (error or muted text) | Browser, history, search results, publish dialog |
| `components/ui/IconButton.tsx` (button whose label is also its tooltip) | Back and Forward |
| `components/ui/SubmitInput.tsx` (one-field form) | Address bar, search box |
| `components/ui/Modal.tsx` (dialog with title bar, Escape to close) | Publish, Customize, Add a person |
| `components/ui/Segmented.tsx` (button group) | Customize, Add a person |
| `components/ui/Avatar.tsx` (initial badge) | Profile menu |
| `components/ui/Icon.tsx` (stroke icons) | Toolbar, menus, tab strip |
| `components/ui/Logo.tsx` (app mark) | Site icon fallback |
| `components/ui/SiteIcon.tsx` (emoji or app mark) | Tabs, start page, search results, history |
| `components/ui/IconPicker.tsx` (emoji list and input) | Publish dialog |
| `components/ui/Menu.tsx` (dropdown, items, divider) | Profile menu, three-dot menu |
| `hooks/useScrollRegistration.ts` | Site pane and search results (report scroll position before leaving) |
| `hooks/useDebounced.ts` | Search results scroll reporting |

## Adding people and customizing the look

- **Add a person:** the `+` button next to the name picker opens a dialog (name, and whether they can browse, publish or both).
  It calls `POST /api/people`. Names are unique ignoring case. Each new person starts with an empty history and their own
  back/forward trail. There are still no accounts or passwords: a person is only a name.
- **Customize:** the gear button opens a panel with a theme (light, dark, sepia), an accent colour, an interface size and a
  page text size. It is saved in this browser (`localStorage`) and applied through CSS variables (`hooks/useSettings.ts`).
  Page text size zooms only the published page inside its sandbox. Reset puts everything back to the defaults.
- **Start page:** with nothing open yet, the browser shows a grid of every site on the small web.
- **Validation fix:** each request body now names its DTO class explicitly (`valid(...)` in `apps/api/src/app.ts`). Before that,
  `npm run dev` (tsx) did not emit the type metadata Nest needs, so bad bodies reached the database and returned a 500
  instead of a 400. The tests did not show it because they use a different compiler.

## Chrome-style layout

The window follows the familiar browser layout: a grey frame with a tab strip, a toolbar with Back, Forward and Reload, one rounded bar for both addresses and search, a
profile avatar menu (switch person, add a person) and a three-dot menu (New tab, Publish a site, History, Customize, Add a person).
Shortcuts: `Alt+Left` and `Alt+Right` for back and forward, `F5` or `Ctrl+R` to reload, `Ctrl+L` to focus the address bar.
Reload fetches the current page again without adding a visit or a new back/forward entry, and keeps the scroll position.

## Tabs and icon

- **Tabs (beyond the brief, added on request):** the `+` in the tab strip or "New tab" in the three-dot menu opens another tab.
  Each tab has its own back/forward trail and scroll positions. Switching, opening and closing tabs are not visits. Closing the
  last tab leaves one blank tab. Middle-click closes a tab. Up to 12 tabs. Tabs are saved per person on the server
  (`GET` and `PUT /api/people/:id/tabs`), so they come back after a reload. Older data (one trail, no tabs) loads as a single tab.
- **Icon:** `apps/web/src/app/icon.svg` is the favicon (three linked pages). The same mark (`components/ui/Logo.tsx`, follows the
  accent colour) shows on each tab.

## What is saved

Saved in MongoDB (the `.mongo-data` folder, or the Docker volume): people (and their pictures), every published site (with its icon) and its versions, every visit
(history), and each person's tabs with their back/forward trails. These stay across restarts as long as that folder is kept.
Saved in this browser only: the look (theme, accent, sizes) and who was last browsing. `.mongo-data` is not in git, and
`npm run seed` replaces only the seeded visits: people and sites you added stay.

## Profile pictures (beyond the brief, added on request)

Profile menu, then "Change picture…". The picture is cropped to a centred square and shrunk to 128 px in the browser (`lib/image.ts`),
then stored with the person (`PUT` and `DELETE /api/people/:id/avatar`). The server accepts only png, jpeg or webp and checks the
file signature (not just the label), so SVG and anything that could carry script is refused. It must be under 60,000 characters.
Pictures show on the toolbar avatar and in the person list. Published pages can show an image only as a link (see below).

## One bar for addresses and search

There is a single bar (`submitOmnibox` in `Browser.tsx`):
- An explicit address (`tidepool.zz`, `zz://tidepool.zz`) always goes there. If nothing lives at it, you get the Nowhere page and the visit is recorded as a dead address.
- A bare single word (`tidepool`, `TIDEPOOL`) goes to that site if it exists, otherwise it becomes a search.
- Anything with spaces, or anything that is not a valid address (`example.com`), is a search. One character shows "Type at least 2 characters".
- On a search page the bar shows the search words, and Back returns to the same results.
One side effect: a bare word that is not a site, such as `old-pier`, now searches instead of showing Nowhere. Type `old-pier.zz` to reach the dead address.

## Site icons (beyond the brief, added on request)

When publishing, an author can pick an emoji for the site (a short list, or type or paste any emoji). It shows on the tab, on the
start page, in search results and in history; sites without one show the app mark. It is an emoji (text), not an image, so the
"no images or assets" rule still holds. The server accepts one or two emoji only (`cleanIcon` in `apps/api/src/app.ts`) and refuses
anything else with a 400. Publishing a new version without choosing an icon keeps the old one; choosing "none" removes it.

## History opens in a tab

History is a page in its own tab (like Chrome's history page), not a side panel. It is an entry (`history:`) in that tab's trail, so
Back and Forward work through it, and its scroll position is restored. It lists the current person's visits newest first, grouped by
day, with the time, the site's icon, the address, and how they got there. Dead addresses are marked. Clicking a row opens that page in
the same tab, and Back returns to the list. Choosing History again switches to the tab that already shows it. Opening the page is not
itself a visit. It loads more as you scroll.

## Images in pages (by link)

A page can show a picture with `<img src="https://...">`. Nothing is uploaded or hosted: the browser fetches the image from the
link. The server keeps `src`, `alt`, `width` and `height`, and only when `src` is a plain `http(s)` link. `data:`, relative,
`//host`, `javascript:` and `blob:` sources are dropped (the `alt` text stays). It also forces `loading="lazy"` and
`referrerpolicy="no-referrer"`, and the page policy allows `img-src https: http:` only. CSS `url()` is still removed, so
backgrounds cannot load anything.

**What this costs:** the reader's browser contacts the image's host (that host sees the reader's IP address), and a page's
look depends on someone else's server staying up. This deliberately goes against the brief's "no images or assets to host" and
"no real network"; say so in the walkthrough.

## Extras beyond the brief

- **Back/forward saved on the server per person**, so it survives a reload or a switch between people
- **Versioned edits**: publishing to an existing address adds a version and keeps the old ones
- **Preview before publish**, using the same sanitiser as the real publish
- **Warning when a link is blocked** (for example `https://…`) instead of doing nothing silently
- **A 200 KB HTML limit** and input checks on every endpoint (`class-validator`)
- **`seed:check`**, which proves the seed is repeatable and reports dead links, visit counts and link depth
- **59 automated tests**: 26 for the back/forward engine, 26 for the sanitiser and 7 for the API against an in-memory MongoDB
- **Runs without Docker** through `npm run mongo -w apps/api` (the default in the commands)

## Left out on purpose

Following the brief's scope: no login or accounts, no bookmarks or downloads (tabs, profile pictures and images-by-link are deliberate exceptions). Also left
out: protection against two people editing the same page at once (the last edit wins), server-side
rendering of site pages, and paging through search results.

## Portfolio page

`portfolio/index.html` is a standalone, self-contained showcase page for this project (no build step). Open the file in a browser to view it.

## Assessment checklist

Every item from the brief and the implementation spec, with where it lives. Last updated after the inert-links change.

| Item | Status | Where |
|---|---|---|
| **Browse**: type an address or follow a link | Done | `packages/shared/src/address.ts`, `Browser.tsx`, `SitePane.tsx` |
| **Retrace**: back, forward, history you can scroll and jump into | Done | `packages/shared/src/history.ts`, `HistoryPage.tsx` |
| **Search** across the whole web by page text | Done | `GET /api/search` in `apps/api/src/app.ts` (MongoDB text index) |
| **Publish**: an address plus your own HTML | Done | `PublishDialog.tsx`, `POST /api/sites` |
| Address bar | Done | `SubmitInput.tsx` in `Browser.tsx` |
| Links, including broken ones ("Nowhere" page) | Done | `SitePane.tsx`, `Browser.tsx` |
| Back and forward, and forward is lost after a new visit | Done | `navReducer`, 26 unit tests |
| Restore on return (scroll position, search results) | Done | `scrollY` in each entry, `SearchResults.tsx` |
| History per person, scrollable, jumpable | Done | `GET /api/people/:id/visits` |
| Containing HTML we did not write | Done | `apps/api/src/sanitize.ts` and the sandboxed iframe in `SitePane.tsx` |
| External links (`https:`, `javascript:`, `//host`) | Done: kept as links, made inert (`#blocked`) | `inertExternalHref` in `sanitize.ts`, test in `sanitize.test.ts` |
| Hostile page (script, `onerror`, `javascript:`, iframe, meta refresh, base) renders with all of it gone | Done | `sanitize.test.ts`, `api.test.ts` |
| Publishing to an existing address makes version 2, and the old history still opens | Done | `api.test.ts` |
| A person's back/forward stack survives a reload and is separate per person | Done | `navstates`, `PUT /api/people/:id/nav` |
| Seed command, about 10 linked sites, dead links | Done | `npm run seed -w apps/api`, 10 sites, 4 dead links |
| A handful of people, authors with several sites | Done | 6 people, Amara 4, Chen 3, Farah 3 sites |
| About an hour of history, repeat visits, long trails, one person who has been nearly everywhere | Done | 214 visits, Bilal visited all 10 sites |
| Seeding twice does not double the web, and the data is the same each time | Done | `npm run seed:check -w apps/api` |
| Git repository with real commit history | Done | 56 small commits on `main` (the older history is in the local branch `backup/before-split`) |
| Commands to run both sides and the seed | Done | README.md, this file (one command per block, no Docker needed) |
| Reusable frontend components | Done | `apps/web/src/components/ui/`, `apps/web/src/hooks/` |
| Project portfolio page | Done | `portfolio/index.html` |
| 59 automated tests pass (26 history, 26 sanitiser, 7 API) and typecheck is clean | Done | `npm test`, `npm run typecheck` |
| **Narrated 4 to 5 minute screen recording** | **Not done: you record it** | See below |

Points to cover in the recording: a trail four pages deep, back and forward across it, a search and a
return to its results, a publish, and an address that leads nowhere. While you do it, explain the model
(`sites`, `visits`, `navstates`), how back and forward are made to hold (one pure reducer, saved per
person), how the HTML is contained (server cleaning plus a sandboxed iframe), and what was left out
(see "Left out on purpose").

Small differences from the spec, all within the brief: Amara, Chen and Farah own 4, 3 and 3 sites instead of 3, 2 and 2,
and no lint config was added.

## Commands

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
