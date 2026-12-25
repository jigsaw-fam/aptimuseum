# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

The repo currently contains only reference data in `specs/`. There is no application code, build, lint or test tooling yet; update this file when those are added.

## Specs

Reference data for Apetimism NFT assets:

- `specs/cdn.md5`: despite the extension, this is not a checksum file and no MD5 is involved. It lists the asset URL templates on `cdn.apetimism.com`, one per variant (normal, transparent background, PFP, head angles, 3D GLB). Replace `{key}` with the raw value from `APETI_MINT_KEYS`. File extensions differ by variant (`.jpg`, `.png`, `.glb`).
- `specs/config.js`: a single ~40 KB line declaring `const APETI_MINT_KEYS` (no export). Avoid printing the whole file. The array has 3999 entries: indexes 0-89 are strings (`"hidden"`, except `"1"` and `"2"` at indexes 1 and 2), and indexes 90-3998 are unique numeric keys.

## CDN gotchas

- Use the array value in URLs, not the index: `nfts/90.jpg` is a 404.
- `"hidden"` only has an image under `nfts/`; every other variant is a 404.
- `"1"` and `"2"` have every variant except `nftstransparent/`; use `nftstransparenthires/` for them.
- The CDN sends no `Access-Control-Allow-Origin` header. `<img>` tags work, but browser `fetch`, WebGL textures, canvas reads and GLB loaders (three.js, `<model-viewer>`) are blocked cross-origin, so those assets need a proxy or a local copy.
