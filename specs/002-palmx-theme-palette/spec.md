# Feature Specification: PalmX theme palette

**Branch**: `002-palmx-theme-palette` | **Status**: Draft

## User Scenarios & Testing

### User Story 1 - Brand palette on every page (P1)
A visitor sees one consistent burgundy / charcoal / ivory / sand look on /, /about and /services.
**Acceptance**: no yellow (#F2C14E, #FFD166, #ffa407) or leftover mint/pink accents remain; primary buttons are #5C2330 with #762F40 hover.

### User Story 2 - Light content, readable text (P1)
Content sections use #FFFFFF or #F7F4F1 backgrounds, headings #171719, body text #444444, dividers #E5DED8.
**Acceptance**: every text/background pair meets WCAG AA (4.5:1 body, 3:1 large text and UI).

### User Story 3 - Hero keeps its atmosphere (P2)
The animated dune hero stays dark but is recoloured to charcoal / burgundy / sand; text and links on it use sand and ivory.

## Requirements
- **FR-001** Define the palette once as CSS custom properties in `public/src/index.css`.
- **FR-002** Replace hard-coded colours in component CSS with those tokens.
- **FR-003** Burgundy MUST NOT be used as text or accent on dark surfaces (contrast 1.48:1); use sand there.
- **FR-004** Palm green is decorative only (3.8–4.2:1 on white/ivory, below AA for text).
- **FR-005** The dunes scene palette (GLSL constants and CSS gradient) is recoloured without changing its performance.
- **FR-006** Work happens on branch `002-palmx-theme-palette`; no logic or layout changes.

## Success Criteria
- 0 occurrences of the old accent hex values in `public/src`.
- All pairs in the contract table pass AA.
- `npm test` still passes; visual check of /, /about, /services at 390 px and 1440 px.

## Assumptions
- Light-content / dark-hero model (see research.md); the user's table lists white and ivory backgrounds, so the old all-dark page changes.
