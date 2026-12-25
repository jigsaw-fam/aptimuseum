# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Site

Static site in plain HTML, CSS and JS: no build, lint or tests. `docs/` is the web root; keep asset paths relative. Preview with `python3 -m http.server -d docs`.

- `docs/index.html` + `museum.js`: walk-through 3D museum (three.js, ES modules, import map).
- `docs/catalogue.html` + `catalogue.js`: image gallery of every token. Image variants are defined in `VARIANTS`; both variant switches are built from it. Every token is in the DOM at once and relies on `loading="lazy"`, so set `loading` before `src`.
- Links: `./#visit=90` opens a token in the museum, `catalogue.html#variant=pfp&token=90` in the catalogue. The museum page redirects old `#token=` and `#variant=` links to the catalogue.
- The array index is the token number; `"hidden"` entries are skipped.
- `docs/config.js`, `docs/exhibits.json` and `docs/art/` are generated. Edit `specs/`, then run `node scripts/sync.mjs` (Node 18+).
- `docs/vendor/` is unmodified three.js r188, keeping its relative addon paths. Don't edit it.

### Museum

- `specs/exhibits.json` sets the rooms. A room holds 8 tokens (the slots in `buildRoom`), and the hall has door openings for exactly 6 rooms, including the "Any token" room.
- Models share one frame: feet at y = -2.5, facing +X. Use the fixed `SCALE`; don't fit to bounds, because props such as token 1's beam reach 10 units out.
- Models have no working animation: the clips only move armatures with no meshes attached. `mergeModel` drops them and merges meshes by material; mirrored parts need `flipWinding`.
- Rooms load and unload by distance in `streamRooms`. Anything a statue loads must be disposed in `unload`.
- `window.museum` exposes state for debugging and browser tests.

## Specs

Reference data for Apetimism NFT assets:

- `specs/cdn.md5`: despite the extension, this is not a checksum file and no MD5 is involved. It lists the asset URL templates on `cdn.apetimism.com`, one per variant (normal, transparent background, PFP, head angles, 3D GLB). The last line is a GitHub mirror of the GLBs that allows cross-origin loading. Replace `{key}` with the raw value from `APETI_MINT_KEYS`. File extensions differ by variant (`.jpg`, `.png`, `.glb`).
- `specs/config.js`: a single ~40 KB line declaring `const APETI_MINT_KEYS` (no export). Avoid printing the whole file. The array has 3999 entries: indexes 0-89 are strings (`"hidden"`, except `"1"` and `"2"` at indexes 1 and 2), and indexes 90-3998 are unique numeric keys.

## CDN gotchas

- Use the array value in URLs, not the index: `nfts/90.jpg` is a 404.
- `"hidden"` only has an image under `nfts/`; every other variant is a 404.
- `"1"` and `"2"` have every variant except `nftstransparent/`; use `nftstransparenthires/` for them.
- The CDN sends no `Access-Control-Allow-Origin` header. `<img>` tags work, but `fetch`, WebGL textures and GLB loaders are blocked. Load models from the GitHub mirror (last line of `specs/cdn.md5`), and use local copies for textures.
- The mirror has no working model for keys 35701000, 49462000, 71449000 and 97485000 (404); the CDN does.
- Token 2's GLB has no lower legs. That is in the source file, not a rendering bug.
