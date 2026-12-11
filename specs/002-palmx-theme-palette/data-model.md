# Data model: colour tokens

| Token | Value | Role |
|---|---|---|
| `--color-primary` | #5C2330 | primary buttons, links on light |
| `--color-primary-hover` | #762F40 | button hover |
| `--color-secondary` | #171719 | headings, dark surfaces |
| `--color-text` | #444444 | body text |
| `--color-bg` | #FFFFFF | main background |
| `--color-bg-alt` | #F7F4F1 | alternate sections |
| `--color-border` | #E5DED8 | borders, dividers |
| `--color-accent` | #D8C7B5 | accents; links/hover on dark |
| `--color-decor` | #71816D | decorative only |
| `--color-on-primary` | #FFFFFF | text on primary |
| `--color-on-dark` | #F7F4F1 | text on dark surfaces |

Legacy aliases (temporary): `--primary-color`→secondary, `--primary-contrast-color`→primary, `--primary-contrast-color-1`→primary-hover, `--logo-secondary-collor`→primary. `--secondary-contracts-color` and `--third-contracts-color` are removed after confirming they are unused.

Rule: a token is used on one surface family only (light: primary/text/border; dark: accent/on-dark).
