# Quickstart: validate the theme

1. `git switch 002-palmx-theme-palette`
2. Old colours gone: `grep -rniE "f2c14e|ffd166|ffa407|06d6a0|ef476f" public/src public/index.html` → no output.
3. Raw hex left in components: `grep -rnE "#[0-9a-fA-F]{3,8}\b" public/src --include=*.css | grep -v index.css` → only the allowed exceptions.
4. `cd public && npm run dev` (port 5173) and `node server.js` for the API (5605).
5. Check /, /about, /services at 390 px and 1440 px: burgundy buttons with #762F40 hover, charcoal headings, ivory/white sections, sand links on the hero and form, recoloured dunes.
6. `npm test` from the repo root passes; `cd public && npm run build` succeeds.
