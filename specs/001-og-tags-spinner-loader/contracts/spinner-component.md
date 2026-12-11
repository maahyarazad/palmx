# Contract: Spinner Component

**Feature**: `001-og-tags-spinner-loader` | **Requirements**: FR-010 – FR-016 | **Pattern source**: Chrome modern web guidance, *Spinner* (https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/spinner)

Files: `public/src/Components/Spinner/Spinner.jsx`, `Spinner.css`.

## Components

### `<Spinner />`

Reusable indeterminate spinner (FR-016).

| Prop | Type | Default | Notes |
|---|---|---|---|
| `label` | string | `"Loading"` | Becomes `aria-label`; the accessible name required by FR-011 |
| `className` | string | `""` | Appended to `loading-spinner` |
| `style` | object | `undefined` | Typically used to set the CSS custom properties below |

Rendered DOM (single element, **no `value` attribute** so it is implicitly indeterminate, which assistive technology announces correctly):

```html
<progress class="loading-spinner" aria-label="Loading"></progress>
```

### `<FullPageSpinner />`

Used by `App.jsx` in place of `<div>Loading blueprint...</div>` (FR-010, FR-012).

```html
<div class="loading-screen"><progress class="loading-spinner" aria-label="Loading"></progress></div>
```

- `.loading-screen`: `position: fixed; inset: 0; display: grid; place-items: center;` (centered, cannot be clipped, replacing it causes no layout shift: SC-007).
- Reveal delay: the wrapper starts invisible and becomes visible after ~200 ms via a zero-duration CSS animation with a delay. Loads faster than that never show a spinner (spec Edge Case "Fast loads").

## CSS custom property API (set on `.loading-spinner` or an ancestor)

| Property | Default | Meaning |
|---|---|---|
| `--size` | `40px` | Width and height |
| `--thickness` | `2px` | Ring thickness (guide default; the site may choose a larger value, e.g. `4px`, for visibility) |
| `--spinner-color` | `var(--primary-contrast-color, #ffa407)` | Arc colour (brand accent) |
| `--track-color` | `#e2e5e7` | Background ring |
| `--spinner-duration` | `1.5s` | One rotation |
| `--spinner-timing` | `linear` | Rotation easing |

Internal (not part of the API): `--arc-start`, `--arc-end` (registered `@property` angles), `--progress-dash-animation`, `--_from`, `--_to`, `--_used-spinner-duration`.

## Required behaviours

| Concern | Behaviour | Requirement |
|---|---|---|
| Native bar hidden | `::-webkit-progress-bar`, `::-webkit-progress-value`, `::-moz-progress-bar`, `::slider-fill` set to `display:none; background:none` on `:indeterminate` | FR-011 |
| Ring | `conic-gradient` arc over track colour, hollowed with `background-clip: border-area` + transparent border | FR-010 |
| Motion | Rotation via the `rotate` property; arc grows/shrinks by animating `--arc-start/--arc-end` | FR-010 |
| Reduced motion | `@media (prefers-reduced-motion: reduce)`: rotation duration 6 s, dash animation removed, arc fixed (~158°), spinner stays visible so activity is still conveyed | FR-013 |
| Forced colours | `@media (forced-colors: active)`: `forced-color-adjust: none`, arc = `CanvasText`, track = `Canvas` (otherwise gradients vanish and the spinner disappears) | FR-014 |
| No `@property` | Registration ignored → plain rotation, no JS | FR-015 |
| No `border-area` | `@supports not (background-clip: border-area)` fallback uses `mask-image: radial-gradient(farthest-side, transparent var(--clip-boundary), black var(--clip-boundary))` with `--clip-boundary: calc(100% - var(--thickness))`, `border: 0`; the guide's snippet has no selector, so it must be wrapped in the spinner selector | FR-015 |
| Accessible name | `aria-label="Loading"`; no `role`/`aria-live` additions beyond the guide | FR-011, SC-005 |
| Text removed | The string `Loading blueprint...` must not appear anywhere in `public/src` or the build output | FR-010, SC-004 |

## Out of scope

Determinate progress (progress ring), error/timeout state if site content never loads (spec Assumptions: failure handling unchanged), delayed announcements for screen readers beyond the guide's semantics.
