# Implementation Plan: PalmX theme palette

**Branch**: `002-palmx-theme-palette` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

## Summary
Replace the yellow/dark theme with the PalmX palette (burgundy, charcoal, ivory, sand, palm green). Declare semantic tokens once in `index.css`, alias the old variable names, migrate each component's CSS by surface (light content vs dark hero), and recolour the dune scene through `dunes/config.js` and its CSS gradient. See [research.md](research.md).

## Technical Context
**Language/Version**: JavaScript (React 19, Vite 7), plain CSS + Bootstrap 5.3 (CDN)
**Primary Dependencies**: none added
**Storage**: N/A
**Testing**: `node --test` (root), manual visual check, contrast table in contracts/
**Target Platform**: modern browsers, mobile and desktop
**Project Type**: web application (Express serves `public/`)
**Performance Goals**: dune scene unchanged (60 fps, ~0.2 ms JS)
**Constraints**: AA contrast; Bootstrap `!important` rules may need overriding
**Scale/Scope**: ~14 CSS files, 3 routes

## Constitution Check
`.specify/memory/constitution.md` is still the unfilled template, so there are no gates. PASS (nothing to violate). Post-design: unchanged.

## Project Structure
```text
specs/002-palmx-theme-palette/  spec.md plan.md research.md data-model.md quickstart.md contracts/theme-tokens.md
public/src/index.css                         tokens + aliases + .btn-primary-contrast
public/src/App.css, Components/*/*.css       migrate to tokens
public/src/Components/ParticleJsContainer/   ParticleJsContainer.css, dunes/config.js (PALETTE)
public/index.html                            theme-color meta, if present
```
**Structure Decision**: CSS-only change on the existing web app; no new files in `src`.

## Phases
1. Tokens + aliases in `index.css`; buttons (`.btn-primary-contrast`, hover #762F40).
2. Light content: ServiceGrid, ServiceCard, ShowCases, Footer, BackToTop, Testimonials; headings #171719, text #444, dividers #E5DED8.
3. Dark surfaces: Navbar, HomeSlider, ContactUsForm, TypeWriter, Toast icons use sand / ivory.
4. Dune scene recolour; verify performance unchanged.
5. Remove aliases and dead tokens; run the quickstart.

## Complexity Tracking
None.
