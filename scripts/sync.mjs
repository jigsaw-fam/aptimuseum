// Copies the specs the site needs into docs/ and downloads the wall pictures.
// Run from anywhere after editing specs/: node scripts/sync.mjs
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const art = new URL('docs/art/', root);

for (const name of ['config.js', 'exhibits.json']) {
  await copyFile(new URL(`specs/${name}`, root), new URL(`docs/${name}`, root));
}

const config = await readFile(new URL('specs/config.js', root), 'utf8');
const keys = JSON.parse(config.slice(config.indexOf('['), config.lastIndexOf(']') + 1));
const { hall, rooms } = JSON.parse(await readFile(new URL('specs/exhibits.json', root), 'utf8'));
const tokens = [hall, ...rooms].flatMap((room) => room.tokens);

await mkdir(art, { recursive: true });
const existing = new Set(await readdir(art));
await Promise.all(tokens.map(async (id) => {
  if (keys[id] === undefined || keys[id] === 'hidden') throw new Error(`Token ${id} has no artwork`);
  if (existing.has(`${id}.jpg`)) return;
  const res = await fetch(`https://cdn.apetimism.com/nftpfp/${keys[id]}.jpg?v=1.3`);
  if (!res.ok) throw new Error(`Token ${id}: HTTP ${res.status}`);
  await writeFile(new URL(`${id}.jpg`, art), Buffer.from(await res.arrayBuffer()));
}));

const wanted = new Set(tokens.map((id) => `${id}.jpg`));
for (const file of existing) {
  if (/^\d+\.jpg$/.test(file) && !wanted.has(file)) await rm(new URL(file, art));
}
console.log(`Synced ${tokens.length} wall pictures.`);
