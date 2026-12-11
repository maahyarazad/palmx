# Implementation Plan: Link-Share Previews & Branded Loading Spinner

**Branch**: `001-og-tags-spinner-loader` (spec directory only; the repo is on `main` and no feature branch was created) | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-og-tags-spinner-loader/spec.md`

## Summary

Two independent changes:

1. **Per-route Open Graph / Twitter-card tags for `/`, `/about`, `/services`.** The site is a Vite + React SPA whose Express server returns the same `index.html` for every path, so tags set in React are invisible to link-preview crawlers. The server will inject route-specific `<title>`, description, `og:*` and `twitter:*` tags into the HTML it already returns, driven by one shared `pages.json` that the browser-side code also uses to keep the tab title/description in sync. Absolute URLs come from an optional `SITE_URL` env var with a validated request-derived fallback. A new 1200×630 share image is added at `assets/og-share.png` and served by an explicit `/og-share.png` route, because files in Vite's static dir are not reachable through the server as committed.
2. **Replace "Loading blueprint..." with a Chrome-guidance spinner.** A reusable `Spinner` component built on a native indeterminate `<progress>`, ring drawn with `conic-gradient` + `background-clip: border-area`, animated with registered `@property` angles, with reduced-motion, forced-colors and feature-query fallbacks, centered by a full-viewport wrapper with a short CSS-only reveal delay.

No new dependencies. See [research.md](./research.md) for the evidence behind each decision, notably R4 (`express.static` currently answers `GET /` before any handler runs, so `{ index: false }` is required for the home page to receive tags).

## Technical Context

**Language/Version**: JavaScript. Server: Node (CommonJS; Node 22 locally) with Express 4.18. Client: ESM, React 19.1, React Router 7.6, Vite 7.

**Primary Dependencies**: Existing only: `express`, `react`, `react-router-dom`, `vite`. **No new packages.**

**Storage**: One static JSON file (`public/src/seo/pages.json`) plus one static PNG (`assets/og-share.png`). No database.

**Testing**: Built-in `node:test` + global `fetch` for server-side behavior (new; the repo currently has no tests). ESLint (`npm run lint` in `public/`) for client code. Spinner verified manually (reduced-motion, forced-colors, throttled network, screen reader) per [quickstart.md](./quickstart.md).

**Target Platform**: Linux/macOS Node server (pm2 per `ecosystem.config.json`); evergreen desktop/mobile browsers for the client; link-preview crawlers (Facebook, LinkedIn, X, Slack, WhatsApp, iMessage).

**Project Type**: Web application: Express server at repo root + Vite React client in `public/`.

**Performance Goals**: Injection adds negligible per-request work (one cached template + string replace). Spinner is CSS-only (no JS animation loop, no extra network request, no new bundle code beyond one small component).

**Constraints**: No change to which HTML file is served or to static-asset serving beyond `{ index: false }` and one explicit image route; response status codes unchanged; all injected values HTML-escaped; `.env` loads late (`emailService.js`), so `SITE_URL` must be read per request; `package.json` currently has uncommitted user edits, so only the `test` script line may be touched.

**Scale/Scope**: 3 routes + 1 default profile; 1 component; ~4 new source files, 1 asset, 3 edited files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is the **unfilled template** (every principle is still a `[PLACEHOLDER]`; no version or ratification date). There are therefore no ratified principles or gates to violate, so the gate is **vacuously satisfied**. It is not a pass on substance, so for transparency the plan was checked against the defaults the template itself suggests (simplicity/YAGNI, testability, no unjustified complexity):

| Default principle | Status | Note |
|---|---|---|
| Simplicity / YAGNI | Pass | No new dependencies, no SSR/prerender, no env-driven config beyond one optional `SITE_URL`. |
| Testability | Pass | Server logic is pure functions + HTTP integration tests via `node:test`; spinner has a documented manual matrix. |
| Complexity justified | Pass | One cross-boundary file (`pages.json`) is justified in R2; no violations to track. |

**Recommendation (not blocking)**: run `/speckit-constitution` so future plans have real gates.

**Post-Phase-1 re-check**: Design added only the files listed in Project Structure; still no new dependencies, no new projects, no violations. Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-og-tags-spinner-loader/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── pages.schema.json         # shape of public/src/seo/pages.json
│   ├── page-head.md              # HTTP/HTML contract for the injected head
│   └── spinner-component.md      # Spinner component + CSS custom property API
├── checklists/
│   └── requirements.md  # Spec quality checklist (from /speckit-specify)
└── tasks.md             # Phase 2 output (/speckit-tasks, NOT created here)
```

### Source Code (repository root)

```text
server.js                                  # EDIT: static { index:false }; add GET /og-share.png; replace "/" and "*" handlers with page handler
assets/
└── og-share.png                           # NEW: 1200×630 share image (existing logo on white + brand accent band); served at /og-share.png
services/
└── seo.js                                 # NEW: normalizePath, resolveProfile, resolveBaseUrl, renderHead, injectHead, servePage factory
tests/
└── seo.test.js                            # NEW: unit + spawned-server integration tests (node:test)
package.json                               # EDIT (only the "test" script line; file has unrelated uncommitted changes)

public/
├── index.html                             # EDIT: wrap <title>/<meta description> in <!-- seo:start/end -->; fix "Palm-X" → "PalmX Software"
└── src/
    ├── App.jsx                            # EDIT: use <Spinner/>; drop one-shot document.title effect; render <PageMeta/> in router
    ├── App.css                            # (unchanged unless wrapper styles are placed here; prefer Spinner.css)
    ├── seo/
    │   ├── pages.json                     # NEW: single source of truth (site, default, routes)
    │   └── PageMeta.jsx                   # NEW: syncs document.title + meta description on route change
    └── Components/Spinner/
        ├── Spinner.jsx                    # NEW: <progress> based spinner + FullPageSpinner wrapper
        └── Spinner.css                    # NEW: ring, @property, reduced-motion, forced-colors, fallbacks
```

