# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Site

Static gallery site in plain HTML, CSS and JS: no build, lint, tests or dependencies.

`docs/` is the web root; keep asset paths relative. Preview with `python3 -m http.server -d docs`.

- `docs/config.js` is a copy of `specs/config.js`, because pages can't load files outside `docs/`. After changing the spec, run `cp specs/config.js docs/config.js`.
- The gallery treats the array index as the token number and skips `"hidden"` entries.
- Image variants are defined in `VARIANTS` in `docs/app.js`; both variant switches are built from it.
- Every token is in the DOM at once and relies on `loading="lazy"`, so set `loading` before `src`.

## Specs

Reference data for Apetimism NFT assets:

- `specs/cdn.md5`: despite the extension, this is not a checksum file and no MD5 is involved. It lists the asset URL templates on `cdn.apetimism.com`, one per variant (normal, transparent background, PFP, head angles, 3D GLB). Replace `{key}` with the raw value from `APETI_MINT_KEYS`. File extensions differ by variant (`.jpg`, `.png`, `.glb`).
- `specs/config.js`: a single ~40 KB line declaring `const APETI_MINT_KEYS` (no export). Avoid printing the whole file. The array has 3999 entries: indexes 0-89 are strings (`"hidden"`, except `"1"` and `"2"` at indexes 1 and 2), and indexes 90-3998 are unique numeric keys.

## CDN gotchas

- Use the array value in URLs, not the index: `nfts/90.jpg` is a 404.
- `"hidden"` only has an image under `nfts/`; every other variant is a 404.
- `"1"` and `"2"` have every variant except `nftstransparent/`; use `nftstransparenthires/` for them.
- The CDN sends no `Access-Control-Allow-Origin` header. `<img>` tags work, but browser `fetch`, WebGL textures, canvas reads and GLB loaders (three.js, `<model-viewer>`) are blocked cross-origin, so those assets need a proxy or a local copy.
