# Contract: theme tokens and contrast

All tokens are declared once in `:root` of `public/src/index.css`; components may only reference `var(--color-*)`, never raw hex (exceptions: error red, Spinner track grey, GLSL palette in `dunes/config.js`).

| Foreground | Background | Min ratio | Measured |
|---|---|---|---|
| on-primary #FFFFFF | primary #5C2330 | 4.5 | 12.08 |
| #FFFFFF | hover #762F40 | 4.5 | 9.33 |
| secondary #171719 | #FFFFFF | 4.5 | 17.90 |
| text #444444 | #FFFFFF / #F7F4F1 | 4.5 | 9.74 / 8.89 |
| primary #5C2330 | #F7F4F1 | 4.5 | 11.03 |
| accent #D8C7B5 | secondary #171719 | 4.5 | 10.87 |
| on-dark #F7F4F1 | secondary | 4.5 | 16.34 |
| border #E5DED8 | #FFFFFF | decorative | 1.33 |
| decor #71816D | #FFFFFF | non-text 3.0 | 4.15 |

Forbidden: primary on dark (1.48), decor as text.
