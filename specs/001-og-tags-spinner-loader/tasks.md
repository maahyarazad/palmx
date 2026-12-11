---

description: "Task list for Link-Share Previews & Branded Loading Spinner"
---

# Tasks: Link-Share Previews & Branded Loading Spinner

**Input**: Design documents from `/specs/001-og-tags-spinner-loader/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: The spec does not ask for tests, but [plan.md](./plan.md) (Technical Context → Testing, research R10) designs a `node:test` suite and [quickstart.md](./quickstart.md) §1 runs it. Test tasks are therefore included and written before the code they cover. They are isolated, so dropping them means deleting the tasks marked "(test)", the `test` script (T002) and quickstart §1.

**Organization**: Grouped by user story. US1 (P1) and US2 (P2) are independent of each other; US3 (P3) verifies the fallback behaviour of US1's server wiring.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 = link previews, US2 = spinner, US3 = fallback for other addresses
- All paths are relative to the repository root `/Users/germanworldclub/Desktop/palmx-app`

## Path Conventions

Web app with two parts (see plan.md → Project Structure): Express server at the repo root (`server.js`, `services/`, `tests/`, `assets/`) and the Vite React client in `public/` (`public/src/`, `public/index.html`). Server code is CommonJS; client code is ESM.

## Critical gotchas (read before starting)

1. `express.static` answers `GET /` with `public/index.html` before any route handler (research R4). `{ index: false }` in T012 is mandatory or the home page ships without tags.
2. Files in Vite's static dir (`public/public/`) are **not** served by this server as committed; hence the share image lives in `assets/` with its own route (research R5/R7). Do **not** put it in `public/public/Assets/`.
3. `.env` is loaded late (inside `services/emailService.js`), so read `SITE_URL` **per request**, never at module top level (research R3).
4. Root `package.json` and `public/package.json` contain the owner's **uncommitted** edits. Change only the `test` script line (T002). Never run `npm install <pkg>`/`npm audit fix` or reformat these files. Do not stage unrelated hunks.
5. Do not touch `<meta name="robots" content="noindex, nofollow" />` in `public/index.html`; indexing is out of scope.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Baseline and test wiring. No product code.

- [X] T001 Establish a baseline before changing anything: run `npm install` at the repo root and `npm --prefix public install`; run `npm --prefix public run lint` and note any pre-existing errors so later failures are attributable; confirm `git diff package.json public/package.json` still matches the saved snapshot at `/private/tmp/claude-501/s/216821773614/scratchpad/baseline-user-edits.diff` (no repo files change in this task)
- [X] T002 Replace only the placeholder `"test"` script line in `package.json` with `"test": "node --test \"tests/**/*.test.js\""` (the quoted glob is required: `node --test tests/` fails on Node 22; helper files under `tests/helpers/` do not match the glob). Leave every other line, including the owner's uncommitted dependency edits and the `dev` script, byte-for-byte unchanged

**Checkpoint**: `npm test` runs (it will report no tests until Phase 2).

---

## Phase 2: Foundational (Blocking Prerequisites for US1 and US3)

**Purpose**: The shared preview data and the pure server-side logic that both US1 and US3 use. **US2 (spinner) does not depend on this phase** and may start right after Phase 1.

**⚠️ CRITICAL**: No US1/US3 work can begin until this phase is complete.

- [X] T003 [P] Create `public/src/seo/pages.json` with the exact shape of [contracts/pages.schema.json](./contracts/pages.schema.json) and the DRAFT copy in [data-model.md](./data-model.md) → *Initial Content*: `site` = `{ "name": "PalmX", "locale": "en_US", "type": "website", "twitterCard": "summary_large_image" }`; `default` = title `PalmX Software`, description `We develop services, tools, and systems to provide patients and staff with up-to-date software.`, image `{ "path": "/og-share.png", "width": 1200, "height": 630, "type": "image/png", "alt": "PalmX logo with the tagline Empowering Innovation on a white background" }`; `routes["/about"]` = title `About Us – PalmX`, description `Learn who PalmX is and how our team builds up-to-date software for patients and staff.`; `routes["/services"]` = title `Services – PalmX`, description `Explore PalmX services: websites, Android and iOS applications, and custom systems for patients and staff.`. Do **not** add a `"/"` key (home uses `default`)
- [X] T004 [P] Create `tests/helpers/server.js` (CommonJS): export `async function startServer(env = {})` that picks a free TCP port (listen on port 0 with `node:net`, read the port, close), spawns `node server.js` from the repo root with `PORT=<port>` plus the given `env` (always pass `SITE_URL` explicitly, using `''` for "unset", because `dotenv` never overrides variables already present in the child's environment), waits until stdout contains `Server running`, and resolves `{ baseUrl: 'http://127.0.0.1:<port>', port, stop }` where `stop()` kills the child and awaits exit. Reject with the captured stderr if the process exits early or 10 s pass
- [X] T005 [P] (test) Create `tests/seo.unit.test.js` (`node:test` + `node:assert/strict`) covering the pure functions of `services/seo.js` (import paths: `require('../services/seo')`), written to fail until T007: `normalizePath` table from [contracts/page-head.md](./contracts/page-head.md) (`/`, `/about`, `/about/`, `/About`, `/about?utm=x`, `/about#x`, `//about//`, `/nope`, `/about/team`; result is a key of routes or `/`); `resolveBaseUrl` (valid `SITE_URL` wins and trailing `/` stripped; invalid `SITE_URL` ignored; `X-Forwarded-Proto` first token honoured only for `http`/`https`; `Host` accepted only if it matches `^[A-Za-z0-9.-]+(:\d{1,5})?$`, else `localhost`); `renderHead` ([contracts/page-head.md](./contracts/page-head.md) invariants: one each of title/description/`og:title`/`og:url`/`og:image`, `og:*` and `twitter:*` mirror title/description, absolute URLs, `og:image:secure_url` only when https, and a title containing `"><script>` is escaped to `&quot;&gt;&lt;script&gt;`); `injectHead` (replaces only the region between `<!-- seo:start -->` and `<!-- seo:end -->`, leaves the rest byte-identical, returns `null` when a marker is missing)
- [X] T006 [P] (test) Create `tests/pages-data.test.js` validating `public/src/seo/pages.json` with plain assertions (no new dependencies; the JSON Schema file is the documented contract): required fields present; `title` ≤ 60 chars; `description` 50–160 chars; titles pairwise distinct and descriptions pairwise distinct across `default` + `routes`; every `routes` key matches `^/[a-z0-9][a-z0-9/_-]*$` and has a matching `path="<key>"` in the text of `public/src/App.jsx` (guards route/data drift, FR-009); `image.path` starts with `/`, `width ≥ 600`, `type` matches `^image/(png|jpeg|webp)$`
- [X] T007 Implement the pure functions in `services/seo.js` (CommonJS, new file) so T005 and T006 pass: `normalizePath(rawUrl)` (drop `?query`/`#fragment`, lowercase, collapse repeated slashes, strip trailing slash except root, return the canonical key if it exists in `routes` else `/`); `resolveProfile(pages, canonicalPath, baseUrl)` (route fields over `default`, plus absolute `url`/`imageUrl`, per [data-model.md](./data-model.md) *Resolved Profile*); `resolveBaseUrl(req, env = process.env)` (rules in [contracts/page-head.md](./contracts/page-head.md) *Base URL resolution*; reads `env.SITE_URL` at call time); `renderHead(profile)` (exact tag set and ordering from the contract; escape `& < > " '` in every interpolated value; emit `og:image:secure_url` only when `imageUrl` starts with `https://`); `injectHead(html, headBlock)` (replace everything between the markers inclusive of the marker comments with `<!-- seo:start -->\n…\n<!-- seo:end -->`; return `null` if either marker is absent). Export all five plus the helper `cleanPath(rawUrl)` (normalisation without the route lookup). Run `npm test` → T005 and T006 pass

