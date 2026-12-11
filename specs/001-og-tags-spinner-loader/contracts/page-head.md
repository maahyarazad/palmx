# Contract: Injected Page Head (HTTP / HTML)

**Feature**: `001-og-tags-spinner-loader` | **Requirements**: FR-001 – FR-009 | **Data**: [data-model.md](../data-model.md)

This is the externally observable contract of the page handler: what a crawler or browser receives for `GET <path>`. It is the basis for the integration tests and quickstart checks.

## Request → response

| Aspect | Contract |
|---|---|
| Method / path | `GET` (and `HEAD`) on any path not claimed by `/api/*` or by a real static file |
| Status | `200` for every path (unchanged from today; unknown paths are **not** 404'd) |
| `Content-Type` | `text/html; charset=utf-8` |
| Body | The same HTML document as today, with only the region between `<!-- seo:start -->` and `<!-- seo:end -->` replaced |
| Scripts required | **None.** All tags are in the initial response body (FR-003) |
| Static files | Real files under `public/` are still served by static middleware, **except** that a directory-index request for `/` is **not** answered by static (`index: false`), and `GET /index.html` (a real file) is routed through the page handler first so it also carries the tags (treated as an unknown path, i.e. the site default) |
| Share image | `GET /og-share.png` → `200 image/png`, body = `assets/og-share.png` (1200×630), `Cache-Control: public, max-age=86400`. Registered before the page handler so it is never answered with HTML |

## Path normalisation (applied before lookup)

1. Drop `?query` and `#fragment`.
2. Lowercase.
3. Collapse repeated slashes; remove a trailing slash unless the path is `/`.
4. If the result is a key of `routes` → that route; otherwise → site default.

| Request | Canonical path used | Profile |
|---|---|---|
| `/` | `/` | default |
| `/about`, `/about/`, `/About`, `/about?utm=x` | `/about` | `routes['/about']` over default |
| `/services`, `/Services/` | `/services` | `routes['/services']` over default |
| `/nope`, `/about/team` | `/` | default |

## Rendered region (exact tag set)

For a resolved profile with `baseUrl`, `url`, `imageUrl` as defined in the data model. Every interpolated value is HTML-attribute-escaped (`& < > " '`).

```html
<!-- seo:start -->
<title>{title}</title>
<meta name="description" content="{description}" />
<meta property="og:site_name" content="{site.name}" />
<meta property="og:type" content="{site.type}" />
<meta property="og:locale" content="{site.locale}" />
<meta property="og:title" content="{title}" />
<meta property="og:description" content="{description}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="{imageUrl}" />
<meta property="og:image:secure_url" content="{imageUrl}" />   <!-- only when imageUrl is https -->
<meta property="og:image:type" content="{image.type}" />
<meta property="og:image:width" content="{image.width}" />
<meta property="og:image:height" content="{image.height}" />
<meta property="og:image:alt" content="{image.alt}" />
<meta name="twitter:card" content="{site.twitterCard}" />
<meta name="twitter:title" content="{title}" />
<meta name="twitter:description" content="{description}" />
<meta name="twitter:image" content="{imageUrl}" />
<meta name="twitter:image:alt" content="{image.alt}" />
<!-- seo:end -->
```

### Invariants (testable)

1. Exactly one `<title>`, one `meta[name=description]`, one `og:title`, one `og:url`, one `og:image` in the response (no duplicates left from the static fallback).
2. `og:title` equals `<title>` text; `og:description` equals `meta[name=description]`; `twitter:*` mirror `og:*` (FR-007, FR-008).
3. `og:url` and `og:image` are absolute (`^https?://`) (FR-004).
4. `/`, `/about`, `/services` return pairwise different titles and descriptions (SC-002).
5. `og:url` ends with the canonical path, never with the raw request spelling (`/About/` → `…/about`). Unknown paths → `og:url` is the site root.
6. Output is escaped: a title containing `"><script>` renders as `&quot;&gt;&lt;script&gt;` and creates no new element.

## Base URL resolution

1. `process.env.SITE_URL` (read per request; trailing `/` stripped). Must match `^https?://[^\s/]+$` after stripping, otherwise ignored with a warning.
2. Else `proto` = first token of `X-Forwarded-Proto` if it is `http`/`https`, else `http`; `host` = `Host` header **only if** it matches `^[A-Za-z0-9.-]+(:\d{1,5})?$`, otherwise `localhost`.

## Failure behaviour (fail-safe)

| Condition | Behaviour |
|---|---|
| Markers missing in the HTML file | Send the file unmodified; `console.warn` once per template version |
| HTML file unreadable | `500` with the same JSON-ish error style as other handlers (`{ error: ... }`), logged |
| `pages.json` invalid/missing at startup | Process fails fast at `require` time (a deploy-time error, not a per-request one) |
| Image file missing | Page still renders complete text tags; asset presence is checked by tests, not at runtime |

## Client-side counterpart (browser tab only)

`PageMeta` sets `document.title` and `meta[name=description]` from the same JSON on every route change. It does **not** write `og:*`/`twitter:*` (crawlers never run it). Output must equal the server-rendered title/description for the same canonical path.
