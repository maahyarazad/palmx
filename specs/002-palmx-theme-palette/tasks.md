---
description: "Task list for the PalmX theme palette"
---

# Tasks: PalmX theme palette

**Input**: `specs/002-palmx-theme-palette/` (plan.md, spec.md, research.md, data-model.md, contracts/theme-tokens.md, quickstart.md)
**Tests**: not requested; validation is the grep + contrast + visual checks in quickstart.md. All paths are relative to the repo root; `src` means `public/src`.
**Format**: `- [ ] ID [P] [Story] Description with path` (`[P]` = different file, no dependency on an unfinished task).

## Phase 1: Setup
- [X] T001 Confirm the current branch is `002-palmx-theme-palette` and record baseline greps (old accents `f2c14e|ffd166|ffa407|06d6a0|ef476f`, raw hex per CSS file) in a scratch note, not in the repo
- [X] T002 [P] Check `public/index.html` for a `theme-color` meta; add `<meta name="theme-color" content="#171719">` if missing

## Phase 2: Foundational (blocks all stories)
- [X] T003 Replace the `:root` block in `src/index.css` with the tokens from `data-model.md` (`--color-primary #5C2330`, `-primary-hover #762F40`, `-secondary #171719`, `-text #444444`, `-bg #FFFFFF`, `-bg-alt #F7F4F1`, `-border #E5DED8`, `-accent #D8C7B5`, `-decor #71816D`, `-on-primary #FFFFFF`, `-on-dark #F7F4F1`)
- [X] T004 In `src/index.css` add the temporary legacy aliases (`--primary-color`→secondary, `--primary-contrast-color`→primary, `--primary-contrast-color-1`→primary-hover, `--logo-secondary-collor`→primary); keep `--secondary-contracts-color` and `--third-contracts-color` until T030 confirms they are unused
- [X] T005 In `src/index.css` set `body` colour to `var(--color-text)` and background to `var(--color-bg)`, headings (`h1`–`h6`) to `var(--color-secondary)`, and add helper classes `.surface-light` (bg), `.surface-alt` (bg-alt) and `.surface-dark` (secondary background, `--color-on-dark` text, links `--color-accent`)

**Checkpoint**: app still builds; look unchanged except alias values.

## Phase 3: User Story 1 - Brand palette on every page (P1) 🎯 MVP
**Goal**: burgundy primary buttons with #762F40 hover and no leftover old accents.
**Independent test**: quickstart step 2 returns nothing; buttons are burgundy on /, /about, /services.
- [X] T006 [US1] Rewrite `.btn-primary-contrast` and its `:hover` in `src/index.css`: background `var(--color-primary)`, text `var(--color-on-primary)`, hover `var(--color-primary-hover)`, drop the white glow shadow, keep the 100 ms transition
- [X] T007 [P] [US1] Update `src/App.css`: toast icon fill to `var(--color-primary)`, `.close-iframe` background to `var(--color-primary)` with `color: var(--color-on-primary)` (fixes the invalid `color: dark`), `.fullscreen-iframe` background to `var(--color-bg)`
- [X] T008 [P] [US1] Update `src/Components/Spinner/Spinner.css`: default `--_color` fallback to `var(--color-primary)` on light and keep the track `#e2e5e7`→`var(--color-border)`; check the loader's backdrop in `src/App.jsx` for the colour it sits on
- [X] T009 [P] [US1] Update `src/Components/BackToTop/BackToTop.css`: background `var(--color-primary)`, text `var(--color-on-primary)`, hover `var(--color-primary-hover)`
- [X] T010 [P] [US1] Update `src/Components/HomeSlider/HomeSlider.css` `.get-started-button`: primary background, on-primary text, hover primary-hover (the existing hover rule repeats the base colour)
- [X] T011 [P] [US1] Update `src/Components/Ollama_Microphone/Ollama_Microphone.css`: icon colour and the `rgba(0,128,255,0.3)` blue to primary / accent tokens
- [X] T012 [P] [US1] Update `src/Components/TypeWriter/TypeWriter.css` colour to `var(--color-accent)` (dark surface)
- [X] T013 [US1] Sweep `src/**/*.jsx` for inline colours (`color: 'red'`, `'black'` in `Footer.jsx`, `ContactUsForm.jsx` button style, `FunctionalErrorBoundary.jsx`) and replace with tokens; keep error red for the boundary message

**Checkpoint**: MVP shippable; old accents gone.

