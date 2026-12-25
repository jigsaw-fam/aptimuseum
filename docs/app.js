// Array index = token number, value = CDN key. "hidden" tokens have no artwork.
const CDN = 'https://cdn.apetimism.com';
const VERSION = '1.3';

const VARIANTS = [
  { id: 'normal', label: 'Normal', dir: 'nfts', ext: 'jpg', hires: 'nftshires' },
  { id: 'pfp', label: 'PFP', dir: 'nftpfp', ext: 'jpg' },
  // nftstransparent/ is missing tokens 1 and 2; the "hires" folder has them.
  { id: 'nobg', label: 'No background', dir: 'nftstransparenthires', ext: 'png' },
  { id: 'front', label: 'Head front', dir: 'nftheadfront', ext: 'png' },
  { id: 'left', label: 'Head left', dir: 'nftheadleft', ext: 'png' },
  { id: 'left-top', label: 'Head left, top', dir: 'nftheadlefttop', ext: 'png' },
  { id: 'right', label: 'Head right', dir: 'nftheadright', ext: 'png' },
  { id: 'right-top', label: 'Head right, top', dir: 'nftheadrighttop', ext: 'png' },
];

const tokens = APETI_MINT_KEYS.flatMap((key, id) => (key === 'hidden' ? [] : [{ id, key }]));
const position = new Map(tokens.map((t, i) => [t.id, i]));

const $ = (id) => document.getElementById(id);
const assetUrl = (dir, key, ext) => `${CDN}/${dir}/${key}.${ext}?v=${VERSION}`;

let variant = VARIANTS[0];
let current = null; // index into tokens while the dialog is open

function setImage(img, token) {
  img.classList.remove('failed');
  img.src = assetUrl(variant.dir, token.key, variant.ext);
  img.alt = `Token ${token.id}, ${variant.label.toLowerCase()}`;
}

// Error events don't bubble, so listen in the capture phase.
document.addEventListener('error', (e) => {
  if (e.target instanceof HTMLImageElement) e.target.classList.add('failed');
}, true);

function buildGrid() {
  const fragment = document.createDocumentFragment();
  for (const token of tokens) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.dataset.id = token.id;
    const img = document.createElement('img');
    img.loading = 'lazy'; // must be set before src
    img.decoding = 'async';
    setImage(img, token);
    const caption = document.createElement('span');
    caption.textContent = `#${token.id}`;
    tile.append(img, caption);
    fragment.append(tile);
  }
  $('grid').append(fragment);
}

function buildSwitch(fieldset) {
  for (const v of VARIANTS) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = fieldset.id;
    input.value = v.id;
    label.append(input, v.label);
    fieldset.append(label);
  }
  fieldset.addEventListener('change', (e) => setVariant(e.target.value));
}

function checkRadios() {
  for (const input of document.querySelectorAll('.variants input')) {
    input.checked = input.value === variant.id;
  }
}

function setVariant(id) {
  const next = VARIANTS.find((v) => v.id === id) ?? VARIANTS[0];
  if (next !== variant) {
    variant = next;
    [...$('grid').children].forEach((tile, i) => setImage(tile.firstChild, tokens[i]));
  }
  checkRadios();
  if (current !== null) renderDetail();
  saveState();
}

function renderDetail() {
  const token = tokens[current];
  $('detail-title').textContent = `#${token.id}`;
  setImage($('detail-img'), token);
  $('prev').disabled = current === 0;
  $('next').disabled = current === tokens.length - 1;
  $('hires').hidden = !variant.hires;
  if (variant.hires) $('hires').href = assetUrl(variant.hires, token.key, variant.ext);
  $('glb').href = assetUrl('nft3dgltf', token.key, 'glb');
}

function openToken(index) {
  current = index;
  renderDetail();
  if (!$('detail').open) $('detail').showModal();
  saveState();
}

function step(delta) {
  const index = current + delta;
  if (index >= 0 && index < tokens.length) openToken(index);
}

// The URL hash holds the view, e.g. #variant=pfp&token=90, so it can be shared.
function saveState() {
  const params = new URLSearchParams();
  if (variant !== VARIANTS[0]) params.set('variant', variant.id);
  if (current !== null) params.set('token', tokens[current].id);
  const hash = params.toString();
  history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
}

function loadState() {
  const params = new URLSearchParams(location.hash.slice(1));
  const index = position.get(Number(params.get('token')));
  setVariant(params.get('variant'));
  if (index !== undefined) openToken(index);
  else if ($('detail').open) $('detail').close();
}

$('grid').addEventListener('click', (e) => {
  const tile = e.target.closest('.tile');
  if (tile) openToken(position.get(Number(tile.dataset.id)));
});

$('jump').addEventListener('submit', (e) => {
  e.preventDefault();
  const index = position.get(Number($('token').value));
  $('jump-error').textContent = index === undefined ? 'No artwork for that token' : '';
  if (index !== undefined) openToken(index);
});
$('token').addEventListener('input', () => { $('jump-error').textContent = ''; });

$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('close').addEventListener('click', () => $('detail').close());
$('detail').addEventListener('click', (e) => {
  if (e.target === $('detail')) $('detail').close(); // backdrop
});
$('detail').addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return; // arrows move between variants there
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
$('detail').addEventListener('close', () => {
  // Leave the grid at the last token viewed.
  const tile = $('grid').children[current];
  current = null;
  saveState();
  tile.scrollIntoView({ block: 'nearest' });
  tile.focus({ preventScroll: true });
});
window.addEventListener('hashchange', loadState);

$('token').max = tokens.at(-1).id;
// Read the variant first so the grid doesn't request the default images too.
variant = VARIANTS.find((v) => v.id === new URLSearchParams(location.hash.slice(1)).get('variant')) ?? VARIANTS[0];
buildSwitch($('grid-variants'));
buildSwitch($('detail-variants'));
buildGrid();
loadState();
