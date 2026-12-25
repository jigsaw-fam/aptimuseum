# aptimuseum

A gallery of Apetimism NFTs. Browse every revealed token and switch between image variants (normal, PFP, no background, head angles).

To run it locally, use `python3 -m http.server -d docs` and open http://localhost:8000.

- `docs/`: the website
- `specs/config.js`: the mint keys, one per array entry
- `specs/cdn.md5`: image and 3D model URL templates; replace `{key}` with a mint key
