# Phase 0 Research: Link-Share Previews & Branded Loading Spinner

**Feature**: `001-og-tags-spinner-loader` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

All Technical Context unknowns are resolved below. No `NEEDS CLARIFICATION` items remain. Items marked **Verified** were checked against the repository or by running code during planning; items marked **Source** come from the Chrome guidance page fetched for this plan.

---

## R1. How do OG tags reach crawlers that do not run JavaScript? (FR-003)

**Finding (Verified)**: The client is a Vite + React SPA. `public/index.html` contains one `<div id="root">`; the title/description are static, and `App.jsx` sets `document.title` on mount. Express serves the same HTML for every path (`app.get("*")`). Facebook, LinkedIn, Slack, WhatsApp, iMessage and X fetch the HTML once and do not execute scripts, so anything React renders into `<head>` is invisible to them.

**Decision**: Inject per-route head tags into the HTML on the server, in the Express handler that already returns `index.html` for every route.

**Rationale**:
- It is the only option that satisfies FR-003 without changing the build or hosting model.
- Zero new dependencies; the catch-all handler already exists.
- Three routes, a handful of tags: a string substitution is enough.

**Alternatives considered**:

| Option | Why rejected |
|---|---|
| Client-side head management (`react-helmet-async`, or React 19 native `<title>/<meta>` hoisting) | Runs only after JS executes; crawlers never see it. Fails the core requirement. Kept only for the *browser tab* title/description (FR-007). |
| Build-time prerender / SSG of the three routes | Needs a prerender plugin and a headless step in `vite build`; the deployment path for the built output is unclear (see R5). Heavy for 3 static routes. |
| Full SSR | Large architectural change; far out of scope. |
| User-agent sniffing ("dynamic rendering" only for bots) | Fragile bot lists, and serving different HTML to bots is a cloaking risk. One HTML response for everyone is simpler and safer. |

---

## R2. Where does the per-page preview data live? (FR-009)

**Decision**: One JSON file, `public/src/seo/pages.json`, imported by the client (Vite) and `require`d by the server.

**Rationale**:
- Single source of truth, satisfying FR-009 and FR-007 (browser tab text always matches preview text).
- It must sit *inside* the Vite root (`public/`). Vite's dev server blocks imports from outside its root unless `server.fs.allow` is widened; a root-level `seo/` folder would force a config change for no benefit.
- The Node server already runs from the repo root alongside `public/`, so `require('./public/src/seo/pages.json')` is a plain relative path.

**Alternatives considered**:
- **Add the values to `site-data.json`**: that file is language-specific (`site-data-de.json` exists), is only fetched by the client after load, and the server would have to pick a language it cannot know at crawl time. Rejected.
- **Duplicate the strings in client and server code**: two sources drift. Rejected.
- **Root-level `seo/pages.json` + `server.fs.allow: ['..']`**: works but widens the dev server's file access. Rejected.

---

## R3. Absolute URL base for `og:url` / `og:image` (FR-004)

**Verified**: The repo records no production domain. `server.js` does not set `trust proxy`. `dotenv` is loaded only inside `services/emailService.js`, which `server.js` requires *after* it reads `process.env.PORT`.

**Decision**: Resolve the base URL per request, in this order:
1. `process.env.SITE_URL` (new, optional; e.g. `https://palmx.example`), trailing slash stripped. Read **lazily at request time**, not at module load, because `.env` is only loaded after `server.js` starts evaluating.
2. Otherwise `${proto}://${host}` from the request, using the first value of `X-Forwarded-Proto` (default `http`) and the `Host` header.

**Security note**: Fallback 2 reflects a client-controlled header into HTML. All values are HTML-attribute-escaped, and the derived host is validated against `^[A-Za-z0-9.-]+(:\d{1,5})?$`; if validation fails, fall back to `localhost`-style defaults rather than echoing it. Production should set `SITE_URL` (documented in quickstart).

**Alternatives considered**: Hard-coding a domain (unknown, rejected); enabling Express `trust proxy` globally (changes behavior of `req.ip` etc. for the whole app; out of scope).

---

## R4. `express.static` bypasses the handler for `GET /` (**critical, Verified**)

`express.static` defaults to `index: 'index.html'`. A throwaway Express app reproduced this: with `express.static('public')` mounted first, `GET /` returned the raw `public/index.html` and **never reached** `app.get("/")`, while `GET /about` reached the catch-all. So today the existing `app.get("/")` is dead code.

**Decision**: Mount static with `{ index: false }` so `/` falls through to the new page handler. Without this, the home page would silently ship without per-route tags and the feature would appear to work for `/about` and `/services` only.