## Phase 4: User Story 2 - Light content, readable text (P1)
**Goal**: white / ivory content sections, charcoal headings, #444 text, #E5DED8 dividers, AA contrast.
**Independent test**: scroll /, /about, /services; contract table pairs pass.
- [X] T014 [US2] In `src/Home.jsx` wrap the `section-1`, `section-2` and the second `ServiceGrid` containers in `surface-light` / `surface-alt` alternating panels (full-width wrapper around the existing `container`)
- [X] T015 [P] [US2] Apply the same panel wrappers in `src/Pages/About.jsx` and `src/Pages/Services.jsx`
- [X] T016 [P] [US2] Update `src/Components/ServiceGrid/ServiceGrid.css`: remove `aliceblue`, heading `var(--color-secondary)`, accent `var(--color-primary)`
- [X] T017 [P] [US2] Update `src/Components/ServiceCard/ServiceCard.css`: card background `var(--color-bg)` with `var(--color-border)` border, replace the primary→contrast gradient with `var(--color-bg-alt)` → primary hover treatment, keep text AA, error `red` stays
- [X] T018 [P] [US2] Update `src/Components/ShowCases/ShowCases.css`: translucent white and `rgba(0,0,0,0.8)` overlays to tokens, accent colour to primary
- [X] T019 [P] [US2] Update `src/Components/TestemonialCarousel/TestemonialCarousel.css`: light surface text `var(--color-text)`, border `var(--color-border)`, links `var(--color-primary)`
- [X] T020 [P] [US2] Update `src/Components/Footer/Footer.css`: `#333`, `#666`, `#111`, `#ddd` to text / border tokens, link hover primary; background `var(--color-bg-alt)` with `border-top` in `var(--color-border)`; the dark bottom bar uses `--color-secondary`
- [X] T021 [P] [US2] Audit `src/Components/ServiceDetail/` and `src/Components/CustomInputs/` for raw colours and migrate to tokens
- [X] T022 [US2] Verify every pair in `contracts/theme-tokens.md` on the rendered pages (DevTools contrast) and fix any failing pair

**Checkpoint**: content areas are light and readable.

## Phase 5: User Story 3 - Hero keeps its atmosphere (P2)
**Goal**: dark charcoal hero and dunes with sand/ivory text; burgundy never on dark.
**Independent test**: hero, navbar over hero and contact form readable; dune scene recoloured; 60 fps unchanged.
- [X] T023 [P] [US3] Update `src/Components/Navbar/Navbar.css`: transparent-over-hero state uses `--color-on-dark` text and `--color-accent` hover/active; scrolled/white state uses `--color-secondary` text and `--color-primary` hover; mobile drawer background `--color-bg`; replace `#ccc` and the `rgba(255,255,255,0.284)` surface
- [X] T024 [US3] Update `src/Components/HomeSlider/HomeSlider.css` text colours to `var(--color-on-dark)` and the highlighted word (`.highlighted-word`, class added in `HomeSlider.jsx`) to `var(--color-accent)`
- [X] T025 [P] [US3] Update `src/Components/ContactUsForm/ContactUsForm.css`: it sits on the dark scene, so inputs/labels use `--color-on-dark`, focus and underline `--color-accent`, submit button stays primary with on-primary text on a light card, or add a `surface-dark` card behind it; remove `gray` and bright blue
- [X] T026 [US3] Recolour `PALETTE` in `src/Components/ParticleJsContainer/dunes/config.js`: dark≈charcoal `[23,23,25]`, lit≈muted burgundy/taupe, sheen≈sand, haze≈dark burgundy-grey, dot≈ivory/sand; keep luminance contrast similar so the dunes stay readable
- [X] T027 [US3] Update `src/Components/ParticleJsContainer/ParticleJsContainer.css`: sky gradient from charcoal to a faint burgundy glow, vignette in charcoal; confirm `tests/dunes.test.js` still passes (palette values are not asserted, otherwise adjust)
- [X] T028 [US3] Run the app, capture screenshots of the hero at 390 px and 1440 px, compare brightness/contrast with the previous scene, tune T026 values

**Checkpoint**: all three stories work.

## Phase 6: Polish
- [X] T029 Remove the legacy aliases from `src/index.css` after migrating any remaining `var(--primary-*)` usages (`grep -rn "primary-contrast\|--primary-color\|logo-secondary" public/src`)
- [X] T030 Delete `--secondary-contracts-color` and `--third-contracts-color` if `grep` shows no usages
- [X] T031 Run quickstart steps 2–3: no old hex values, only allowed raw colours remain (error red, spinner track, GLSL palette)
- [X] T032 Run `npm test` at the repo root and `cd public && npm run build` and `npm run lint` (compare with the 42-problem baseline)
- [X] T033 Visual pass of `/`, `/about`, `/services` at 390 px and 1440 px; update the palette mention in `dunes-glsl-architecture.pdf` only if it quotes colours (it does not)

## Dependencies & Order
- Phase 1 → Phase 2 (T003–T005) → stories → Phase 6.
- US1 and US2 are independent after Phase 2; US3 depends only on Phase 2 (T023–T025 can run alongside US1/US2). T014 precedes T015–T021 visually but touches different files.
- Within files: T006 before T013; T026 before T027/T028.

## Parallel examples
- US1: T007, T008, T009, T010, T011, T012 together.
- US2: T015–T021 together after T014.
- US3: T023 and T025 together; T026 and T027 are sequential.

## Strategy
MVP = Phase 1–3 (tokens, buttons, old accents gone). Then US2 (light content), then US3 (hero/dunes), then Polish. Commit after each phase on `002-palmx-theme-palette`.