**Structure Decision**: Keep the existing two-part layout (Express at the root, Vite client in `public/`). Server-only logic goes in `services/` beside `emailService.js` and `qrGenerator.js`; the data file lives under `public/src/` (inside the Vite root) so both sides can import it without widening Vite's file access (research R2). Tests get a new top-level `tests/` because the repo has none and the server is at the root.

## Design Overview

### A. Link-share previews

1. **Data**: `pages.json` = `{ site, default, routes }`. `default` is the full profile and is used for `/` and any unknown path; `routes['/about']` and `routes['/services']` override title/description (and optionally image). Schema in [contracts/pages.schema.json](./contracts/pages.schema.json); entities in [data-model.md](./data-model.md).
2. **Server** (`services/seo.js`): `servePage(indexHtmlPath)` returns an Express handler that (1) normalises the path (lowercase, strip query/trailing slash), (2) merges `default` + route override into a Page Preview Profile, (3) resolves the absolute base URL (R3), (4) renders the escaped tag block, (5) replaces the region between `<!-- seo:start -->` and `<!-- seo:end -->` in the cached template and sends it (`Content-Type: text/html`). Missing markers → send the file unmodified and log a warning (fail safe).
3. **`server.js`**: `app.use(express.static(publicDir, { index: false }))`; add `GET /og-share.png` (`sendFile(assets/og-share.png)`, 1-day `maxAge`) **before** the page handler; replace the two `sendFile` handlers (`/` and `*`) with the single page handler. Order relative to `/api/*` routes is unchanged because those are registered earlier.
4. **Client**: `PageMeta` (inside `<BrowserRouter>`) reads the same JSON via `useLocation` and updates `document.title` and `meta[name=description]`. Remove the old `document.title = "PalmX Software"` effect.
5. **Asset**: `assets/og-share.png` 1200×630, served by its own route (not via Vite's static dir; see research R5/R7); tags declare width/height/type/alt.

Exact tag list, escaping and fallback rules: [contracts/page-head.md](./contracts/page-head.md).

### B. Spinner

1. `Spinner.jsx` renders `<progress className="loading-spinner" aria-label="Loading" />`; `FullPageSpinner` wraps it in a fixed, centered container that fades in after ~200 ms (CSS-only).
2. `Spinner.css` implements the guide's pattern and exposes the custom-property API in [contracts/spinner-component.md](./contracts/spinner-component.md).
3. `App.jsx`: `if (!siteData) return <FullPageSpinner />;` replaces the `Loading blueprint...` div.

### Requirement traceability

| Requirement | Where addressed |
|---|---|
| FR-001, 002, 005 | `pages.json` + `resolveProfile` (default for `/` and unknown) |
| FR-003 | Server-side injection (R1); verified with non-JS `curl` in quickstart |
| FR-004 | `resolveBaseUrl` + absolute `og:url`/`og:image` (R3) |
| FR-006 | `assets/og-share.png` 1200×630 + `/og-share.png` route + `og:image:*` + alt (R7) |
| FR-007 | `PageMeta` + shared JSON (R9) |
| FR-008 | `twitter:*` tags in the same block |
| FR-009 | Add a page = add one `routes` entry (no markup duplication) |
| FR-010 – FR-016 | `Spinner` component (R8), contract in `contracts/spinner-component.md` |
| Edge: trailing slash/case | `normalizePath` (R6) |
| Edge: fast load / layout shift | CSS reveal delay + fixed wrapper (R8) |
| Edge: image unreachable | Text tags stay complete; `og:image:alt` present; image served by a dedicated route independent of the client build |

## Risks & Open Items

| Risk / item | Impact | Mitigation |
|---|---|---|
| `GET /` is answered by `express.static` before any handler (R4) | Home page would have no per-route tags | `{ index: false }`; integration test asserts `/` is injected |
| Production serves `public/index.html` (source file); the built-output deployment path is not recorded, and Vite static files (favicons, `Assets/`) return HTML from this server as committed (R5, verified by running it) | Cannot verify prod HTML locally; any image placed in Vite's static dir would be unreachable to crawlers | Inject into the file already served; fail-safe on missing markers; share image served by its own route; both flagged to owner as out of scope |
| `Host` header reflected into HTML when `SITE_URL` unset | HTML injection | Validate host, escape all values; set `SITE_URL` in production |
| Real platform rendering (SC-001) needs a public URL | Cannot fully verify locally | Local checks cover tag presence/format; post-deploy step in quickstart uses platform validators |
| Draft titles/descriptions are invented from existing copy | Wording may need changes | Flagged "pending owner review" in data model; one-file edit |
| `border-area`/`@property` support varies | Spinner may render in fallback style | `@supports` fallbacks; manual check with features disabled |
| `package.json` has uncommitted user edits | Accidental commit of unrelated changes | Touch only the `test` script; stage that hunk deliberately |

## Complexity Tracking

> No Constitution Check violations; nothing to justify.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| _(none)_ | | |