---

## R5. Which HTML file does the server send, and how do we inject into it?

**Verified**:
- `server.js` serves `public/index.html` (the Vite **source** file, referencing `/src/main.jsx`), not `public/dist/index.html`. `public/dist` is gitignored build output; there is also a gitignored root `dist/`. How production obtains a runnable shell (for example copying `dist/*` over `public/`) is **not recorded in the repo**.
- Vite **preserves HTML comments** in built output (`public/dist/index.html` retains `<!-- SEO -->`, `<!-- Icons -->`, …).

**Decision**: Do not change which file is served. The injector reads *the same file the server sends today* (`public/index.html`) and replaces a marker-delimited region:

```html
<!-- seo:start -->
<title>PalmX Software</title>
<meta name="description" content="…default…" />
<!-- seo:end -->
```

The static content inside the markers is a valid fallback for the Vite dev server and for any environment where the injector is not in front of the file; the server swaps the region at request time. If the deployment copies the Vite build over `public/`, the markers survive the build and injection keeps working unchanged.

**Verified by running the real server** (`PORT=5611 node server.js`): `GET /` returns the source HTML (`<script src="/src/main.jsx">`, `<title>Palm-X</title>`); `GET /favicon.svg`, `/Assets/palmx-logo.png` and `/assets/ajax-loader.gif` all return **`200 text/html`** (the catch-all), because Vite's static dir is `public/public/` and the server only serves `public/`. So files in Vite's static dir are **not reachable** through this server as committed; they only work if the deployment copies the Vite build output over `public/`.

**Open item (out of scope, flag to owner)**: Serving the source `index.html` in production looks like a latent deployment gap. This plan neither fixes nor depends on it, and the injector fails safe: if markers are missing it returns the file unmodified and logs a warning.

**Caching**: Read the template once and re-read when the file's mtime changes (cheap `fs.statSync`), so hot-copying a new build is picked up without a restart.

---

## R6. Route matching and canonicalisation

**Decision**: Normalise the request path before lookup: strip query/hash, lowercase, collapse a trailing slash (except root). Known keys: `/about`, `/services`; `/` and everything else use the site default. `og:url` is built from the **canonical** key (`/about`), not the raw request, so `/About/` and `/about` produce identical tags.

**Rationale (Verified in docs/behaviour)**: React Router v7 matches case-insensitively by default and tolerates a trailing slash, so server and client agree on what `/About/` means.

**Fallback**: Unknown paths receive the site default with `og:url` = site root (they are not real pages; pointing platforms at root consolidates them). Status stays 200 as it is today; changing 404 semantics is out of scope.

**Alternatives considered**: Returning 404 for unknown paths (changes current behavior and SPA deep-link expectations; rejected).

---

## R7. Share image (FR-006)

**Verified**: The only brand artwork is square (`palmx-logo.*` / `assets/palmx.png`, 1280×1280). Large-card previews on Facebook, LinkedIn and X want ~1.91:1 (1200×630); a square image either crops badly or forces the small-thumbnail layout.

**Verified (see R5)**: Anything in Vite's static dir (`public/public/`) is returned as HTML by the server as committed, so a crawler fetching `og:image` from there would get a page, not a picture.

**Decision**:
- Create one `1200×630` PNG: the existing logo centred on a white canvas with a thin brand-accent (`#ffa407`) band along the bottom edge. (Planning first assumed a dark `#191919` background; implementation found the logo is black text on white, which would be illegible on dark, so the canvas is white.) Store it at **`assets/og-share.png`** (repo root, beside the existing `palmx.png` / `palmx-logo.jpeg`), which is owned by the server side and is deployed with the repo.
- Serve it from an **explicit route**, `GET /og-share.png` (`res.sendFile` with a 1-day `maxAge`), registered before the catch-all. The image URL therefore works regardless of how the client build is deployed.
- Declare `og:image:width/height/type/alt` explicitly and use `twitter:card = summary_large_image`.

**Alternatives considered**: Putting the image in `public/public/Assets/` with the favicons (unreachable unless the build output is copied over `public/`, so crawlers could get HTML); using the 1280×1280 logo directly (poor crop, small card only); hot-linking the remote `companyLogo` URLs (third-party hosts, unstable, not owned). Rejected.

**Note**: Image is generated once during implementation; no runtime image generation (the `jimp` dependency is not needed at request time).
---

## R8. Spinner implementation (FR-010 – FR-016)

