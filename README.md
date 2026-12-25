# aptimuseum

A walk-through 3D museum of Apetimism NFTs. Explore rooms of 3D apes, call up almost any token as a 3D model, or browse every revealed token in the image catalogue.

To run it locally, use `python3 -m http.server -d docs` and open http://localhost:8000.

- `docs/`: the website
- `specs/exhibits.json`: the museum's rooms and which tokens are in them. After changing it, run `node scripts/sync.mjs`
- `specs/config.js`: the mint keys, one per array entry
- `specs/cdn.md5`: image and 3D model URL templates; replace `{key}` with a mint key
