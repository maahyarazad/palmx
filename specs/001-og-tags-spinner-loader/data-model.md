# Data Model: Link-Share Previews & Branded Loading Spinner

**Feature**: `001-og-tags-spinner-loader` | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

There is no database. The only data is a static JSON file and one image. The spinner has no data (its contract is in [contracts/spinner-component.md](./contracts/spinner-component.md)).

## Storage

`public/src/seo/pages.json`, validated by [contracts/pages.schema.json](./contracts/pages.schema.json). Imported by the client at build time and `require`d by the server (research R2).

## Entities

### Site

Brand-level values shared by every page.

| Field | Type | Rules | Example |
|---|---|---|---|
| `name` | string | required, 1–60 chars | `PalmX` |
| `locale` | string | required, `xx_XX` form (Open Graph style) | `en_US` |
| `type` | string | required, Open Graph type | `website` |
| `twitterCard` | string | required, `summary` or `summary_large_image` | `summary_large_image` |

### Image

| Field | Type | Rules | Example |
|---|---|---|---|
| `path` | string | required; site-relative, starts with `/`; resolved to an absolute URL at request time (FR-004); must be a route the server answers with the image (currently `/og-share.png`, backed by `assets/og-share.png`) | `/og-share.png` |
| `width` | integer | required, ≥ 600 (large-card eligibility); target 1200 | `1200` |
| `height` | integer | required; target 630 | `630` |
| `type` | string | required, MIME type | `image/png` |
| `alt` | string | required, 1–420 chars (FR-006) | `PalmX logo with the tagline Empowering Innovation on a white background` |

### Page Preview Profile

The set of share-preview values for one page (spec Key Entity). Stored as `default` (complete) and as partial overrides under `routes`.

| Field | Type | Rules |
|---|---|---|
| `title` | string | required in `default`; ≤ 60 chars; unique across `default` and every route (SC-002) |
| `description` | string | required in `default`; 50–160 chars; unique across profiles (SC-002) |
| `image` | Image | required in `default`; optional override per route |

### Site Default Profile

`default`: the Page Preview Profile used for `/` **and** any unrecognised path (FR-005, User Story 3).

### Resolved Profile (runtime only, not stored)

What the server renders for one request. Never persisted.

| Field | Derivation |
|---|---|
| `canonicalPath` | Normalised request path if it is a key of `routes`, otherwise `/` |
| `title` / `description` / `image` | `routes[canonicalPath]` fields over `default` fields |
| `url` | `baseUrl + canonicalPath` (root → `baseUrl + '/'`) |
| `imageUrl` | `baseUrl + image.path` |
| `baseUrl` | `SITE_URL` (trailing slash stripped) → else validated `proto://host` from the request (research R3) |

## Initial Content (DRAFT: pending owner review, per spec Assumptions)

Derived from the existing site description and slider text; wording is the owner's to approve.

| Key | Title (≤ 60) | Description (50–160) |
|---|---|---|
| `default` (`/`) | `PalmX Software` | `We develop services, tools, and systems to provide patients and staff with up-to-date software.` |
| `/about` | `About Us – PalmX` | `Learn who PalmX is and how our team builds up-to-date software for patients and staff.` |
| `/services` | `Services – PalmX` | `Explore PalmX services: websites, Android and iOS applications, and custom systems for patients and staff.` |

`default.image` = `/og-share.png`, 1200×630, `image/png`, alt `PalmX logo with the tagline Empowering Innovation on a white background`.

## Validation Rules (enforced by tests, see quickstart)

1. `pages.json` validates against the schema.
2. All titles are pairwise distinct; all descriptions are pairwise distinct (SC-002).
3. Every `routes` key starts with `/`, is lowercase, has no trailing slash, and (guard against drift) corresponds to a `<Route path>` in `App.jsx`.
4. The file behind `image.path` exists (`assets/og-share.png` for `/og-share.png`) and is 1200×630 (catches typos and a missing asset).

## State / Lifecycle

None: values are static and read at request time. Template HTML is cached in memory and refreshed when the file's mtime changes (research R5).
