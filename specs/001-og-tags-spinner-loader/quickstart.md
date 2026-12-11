# Quickstart: Validating Link-Share Previews & Branded Loading Spinner

**Feature**: `001-og-tags-spinner-loader` | **Spec**: [spec.md](./spec.md) | **Contracts**: [page-head](./contracts/page-head.md), [spinner](./contracts/spinner-component.md) | **Data**: [data-model.md](./data-model.md)

A runnable validation guide. It contains no implementation; build steps live in `tasks.md` (created by `/speckit-tasks`). Run these after implementation.

## Prerequisites

- Node 22+ and npm. Dependencies installed in both places:
  ```bash
  npm install                 # repo root (server)
  npm --prefix public install # Vite client
  ```
- Port `5611` free (any free port works; shown below to avoid clashing with the usual `5605`).
- `.env` is **not** required for these checks (SMTP/SendGrid values are only used by `/api/contact-us`).

## 1. Automated checks

```bash
npm test                        # node:test: unit + spawned-server integration
npm --prefix public run lint    # ESLint on the client
```

**Expected**: all tests pass; lint reports no new errors in `Spinner.jsx`, `PageMeta.jsx`, `App.jsx`.

The test suite covers (see contracts): path normalisation table, escaping, invariants 1–6 of the page-head contract, `pages.json` schema + uniqueness + route/asset existence (data-model validation rules), and that `GET /` is injected (research R4).

## 2. Preview tags without JavaScript (US1, FR-003, SC-003)

```bash
SITE_URL=https://palmx.example PORT=5611 node server.js &
for p in / /about /services; do
  echo "== $p"
  curl -s "http://localhost:5611$p" | grep -E '<title>|name="description"|og:(title|description|url|image")|twitter:card'
done
```

**Expected** for each of the three paths: a distinct `<title>` and description; `og:url` = `https://palmx.example` + the path (`/` for home); `og:image` = `https://palmx.example/og-share.png`; `twitter:card` = `summary_large_image`. Exactly one of each tag (no duplicate `<title>`).

## 3. Normalisation and fallback (US3, edge cases)

```bash
for p in /about/ /About "/about?utm_source=x" /nope /about/team; do
  printf '%-22s ' "$p"; curl -s "http://localhost:5611$p" | grep -o 'og:url" content="[^"]*"'
done
```

**Expected**: `/about/`, `/About`, `/about?utm_source=x` → `…/about`; `/nope` and `/about/team` → site root (default profile). All return HTTP 200 (`curl -s -o /dev/null -w '%{http_code}\n' …`).

## 4. Host-header safety (research R3)

```bash
kill %1; PORT=5611 node server.js &     # no SITE_URL
curl -s -H 'Host: evil"><script>alert(1)</script>' http://localhost:5611/about | grep -c '<script>alert'
curl -s http://localhost:5611/about | grep -o 'og:url" content="[^"]*"'
```

**Expected**: first command prints `0` (malicious host never reflected); second shows `http://localhost:5611/about` (valid request-derived fallback).

## 5. Share image, static assets and API

```bash
curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}B\n' http://localhost:5611/og-share.png
curl -s http://localhost:5611/og-share.png | file -          # expect: PNG image data, 1200 x 630
curl -s http://localhost:5611/robots.txt | head -2
curl -s "http://localhost:5611/api/site-data?lang=EN" | head -c 80
```

**Expected**: `200 image/png` with a PNG of 1200×630 (never `text/html`: this is what crawlers fetch for `og:image`); `robots.txt` still plain text; the API returns JSON, not HTML.

> **Pre-existing, not changed by this feature**: with the server as committed, Vite static files such as `/favicon.svg` and `/Assets/*.png` return `200 text/html` (the catch-all) because they live in `public/public/` and the server only serves `public/`. That is why the share image has its own route. Verify the same for your deployment once the build-output path is confirmed.

## 6. Spinner (US2): manual matrix

Start the client dev server (`npm --prefix public run dev`) or the production-style setup, then in Chrome DevTools:

| Scenario | How | Expected |
|---|---|---|
| Spinner shows, text gone | Network tab → throttle to *Slow 3G*, or block `/api/site-data`, then reload | Centered rotating ring; `Loading blueprint...` appears nowhere (SC-004) |
| Replaced cleanly | Unblock the request | Page appears with no visible jump (SC-007) |
| Fast load | No throttling, reload | No visible spinner flash (reveal delay) |
| Reduced motion | Rendering panel → *Emulate CSS prefers-reduced-motion: reduce* | Slower, steady arc; no growing/shrinking (FR-013) |
| Forced colours | Rendering panel → *Emulate CSS forced-colors: active* | Ring still visible (FR-014) |
| Fallback: no `border-area` | In DevTools, temporarily override with the `@supports not` branch or test in a browser lacking it | Ring still hollow via mask (FR-015) |
| Screen reader | VoiceOver (⌘F5) while throttled | Announced as "Loading" (progress/busy indicator) (SC-005) |
| Narrow screen | Device toolbar at 320 px | Fully visible, centered, no horizontal scroll |
| Accessibility audit | Lighthouse → Accessibility | No new violations (SC-005) |

## 7. Tab title follows navigation (FR-007)

With the app loaded, click between Home, About and Services (or edit the URL history).

**Expected**: the browser tab title and `meta[name=description]` change to match the table in the data model and equal what the server returned for a hard reload of the same path.

## 8. Real platforms (SC-001): post-deploy only

Needs a publicly reachable URL with `SITE_URL` set. Paste each of `/`, `/about`, `/services` into:

- Facebook Sharing Debugger (scrape again after changes)
- LinkedIn Post Inspector
- A generic validator (for example opengraph.xyz) and X/Slack/WhatsApp/iMessage unfurl

**Expected**: correct page-specific title, description and large image on at least three of them (SC-001). Caches on these platforms are long; use each tool's re-scrape option after any change.

## Cleanup

```bash
kill %1 2>/dev/null   # stop the background server started above
```

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `/` shows the old title/no OG tags but `/about` works | `express.static` still answering `/` → `{ index: false }` missing (research R4) |
| Duplicate `<title>` in the response | `<!-- seo:start/end -->` markers missing or malformed in the served HTML (the server then sends the file unmodified and logs a warning) |
| `og:url` shows `localhost` in production | `SITE_URL` not set (or set after the first request in an env that loads it late) |
| Spinner is a plain rotating ring | Browser lacks `@property`; expected fallback (FR-015) |
| Spinner invisible in high-contrast mode | `forced-colors` block missing |
