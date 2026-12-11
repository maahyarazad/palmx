# Research: PalmX theme palette

## D1. Surface model: dark hero, light content
**Decision**: Hero (`HomeSlider` over the fixed dune scene), navbar-over-hero and the contact form stay on dark surfaces; ServiceGrid, ShowCases and other content sit on white / ivory panels.
**Rationale**: the supplied table assigns white and ivory as backgrounds and charcoal as heading colour, which only works on light surfaces. The animated hero is the site's signature and is dark by construction.
**Alternatives**: all-light page (drops the dune scene, large design change); all-dark with sand text (ignores the user's table).

## D2. Two accent tokens
**Decision**: `--color-primary` (burgundy) on light surfaces, `--color-accent` (sand) on dark surfaces.
**Rationale** (WCAG, measured): white on burgundy 12.08, white on hover 9.33, charcoal on white 17.90, #444 on white 9.74, #444 on ivory 8.89, burgundy on ivory 11.03, sand on charcoal 10.87, ivory on charcoal 16.34, sand on burgundy 7.34. Burgundy on charcoal is 1.48, so burgundy cannot be the link/hover colour in the navbar or form.
**Alternatives**: one accent everywhere (fails on dark).

## D3. Palm green decorative only
**Decision**: dividers, icons, small ornaments; never body text.
**Rationale**: 4.15:1 on white and 3.79:1 on ivory fail 4.5:1 for text.

## D4. Keep legacy variable names as aliases
**Decision**: add semantic `--color-*` tokens and point `--primary-contrast-color`, `--primary-color`, etc. at them, then migrate components surface by surface.
**Rationale**: ~25 usages across 12 CSS files; aliasing keeps each commit small and reversible. Remove the aliases at the end.

## D5. Dune scene recolour
**Decision**: change `PALETTE` in `dunes/config.js` (it feeds the GLSL constants) to charcoal-based values with a faint burgundy haze and sand dust, and update the CSS gradient/vignette in `ParticleJsContainer.css`.
**Rationale**: single source of truth already exists; no shader change, no performance impact. `dunes-glsl-architecture.pdf` mentions the palette only as config, so it stays valid.

## D6. Hard-coded colours
**Decision**: replace `white`, `#333`, `#ddd`, `rgb(23,23,23)`, `red` etc. with tokens by role (text, border, surface). Keep error red for validation messages only.
**Rationale**: the user's table covers text, borders, backgrounds and hover; error colour is out of its scope.