**Source (Chrome modern web guidance, spinner)**: Use a native `<progress>` with no `value` (implicitly indeterminate) and `aria-label="Loading"`; hide the native bar pseudo-elements on `:indeterminate`; draw the arc with `conic-gradient()`; hollow it into a ring with `background-clip: border-area`; rotate with the `rotate` property; grow/shrink the arc by animating two `@property`-registered angle variables (`--arc-start`, `--arc-end`); `prefers-reduced-motion: reduce` slows rotation to 6s and removes the dash animation; `forced-colors: active` switches to `CanvasText`/`Canvas` because gradient backgrounds are removed in forced-colors mode. Fallbacks: no `@property` → plain rotation; no `border-area` → `mask-image: radial-gradient(...)` ring.

**Decision**: Implement exactly that pattern as a reusable `Spinner` component (JSX + one CSS file), exposing its look through CSS custom properties (`--size`, `--thickness`, `--spinner-color`, `--track-color`, `--spinner-duration`, `--spinner-timing`) so it can be reused (FR-016). Brand it with the site palette: arc = `--primary-contrast-color` (`#ffa407`), track = a light neutral.

**Additions beyond the guide** (the guide gives no delay guidance; **Source**):
- **Delayed reveal (CSS-only, ~200 ms)** on the full-screen wrapper so fast loads never flash a spinner (spec Edge Case "Fast loads", SC-007). Pure CSS keeps it free of timers/state.
- **Wrapper is fixed/centered** (`position: fixed; inset: 0; display: grid; place-items: center`) so replacing it with the page causes no layout shift and it cannot be clipped on narrow screens.

**Alternatives considered**:

| Option | Why rejected |
|---|---|
| MUI `CircularProgress` (already a dependency) | Not the pattern the user asked for; couples the first paint to MUI/emotion styles. |
| Hand-written SVG circle spinner (Material style) | Valid, but the request names the Chrome guidance; the `<progress>` approach also gives free indeterminate semantics. |
| Lottie/GIF | Extra payload and no accessible semantics. |

**Caveat to record**: The guide's fallback snippet for missing `border-area` support is a sketch (no selector). Implementation must wrap it in the same selector and be checked visually with the feature disabled. Browser version numbers for `border-area`/`@property` were not stated by the guide, so the plan relies on `@supports` feature queries rather than version assumptions.

---

## R9. Browser-tab title and description (FR-007)

**Verified**: `App.jsx` sets `document.title = "PalmX Software"` once on mount, which would overwrite per-route titles, and `index.html`'s static `<title>` is "Palm-X" (inconsistent with the "PalmX" brand).

**Decision**: Remove that effect; add a tiny `PageMeta` component rendered inside `<BrowserRouter>` that, on every location change, updates `document.title` and `meta[name="description"]` from the same `pages.json`. Only title/description are synchronised on the client (that is all FR-007 requires); `og:*`/`twitter:*` are server-only because only crawlers read them.

During the loading state (before `BrowserRouter` mounts) the tab shows the server-injected, route-correct title, so the first paint already has the right text.

---

## R10. Testing approach

**Verified**: Neither package has tests (`"test": "echo \"Error: no test specified\" && exit 1"`); `public/` has ESLint only. Node 22 is installed locally.

**Decision**: Use the built-in `node:test` runner and global `fetch` (no new dependencies):
- **Unit** the pure functions (route normalisation, escaping, region replacement, base-URL resolution).
- **Integration**: spawn `server.js` on a free `PORT`, `fetch` the three routes + edge paths, and assert on the returned HTML.
- Spinner: manual verification checklist in quickstart (reduced-motion, forced-colors, throttled network, SR) plus `npm run lint` in `public/`; no new browser-test framework for one component.

**Alternatives considered**: Jest/Vitest/Playwright (new dependencies and config for a three-route feature; rejected as disproportionate).

---

## Summary of decisions

| # | Decision |
|---|---|
| R1 | Server-side injection into the HTML the catch-all already returns |
| R2 | Shared `public/src/seo/pages.json` as the single source of truth |
| R3 | `SITE_URL` env (lazy read) with validated request-derived fallback |
| R4 | `express.static(..., { index: false })` so `/` reaches the handler |
| R5 | Inject between `<!-- seo:start/end -->` markers in the file currently served; do not change deployment |
| R6 | Normalise path; canonical `og:url`; unknown → site default, status unchanged |
| R7 | New 1200×630 share image at `assets/og-share.png`, served by an explicit `GET /og-share.png` route; `summary_large_image` |
| R8 | `<progress>`-based `Spinner` per Chrome guidance, CSS-variable API, brand colours, CSS-only delayed reveal |
| R9 | `PageMeta` keeps tab title/description in sync; drop the one-shot `document.title` effect |
| R10 | `node:test` + `fetch`, no new dependencies |