**Checkpoint**: `npm test` is green for the unit and data tests. US1 and US3 can begin; US2 could already have started.

---

## Phase 3: User Story 1 - Rich preview when a PalmX page link is shared (Priority: P1) 🎯 MVP

**Goal**: `/`, `/about`, `/services` each return page-specific title, description, Open Graph and Twitter-card tags (and a real 1200×630 image) in the initial HTML, with no JavaScript needed; the browser tab title follows navigation.

**Independent Test**: With `SITE_URL=https://palmx.example`, `curl` each of the three paths and find distinct page-specific `<title>`, description, `og:*`, `twitter:*` and an absolute `og:image` that itself returns a 1200×630 PNG ([quickstart.md](./quickstart.md) §2 and §5). Does not require the spinner.

### Tests for User Story 1 (test) ⚠️ write first, expect failures until the implementation tasks land

- [X] T008 [P] [US1] (test) Create `tests/seo.http.test.js` using `tests/helpers/server.js` (T004) with `SITE_URL=https://palmx.example`: for `/`, `/about`, `/services` assert status 200, `Content-Type` starts with `text/html`, all six invariants of [contracts/page-head.md](./contracts/page-head.md) (single `<title>`/`og:title`/`og:url`/`og:image`; `og:*` ↔ title/description ↔ `twitter:*`; absolute URLs; pairwise-different titles and descriptions; `og:url` ends with the canonical path, exactly `https://palmx.example/` for home), and that the markers `<!-- seo:start -->`/`<!-- seo:end -->` still bracket exactly one region. Also assert: `GET /og-share.png` → 200, `Content-Type: image/png`, `Cache-Control` contains `max-age=86400`, and the body's PNG header (bytes 16–23, big-endian width/height) is 1200×630; `GET /robots.txt` is still `text/plain`; `GET /api/site-data?lang=EN` returns JSON with a `companyName`. In a second server instance with `SITE_URL=''`, send `GET /about` via `node:http` with header `Host: evil"><script>alert(1)</script>` (undici `fetch` will not send a forbidden `Host`) and assert the body contains no `<script>alert` and `og:url` is `http://localhost/about`

