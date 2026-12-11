# Feature Specification: Link-Share Previews & Branded Loading Spinner

**Feature Branch**: `001-og-tags-spinner-loader` (spec directory only; no git branch created)

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "add OG (Open Graph) tags to all the routes (/, /about, /services) and also replace the "Loading blueprint..." loading text with a Google-style (Chrome modern web guidance) spinner loader: https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/spinner"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Rich preview when a PalmX page link is shared (Priority: P1)

A PalmX team member, customer or partner pastes a link to a PalmX page into a chat, social post or email. The messaging or social platform shows a rich preview card (title, short description, image, site name) that is specific to the page being linked (home, About or Services), instead of a bare URL or a generic/empty card.

**Why this priority**: This is the primary, externally visible outcome of the request. Every shared link is a first impression of the company, and today none of the three pages provide any preview information beyond a single site-wide description.

**Independent Test**: Paste each of the three page URLs into a link-preview validator (or a messaging app that unfurls links) and confirm each shows the correct title, description and image for that page. This is testable without the spinner work.

**Acceptance Scenarios**:

1. **Given** the home page link (`/`), **When** it is shared on a platform that generates link previews, **Then** the preview shows the PalmX site name, a home-page-specific title and description, and a brand image.
2. **Given** the About page link (`/about`), **When** it is shared, **Then** the preview shows an About-specific title and description (different from the home page's), the same brand image treatment, and a link back to `/about`.
3. **Given** the Services page link (`/services`), **When** it is shared, **Then** the preview shows a Services-specific title and description (different from the other two pages), the brand image, and a link back to `/services`.
4. **Given** a platform whose preview crawler does not run page scripts, **When** it fetches any of the three page links, **Then** the correct page-specific preview information is still available to it (the preview does not depend on the page finishing loading in a browser).

---

### User Story 2 - Polished loading indicator on first visit (Priority: P2)

A visitor opens PalmX. While the site's content is being fetched, they see a clean, centered, animated circular spinner (in the style of the Chrome modern web guidance spinner) instead of the plain text "Loading blueprint...". When the content is ready, the spinner disappears and the page appears.

**Why this priority**: It is a visible quality improvement for every first-time visitor, and it is a small, self-contained change, but it affects only the brief loading moment and does not change what is shared or discovered.

**Independent Test**: Open the site with network throttling (or a slowed content request) and confirm the spinner shows in place of the old text, is centered, animates, and is replaced by the page when loading completes. Testable without the sharing work.

**Acceptance Scenarios**:

1. **Given** a visitor opens any PalmX page and the site content has not finished loading, **When** the page first renders, **Then** an animated circular spinner is shown and the text "Loading blueprint..." is not shown anywhere.
2. **Given** the spinner is visible, **When** the site content finishes loading, **Then** the spinner is removed and the full page is displayed without visual flicker or layout jump.
3. **Given** a visitor uses a screen reader, **When** the spinner is displayed, **Then** the loading state is announced as "Loading" and is identifiable as an in-progress, indeterminate activity.
4. **Given** a visitor has reduced-motion enabled in their system settings, **When** the spinner is displayed, **Then** the animation is calmer (slower, simplified) but still conveys that work is in progress.
5. **Given** a visitor uses a high-contrast / forced-colors display mode, **When** the spinner is displayed, **Then** it remains clearly visible.

---

### User Story 3 - Sensible previews for any other address on the site (Priority: P3)

Someone shares a link to an address on the PalmX site that is not one of the three known pages (for example a mistyped path or a future page). The preview still shows valid, on-brand site-level information rather than being empty or broken.

**Why this priority**: A safety net. It protects brand presentation for unexpected links but affects few real-world shares.

**Independent Test**: Request an unknown path and confirm the preview information falls back to the site-wide defaults.

**Acceptance Scenarios**:

1. **Given** a link to a path that is not `/`, `/about` or `/services`, **When** it is shared, **Then** the preview shows the site-wide default title, description and brand image.

---

### Edge Cases

- **Slow or failed content load**: If site content never loads (for example, the content request fails), the visitor currently sees the loading state indefinitely. This feature does not change failure behavior (see Assumptions); the spinner replaces the text only.
- **Fast loads**: When content loads almost instantly, the spinner must not produce a distracting flash; it should either be imperceptible or appear only briefly without layout shift.
- **Language switching**: The site supports English and German. Switching language after the page has loaded must not re-show the loading spinner for the whole page, and link previews describe the default (English) content unless a language is encoded in the link.
- **Trailing slashes and letter case**: Links such as `/about/` or `/About` should receive the same preview information as `/about`.
- **Image unreachable or too small**: If the preview image cannot be fetched, the preview should degrade to a text-only card rather than showing a broken image; the image must be large enough that platforms show a large-card preview rather than a tiny thumbnail.
- **Very small screens**: The spinner must remain fully visible and centered at narrow widths and must not be clipped or cause horizontal scrolling.

## Requirements *(mandatory)*

### Functional Requirements

**Link-share previews**

- **FR-001**: Each of the three site pages (`/`, `/about`, `/services`) MUST expose its own link-preview information: a title, a description, a preview image, the page's canonical address, the site name and a content type.
- **FR-002**: The title and description MUST be unique per page and MUST accurately describe that page's purpose.
- **FR-003**: Link-preview information MUST be present in the page response itself so that crawlers that do not run page scripts receive it.
- **FR-004**: Preview image and page address values MUST be complete, absolute web addresses (not relative paths) so that external platforms can resolve them.
- **FR-005**: Preview information for the home page MUST be the site-wide default; any path that is not one of the three known pages MUST fall back to the same site-wide default.
- **FR-006**: The preview image MUST have dimensions suitable for large-card previews and MUST include alternative text describing it.
- **FR-007**: The existing page title and description shown to browser users MUST remain consistent with the link-preview title and description for the same page, and MUST update when a visitor navigates between pages inside the site.
- **FR-008**: Link-preview information MUST also be compatible with platforms that use the Twitter/X card format, so the same title, description and image are used there.
- **FR-009**: Adding a new page in the future MUST require only supplying that page's preview values in one central place, not duplicating tag markup per page.

**Loading spinner**

- **FR-010**: The text "Loading blueprint..." MUST be removed and replaced by an animated circular spinner shown whenever the site's initial content is loading.
- **FR-011**: The spinner MUST follow the Chrome modern web guidance spinner pattern referenced in the request, including its indeterminate semantics and its accessible name "Loading".
- **FR-012**: The spinner MUST be visually centered in the viewport (horizontally and vertically) while loading, using the site's brand-appropriate colors.
- **FR-013**: The spinner MUST respect the visitor's reduced-motion preference by presenting a calmer animation instead of the full-motion version.
- **FR-014**: The spinner MUST remain visible in forced-colors / high-contrast display modes.
- **FR-015**: The spinner MUST degrade gracefully (still showing a rotating or static ring) in browsers that lack support for the newest styling features it uses.
- **FR-016**: The spinner MUST be reusable so that it can be used for other loading states in the site later without being rewritten.

### Key Entities

- **Page Preview Profile**: The set of share-preview values for one page: title, description, image, image alternative text, canonical address, content type and site name. There is one profile per known page plus one site-wide default.
- **Site Default Profile**: The fallback Page Preview Profile used for the home page and for any unrecognized address.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the three known pages (`/`, `/about`, `/services`) produce a complete, valid link preview (title, description, image, address, site name) in at least three independent link-preview validators or messaging platforms.
- **SC-002**: The three pages' preview titles are all different from one another, and the three descriptions are all different from one another.
- **SC-003**: For each known page, the preview information is retrievable from a single plain request without running page scripts (verified by fetching the page with a non-scripting client and finding all required values).
- **SC-004**: The phrase "Loading blueprint..." appears nowhere in the shipped site, and the spinner is displayed on 100% of initial loads while content is pending.
- **SC-005**: The spinner passes an automated accessibility check with no new violations and is announced as "Loading" by at least one major screen reader.
- **SC-006**: With reduced-motion enabled, the full-motion animation is not shown; with forced-colors enabled, the spinner remains visible. Both are confirmed by manual check.
- **SC-007**: Replacing the loading text with the spinner introduces no visible layout shift when the page content appears.

## Assumptions

- **Scope of pages**: "All the routes" means the three routes currently defined in the site: `/`, `/about` and `/services`. The "Show Cases" navigation entry does not currently map to a defined route and is out of scope.
- **Public site address**: The repository does not record the production domain. Absolute addresses for previews are assumed to come from a single configurable site address, defaulting to the address the page was requested from if none is configured.
- **Preview copy**: Page-specific titles and descriptions are not provided in the request. Draft copy will be written from the existing site description ("We develop services, tools, and systems to provide patients and staff with up-to-date software.") and existing site content, and is subject to owner review before release.
- **Preview image**: The existing PalmX brand artwork already in the project will be used as the share image; a dedicated, purpose-made share image can replace it later without further changes.
- **Brand name**: The brand is presented as "PalmX" in preview titles and site name, matching the site content and the app title; the current "Palm-X" browser tab title in the page shell is treated as an inconsistency to be aligned.
- **Language**: Link previews use the default English content. German is not given separate preview values in this iteration because the language is a visitor setting, not part of the page address.
- **Search-engine indexing**: The site currently tells search engines not to index it. That setting is deliberate unless the owner says otherwise and is out of scope; link-preview tags do not depend on it.
- **Failure handling**: Behavior when site content fails to load is unchanged by this feature; only the loading visual is replaced. Showing an error state is a separate, future improvement.
- **Browser support**: The spinner targets current evergreen browsers, with graceful fallback (FR-015) elsewhere.
- **Dependencies**: Relies on the existing production-serving setup being able to return per-page preview information in the page response (FR-003), which is to be confirmed during planning.