### Implementation for User Story 1

- [X] T009 [P] [US1] Create the share image `assets/og-share.png`: 1200×630 PNG, white background with a 16 px `#FB6162` band along the bottom (the logo is black-on-white, so the originally planned `#191919` background was illegible; see research R7), the existing logo `assets/palmx.png` (1280×1280, ~400–480 px tall) centred. Generate it once with a throw-away script kept **outside** the repo (for example in `/private/tmp/claude-501/s/216821773614/scratchpad/`) using `jimp` (already in root `package.json`; v1.x API). Open the result with the Read tool and confirm the logo is legible on the dark background and unclipped; if the logo's own background clashes, choose a clean treatment (for example a rounded light panel behind it) and tell the owner what you chose. Keep the file under 300 KB. Do **not** save it in `public/public/Assets/`
- [X] T010 [P] [US1] Edit `public/index.html`: replace the existing `<title>Palm-X</title>` and the `<meta name="description" …>` element with the marker-delimited block `<!-- seo:start -->` / `<title>PalmX Software</title>` / `<meta name="description" content="We develop services, tools, and systems to provide patients and staff with up-to-date software." />` / `<!-- seo:end -->` (the static content is the dev/Vite fallback and must equal the `default` profile). Keep `<meta name="robots" content="noindex, nofollow" />` and everything else untouched, outside the markers
- [X] T011 [US1] Add `createPageHandler({ indexHtmlPath, pages })` to `services/seo.js` and export it: returns an Express `(req, res)` handler that reads the HTML file and caches it keyed by `fs.statSync(...).mtimeMs` (re-read when the mtime changes), computes `normalizePath(req.originalUrl)` → `resolveProfile` → `resolveBaseUrl(req)` → `renderHead` → `injectHead`, and `res.status(200).type('html').send(...)`. If `injectHead` returns `null`, send the file unmodified and `console.warn` once per template version. If the file is unreadable respond `500` with `{ "error": "Failed to read the page" }` and `console.error`. Never throw. Depends on T007 and T010
- [X] T012 [US1] Edit `server.js`: (a) change `app.use(express.static(path.join(root_path, "public")))` to pass `{ index: false }`; (b) require `createPageHandler` from `./services/seo` and `pages` from `./public/src/seo/pages.json`; (c) add `app.get('/og-share.png', (req, res) => res.sendFile(path.join(root_path, 'assets', 'og-share.png'), { maxAge: '1d' }))` **before** the page handler; (d) replace the two existing `app.get("/")` and `app.get("*")` handlers (the ones that `sendFile` `public/index.html`) with a single `app.get("*", createPageHandler({ indexHtmlPath: path.join(root_path, "public", "index.html"), pages }))`. Keep all `/api/*` routes, their order, and the trailing 404/logging middleware exactly as they are. Depends on T009, T011
- [X] T013 [P] [US1] Create `public/src/seo/normalizePath.js` (ESM, no imports): `export function normalizePath(rawUrl)` applying the same rules as the server's `normalizePath` but returning the **normalised path string** (drop query/fragment, lowercase, collapse repeated slashes, strip trailing slash except root); route lookup stays in the caller so it has no dependency on `pages.json`
- [X] T014 [P] [US1] Create `public/src/seo/PageMeta.jsx`: default-export a component that calls `useLocation()`, normalises `pathname` with `normalizePath` (T013), looks it up in `routes` of `./pages.json` falling back to `default`, and in a `useEffect` keyed on the pathname sets `document.title` and the `content` of `meta[name="description"]` (create the tag in `document.head` if absent). Renders `null`. Do not write `og:*`/`twitter:*` on the client (research R9)
- [X] T015 [US1] Edit `public/src/App.jsx`: delete the `useEffect` that sets `document.title = "PalmX Software"`; import `PageMeta` from `./seo/PageMeta` and render `<PageMeta />` as the first child inside `<BrowserRouter>` (it needs the router context). Leave the `if (!siteData)` loading branch for T019. Depends on T014
- [X] T016 [US1] Verify US1: run `npm test` (T005, T006, T008 must be green); run [quickstart.md](./quickstart.md) §2 (three routes with `SITE_URL=https://palmx.example`), §4 (Host-header safety) and §5 (share image); run `npm --prefix public run lint` (no new errors vs. T001) and `npm --prefix public run build`, then confirm `public/dist/index.html` still contains both `<!-- seo:start -->` and `<!-- seo:end -->` (research R5). `public/dist` is gitignored; do not commit it. Stop any server you started

**Checkpoint**: US1 is fully functional and independently testable. This is the MVP.

---

## Phase 4: User Story 2 - Polished loading indicator on first visit (Priority: P2)

**Goal**: The text "Loading blueprint..." is gone; a centered, accessible, reduced-motion- and forced-colors-aware circular spinner (Chrome modern web guidance pattern) shows while the site content loads.

**Independent Test**: Throttle or block `/api/site-data`, reload: a centered rotating ring is shown, no "Loading blueprint..." text anywhere; unblock: the page appears with no layout jump ([quickstart.md](./quickstart.md) §6). Does not require the preview work (only shares `App.jsx` with T015, see Dependencies).

### Tests for User Story 2 (test) ⚠️ write first

- [X] T017 [P] [US2] (test) Create `tests/no-legacy-loading-text.test.js`: recursively read every text file under `public/src` (skip binary/asset extensions such as `.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.ico`, `.woff*`) and assert none contains the string `Loading blueprint` (SC-004). It fails until T020

### Implementation for User Story 2

- [X] T018 [P] [US2] Create `public/src/Components/Spinner/Spinner.css` implementing [contracts/spinner-component.md](./contracts/spinner-component.md) exactly, following the Chrome guide https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/spinner (re-read it while writing; the guide's code is the source of truth for the exact declarations): hide native bar pseudo-elements on `progress.loading-spinner:indeterminate` (`::-webkit-progress-bar`, `::-webkit-progress-value`, `::-moz-progress-bar`, `::slider-fill`); `@property --arc-start`/`--arc-end` (`<angle>`, `inherits: false`, initial `0deg`) and `--progress-dash-animation` (`*`, `inherits: false`); `conic-gradient` arc over the track colour; ring via `background-clip: border-area` inside `@supports`, with the `@supports not (background-clip: border-area)` mask fallback **wrapped in the spinner selector** (the guide's snippet has none); `rotate: 1turn` keyframes (`progress-spin`) plus the `progress-dash` keyframes; `prefers-reduced-motion: reduce` (6 s rotation, no dash animation, fixed ~158° arc); `forced-colors: active` (`forced-color-adjust: none`, `CanvasText`/`Canvas`). Defaults: `--size: 40px; --thickness: 2px` raised to `4px` for visibility on the site's white page, `--spinner-color: var(--primary-contrast-color, #FB6162)`, `--track-color: #e2e5e7`, `--spinner-duration: 1.5s`, `--spinner-timing: linear`. Also `.loading-screen { position: fixed; inset: 0; display: grid; place-items: center; opacity: 0; animation: loading-screen-reveal 0s linear 200ms forwards; }` with `@keyframes loading-screen-reveal { to { opacity: 1; } }` (CSS-only reveal delay so fast loads never flash a spinner)
- [X] T019 [P] [US2] Create `public/src/Components/Spinner/Spinner.jsx`: `import './Spinner.css';` default-export `Spinner({ label = 'Loading', className = '', style })` rendering exactly `<progress className={`loading-spinner ${className}`.trim()} aria-label={label} style={style} />` (**no `value` prop**, so it is indeterminate); named-export `FullPageSpinner` rendering `<div className="loading-screen"><Spinner /></div>`
- [X] T020 [US2] Edit `public/src/App.jsx`: import `{ FullPageSpinner }` from `./Components/Spinner/Spinner` and replace `return <div>Loading blueprint...</div>;` with `return <FullPageSpinner />;`. Make this edit in a different working session/commit from T015 or sequentially after it (same file, different regions). Depends on T018, T019
- [X] T021 [US2] Verify US2: run `npm test` (T017 green); `npm --prefix public run lint` (no new errors vs. T001); then work through the [quickstart.md](./quickstart.md) §6 manual matrix in Chrome DevTools (throttled load, clean replacement, no flash on fast load, reduced-motion emulation, forced-colors emulation, the `@supports not` fallback by temporarily disabling the `border-area` branch, VoiceOver announcing "Loading", 320 px width, Lighthouse accessibility). Fix anything that fails; write the outcome of each row in the PR description

**Checkpoint**: US2 works independently of US1.

---

## Phase 5: User Story 3 - Sensible previews for any other address on the site (Priority: P3)

**Goal**: Mistyped, differently-cased, trailing-slash, query-string and unknown addresses receive valid on-brand preview tags instead of empty or wrong ones.

**Independent Test**: `/about/`, `/About`, `/about?utm_source=x` resolve to the About tags with canonical `og:url`; `/nope` and `/about/team` get the site default with `og:url` = site root; all return 200 ([quickstart.md](./quickstart.md) §3).

**Note**: The resolver is shared with US1 (T007), so this phase is mainly edge-case verification and any fixes it uncovers. It depends on US1's server wiring (T012).

### Tests for User Story 3 (test) ⚠️

- [X] T022 [P] [US3] (test) Create `tests/seo.fallback.test.js` using `tests/helpers/server.js` with `SITE_URL=https://palmx.example`: assert `/about/`, `/About`, `/about?utm_source=x`, `/ABOUT/` return the About title and `og:url` = `https://palmx.example/about`; `/Services/` returns the Services profile; `/nope`, `/about/team`, `/does/not/exist.html` return status **200**, the default title, and `og:url` = `https://palmx.example/`; `HEAD /about` returns 200 with an empty body
- [X] T023 [P] [US3] (test) Create `tests/normalize-parity.test.js`: load the client function with dynamic `await import('../public/src/seo/normalizePath.js')` (ESM; `public/package.json` sets `"type": "module"`) and the server's `require('../services/seo').normalizePath`, and assert on the table from [contracts/page-head.md](./contracts/page-head.md) plus `//about//` and `/ABOUT/?x#y` that the client's normalised path equals the server's canonical key whenever that path is a known route (so the tab title and the preview never disagree)

### Implementation for User Story 3

- [X] T024 [US3] Run `npm test`. If T022 or T023 expose a mismatch, fix it in `services/seo.js` and/or `public/src/seo/normalizePath.js` (the contract in [contracts/page-head.md](./contracts/page-head.md) is authoritative) and re-run until green. If both pass on the first run, no code change is needed; record that in the PR description. Then run [quickstart.md](./quickstart.md) §3 manually and confirm every response is HTTP 200. Stop any server you started

**Checkpoint**: All three user stories are independently verified.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, hygiene, full validation.

- [X] T025 [P] Add a header comment to `services/seo.js` documenting: what the module does; `SITE_URL` (when to set it, format `https://host` without trailing slash, why it is read per request); how to add a page (add one entry under `routes` in `public/src/seo/pages.json` **and** a matching `<Route path>` in `public/src/App.jsx`; the data test T006 fails if they drift); that preview copy in `pages.json` is a DRAFT pending owner review
- [X] T026 Hygiene check: `git status --short` must show only the intended files (new: `services/seo.js`, `tests/**`, `assets/og-share.png`, `public/src/seo/**`, `public/src/Components/Spinner/**`, `specs/**`; edited: `server.js`, `package.json`, `public/index.html`, `public/src/App.jsx`). Diff `package.json` and `public/package.json` against `/private/tmp/claude-501/s/216821773614/scratchpad/baseline-user-edits.diff`: the only new change allowed is the `test` script line in `package.json`; `public/package.json` must be unchanged. No `.env`, `logs/`, `uploads/` or `public/dist` in the change set
- [X] T027 Run the whole `specs/001-og-tags-spinner-loader/quickstart.md` (§1–§7) from a clean shell and fix anything that fails. §8 (real platform validators) needs a public URL and is a post-deploy step for the owner
- [X] T028 Final report to the owner (in the PR description or reply), including: results of T016/T021/T024/T027; the **owner actions** that code cannot do: (1) set `SITE_URL=https://<production-host>` in the production `.env`, (2) review/approve the DRAFT titles and descriptions in `public/src/seo/pages.json`, (3) confirm how production obtains a runnable `index.html` and Vite static files (research R5: this server returns HTML for `/favicon.svg` and serves the source `public/index.html`), (4) after deploying, scrape each URL with Facebook Sharing Debugger / LinkedIn Post Inspector (SC-001)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. Start immediately.
- **Foundational (Phase 2)**: after Phase 1. **Blocks US1 and US3.** US2 does not touch Foundational artifacts and may start after Phase 1.
- **US1 (Phase 3)**: after Phase 2.
- **US2 (Phase 4)**: after Phase 1 (T002 only needed for the test script).
- **US3 (Phase 5)**: after US1's T012 (server wiring) and T013 (client `normalizePath`).
- **Polish (Phase 6)**: after the desired stories are complete.

### Task-level dependencies

```text
T001 → T002 → { T003, T004, T005, T006 } → T007
T007 + T010 → T011 → T012 (also needs T009)
T013 → T014 → T015
T012, T015 → T016 (US1 done)
T018 + T019 → T020 → T021 (US2 done)         # T020 and T015 edit the same file: not concurrent
T012 + T013 → { T022, T023 } → T024 (US3 done)
all stories → T025..T028
```

### Within Each Story

- Tests ("(test)") are written first and are expected to fail until the implementation tasks land.
- Pure logic before the HTTP handler, the handler before `server.js` wiring, wiring before verification.

### Parallel Opportunities

- Phase 2: T003, T004, T005, T006 together (four different files); T007 after them.
- US1: T008, T009, T010, T013, T014 together (different files); T011 → T012 sequential; T015 after T014.
- US2: T017, T018, T019 together.
- US3: T022 and T023 together.
- **US1 and US2 can proceed in parallel by two people**, with the single shared-file caveat (`public/src/App.jsx`: T015 vs T020).
- Do **not** parallelise tasks that edit the same file: `services/seo.js` (T007, T011, T025), `server.js` (T012) and `public/src/App.jsx` (T015, T020). Within US1, T012 must wait for T011 because it imports `createPageHandler`.

---

## Parallel Example: User Story 1

```bash
# After Phase 2, launch together (all different files):
Task: "T008 (test) tests/seo.http.test.js"
Task: "T009 Generate assets/og-share.png (1200x630)"
Task: "T010 Add seo markers to public/index.html"
Task: "T013 Create public/src/seo/normalizePath.js"
Task: "T014 Create public/src/seo/PageMeta.jsx"

# Then sequentially:
Task: "T011 createPageHandler in services/seo.js" → "T012 wire server.js" → "T015 App.jsx PageMeta" → "T016 verify"
```

## Parallel Example: User Story 2

```bash
Task: "T017 (test) tests/no-legacy-loading-text.test.js"
Task: "T018 public/src/Components/Spinner/Spinner.css"
Task: "T019 public/src/Components/Spinner/Spinner.jsx"
# Then: T020 App.jsx → T021 verify
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 → Phase 2 → Phase 3 (US1).
2. **Stop and validate** with T016 (and quickstart §2, §4, §5). Deploying this alone already gives every shared link a correct, page-specific preview.
3. Remember the owner action `SITE_URL` before the first production scrape (platform caches are long).

### Incremental Delivery

1. Setup + Foundational → data and logic ready.
2. US1 → preview tags live (MVP).
3. US2 → spinner (can ship before or after US1; independent).
4. US3 → edge-case hardening/verification.
5. Polish → docs, hygiene, full quickstart run.

### Parallel Team Strategy

- Developer A: Phase 2 → US1 → US3. Developer B: US2 after Phase 1. Coordinate only on `public/src/App.jsx` (T015, T020).

---

## Notes

- [P] tasks = different files, no dependency on an unfinished task.
- Commit after each task or logical group; stage `package.json` with `git add -p` so only the `test` line goes in (the file has unrelated uncommitted edits).
- Never write secrets or `.env` contents anywhere; the server loads `.env` itself.
- Stop every server/process you started (use its PID), and leave `public/dist` uncommitted.
- Avoid: reading `SITE_URL` at module load, trusting the `Host` header without validation, serving the share image from `public/public/`.
