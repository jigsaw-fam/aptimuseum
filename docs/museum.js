import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The Apetimism CDN sends no CORS header, so models come from this mirror.
const MODEL_URL = 'https://raw.githubusercontent.com/diewland/l9wdXJwb3N/master/amlnc2F3X2Nkbg/{key}.glb';

// Every model shares one frame: feet at y = -2.5, facing +X, about 3.2 units tall.
const FEET = 2.5;
const SCALE = 0.52;

// Metres. The hall runs along -z with rooms on both sides.
const HALL = { half: 4, start: 10, end: -39 };
const ROOM = { depth: 14, width: 13, height: 4.6, door: 5, doorHeight: 3.3 };
const WALL = 0.15;
const PLINTH = { radius: 0.85, height: 0.35 };
const EYE = 1.65;
const BODY = 0.35;
const SPEED = 4;

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)').matches;
const keys = APETI_MINT_KEYS;
const hasArtwork = (id) => Number.isInteger(id) && keys[id] !== undefined && keys[id] !== 'hidden';

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
} catch (error) {
  $('fallback').hidden = false;
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));

const exhibits = await (await fetch('exhibits.json')).json();
const scene = new THREE.Scene();
scene.background = new THREE.Color(exhibits.hall.color);
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 80);
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 2.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.3);
sun.position.set(3, 8, 5);
scene.add(sun);

// ---------- Building ----------

const solids = []; // wall footprints: { x0, x1, z0, z1 }
const floors = []; // meshes a click can walk to
const pickables = []; // meshes that open a statue's close-up
const statues = [];
const lambert = (color) => new THREE.MeshLambertMaterial({ color });
const shade = (color, amount) => new THREE.Color(color).multiplyScalar(amount);

function box(x0, x1, y0, y1, z0, z1, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  scene.add(mesh);
  return mesh;
}

function wall(x0, x1, z0, z1, material, y0 = 0) {
  box(x0, x1, y0, ROOM.height, z0, z1, material);
  if (y0 === 0) solids.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
}

function floorAndCeiling(x0, x1, z0, z1, color) {
  floors.push(box(x0, x1, -0.1, 0, z0, z1, lambert(shade(color, 0.62))));
  box(x0, x1, ROOM.height, ROOM.height + 0.1, z0, z1, lambert(shade(color, 0.8)));
}

function textPlane(text, height, color) {
  const px = 128;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `800 ${px * 0.75}px system-ui, sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 16;
  canvas.height = px;
  ctx.font = font; // resizing resets the context
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 8, px / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(height * canvas.width / px, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  scene.add(mesh);
  return mesh;
}

// Turns a plane (which faces +z) to face the direction (dx, dz).
const facePlane = (mesh, dx, dz) => { mesh.rotation.y = Math.atan2(dx, dz); };

const glow = (opacity) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false });
const beamMaterial = glow(0.09);
const poolMaterial = glow(0.2);
const frameMaterial = lambert(0x24281a);
const ghostMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
const beamGeometry = new THREE.CylinderGeometry(0.5, 1.5, ROOM.height, 40, 1, true);
const poolGeometry = new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2);

// x, z: position. dx, dz: the way it faces. picture: { x, z, dx, dz } on a wall.
function addStatue({ id, room, x, z, dx, dz, color, picture, scale = SCALE }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const grow = scale / SCALE;
  const radius = PLINTH.radius * grow;

  const pool = new THREE.Mesh(poolGeometry, poolMaterial);
  pool.position.y = 0.01;
  pool.scale.setScalar(grow);
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.position.y = ROOM.height / 2;
  beam.scale.set(grow, 1, grow);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, PLINTH.height, 40), lambert(shade(color, 0.42)));
  plinth.position.y = PLINTH.height / 2;

  const pivot = new THREE.Group(); // turns; holds the model or its placeholder
  pivot.position.y = PLINTH.height;
  pivot.scale.setScalar(scale);
  const ghost = new THREE.Group();
  for (const [w, h, d, y] of [[1.1, 1.2, 1.4, 2.5], [0.5, 1.1, 0.9, 1.35], [0.4, 0.8, 0.7, 0.4]]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ghostMaterial);
    part.position.y = y;
    ghost.add(part);
  }
  pivot.add(ghost);
  group.add(pool, beam, plinth, pivot);
  scene.add(group);

  // An invisible cylinder is quicker to click, and to raycast, than the model.
  const target = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6 * grow, 0.6 * grow, 2.2 * grow, 8),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  target.position.set(x, PLINTH.height + 1.1 * grow, z);
  scene.add(target);
  pickables.push(target);

  const homeYaw = Math.atan2(-dz, dx);
  pivot.rotation.y = homeYaw;
  const statue = { id, room, x, z, dx, dz, radius, grow, pivot, ghost, homeYaw, model: null, state: 'empty', turns: true };
  target.userData.statue = statue;

  if (picture) {
    const canvasMaterial = new THREE.MeshBasicMaterial({ color: shade(color, 0.8) }); // unlit, true to the artwork
    const image = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), canvasMaterial);
    image.position.set(picture.x + picture.dx * 0.07, 2.1, picture.z + picture.dz * 0.07);
    facePlane(image, picture.dx, picture.dz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.54, 1.54, 0.12), frameMaterial);
    frame.position.set(picture.x, 2.1, picture.z);
    facePlane(frame, picture.dx, picture.dz);
    const label = textPlane(`#${id}`, 0.26, '#ffffff');
    label.position.set(picture.x + picture.dx * 0.02, 1.12, picture.z + picture.dz * 0.02);
    facePlane(label, picture.dx, picture.dz);
    scene.add(frame, image);
    image.userData.statue = statue;
    pickables.push(image);
    statue.picture = canvasMaterial;
    statue.pictureColor = canvasMaterial.color.clone();
  }
  statues.push(statue);
  return statue;
}

function buildRoom(def, index) {
  const side = index % 2 ? 1 : -1;
  const center = -6.5 - Math.floor(index / 2) * ROOM.width;
  const at = (u) => side * (HALL.half + u); // u: metres in from the hall
  const half = ROOM.width / 2;
  const material = lambert(def.color);
  const room = {
    ...def, side, center,
    x0: Math.min(at(0), at(ROOM.depth)), x1: Math.max(at(0), at(ROOM.depth)), z0: center - half, z1: center + half,
    statues: [],
  };

  floorAndCeiling(at(0), at(ROOM.depth), room.z0, room.z1, def.color);
  wall(at(ROOM.depth - WALL), at(ROOM.depth), room.z0, room.z1, material);
  wall(at(0), at(ROOM.depth), room.z0, room.z0 + WALL, material);
  wall(at(0), at(ROOM.depth), room.z1 - WALL, room.z1, material);
  wall(at(0), at(WALL), room.z0, center - ROOM.door / 2, material);
  wall(at(0), at(WALL), center + ROOM.door / 2, room.z1, material);
  wall(at(0), at(WALL), center - ROOM.door / 2, center + ROOM.door / 2, material, ROOM.doorHeight);

  const sign = textPlane(def.title, 0.75, '#24281a');
  sign.position.set(at(-WALL - 0.02), (ROOM.doorHeight + ROOM.height) / 2, center);
  facePlane(sign, -side, 0);

  if (def.tokens) {
    const slots = [];
    for (const v of [-1, 1]) {
      for (const u of [2.6, 6.4, 10.2]) {
        const z = center + v * (half - WALL);
        slots.push({ x: at(u), z: z - v * 1.6, dx: 0, dz: -v, picture: { x: at(u + 1.9), z, dx: 0, dz: -v } });
      }
    }
    for (const v of [-2.7, 1.2]) {
      const x = at(ROOM.depth - WALL);
      slots.push({ x: x - side * 1.6, z: center + v, dx: -side, dz: 0, picture: { x, z: center + v + 1.9, dx: -side, dz: 0 } });
    }
    def.tokens.forEach((id, i) => room.statues.push(addStatue({ id, room, color: def.color, ...slots[i] })));
  }
  return room;
}

function buildHall({ color, tokens }) {
  const material = lambert(color);
  const { half, start, end } = HALL;
  floorAndCeiling(-half, half, end, start, color);
  wall(-half, half, start, start + WALL, material);
  wall(-half, half, end - WALL, end, material);
  for (const side of [-1, 1]) {
    const x0 = side * (half - WALL);
    const x1 = side * half;
    let z = start;
    for (let i = 0; i < 3; i++) {
      const center = -6.5 - i * ROOM.width;
      wall(x0, x1, center + ROOM.door / 2, z, material);
      z = center - ROOM.door / 2;
      wall(x0, x1, z, center + ROOM.door / 2, material, ROOM.doorHeight);
    }
    wall(x0, x1, end, z, material);
  }
  for (let z = 4; z > end; z -= 6.5) {
    box(-0.6, 0.6, ROOM.height - 0.03, ROOM.height, z - 2, z + 2, new THREE.MeshBasicMaterial({ color: 0xf4f5ec }));
  }
  const name = textPlane('Aptimuseum', 1.5, '#24281a');
  name.position.set(0, 2.5, end + 0.02);
  return tokens.map((id, i) => {
    const side = i % 2 ? 1 : -1;
    const z = 2.5 - Math.floor(i / 2) * 4;
    return addStatue({
      id, color, x: side * 2.3, z, dx: 0, dz: 1,
      picture: { x: side * (half - WALL), z: z + 2.4, dx: -side, dz: 0 },
    });
  });
}

const hallStatues = buildHall(exhibits.hall);
const rooms = [...exhibits.rooms, exhibits.visit].map(buildRoom);
const visitRoom = rooms.at(-1);
const visitStatue = addStatue({
  id: null, room: visitRoom, color: visitRoom.color, scale: SCALE * 1.4,
  x: visitRoom.side * (HALL.half + 9), z: visitRoom.center, dx: -visitRoom.side, dz: 0,
});
visitRoom.statues.push(visitStatue);
let visitLabel = null;

// ---------- Models ----------

const loader = new GLTFLoader();
const textures = new THREE.TextureLoader();

// Models are dozens of rigid meshes plus unused armatures. Merging by material
// cuts draw calls and drops the armatures.
function mergeModel(root) {
  root.updateMatrixWorld(true);
  const byMaterial = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const source = mesh.geometry;
    let geometry = new THREE.BufferGeometry();
    const names = mesh.material.map && source.attributes.uv ? ['position', 'normal', 'uv'] : ['position', 'normal'];
    for (const name of names) if (source.attributes[name]) geometry.setAttribute(name, source.attributes[name].clone());
    if (source.index) geometry.setIndex(source.index.clone());
    if (geometry.index) geometry = geometry.toNonIndexed();
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    geometry.applyMatrix4(mesh.matrixWorld);
    if (mesh.matrixWorld.determinant() < 0) flipWinding(geometry); // mirrored part
    if (!byMaterial.has(mesh.material)) byMaterial.set(mesh.material, []);
    byMaterial.get(mesh.material).push(geometry);
    source.dispose();
  });
  const model = new THREE.Group();
  for (const [from, geometries] of byMaterial) {
    const material = new THREE.MeshLambertMaterial({
      color: from.color, map: from.map, emissive: from.emissive, emissiveIntensity: from.emissiveIntensity ?? 1,
      transparent: from.transparent, opacity: from.opacity, side: from.side, depthWrite: !from.transparent,
    });
    const merged = mergeGeometries(geometries);
    if (merged) model.add(new THREE.Mesh(merged, material));
    geometries.forEach((g) => g.dispose());
    from.dispose();
  }
  model.position.y = FEET;
  return model;
}

function flipWinding(geometry) {
  for (const { array, itemSize } of Object.values(geometry.attributes)) {
    for (let i = 0; i < array.length; i += itemSize * 3) {
      for (let k = 0; k < itemSize; k++) {
        const b = i + itemSize + k;
        const c = i + itemSize * 2 + k;
        [array[b], array[c]] = [array[c], array[b]];
      }
    }
  }
}

const queue = [];
let active = 0;

function load(statue) {
  if (statue.state !== 'empty' || statue.id === null) return;
  statue.state = 'queued';
  queue.push(statue);
  pump();
}

function pump() {
  while (active < 4 && queue.length) {
    const statue = queue.shift();
    if (statue.state !== 'queued') continue;
    active++;
    fetchModel(statue).finally(() => { active--; pump(); });
  }
}

async function fetchModel(statue) {
  const { id } = statue;
  statue.state = 'loading';
  const ticket = statue.ticket = {}; // replaced if the statue is unloaded meanwhile
  loadPicture(statue, ticket);
  try {
    const gltf = await loader.loadAsync(MODEL_URL.replace('{key}', keys[id]));
    if (statue.ticket !== ticket) return;
    const model = mergeModel(gltf.scene);
    const bounds = new THREE.Box3().setFromObject(model);
    statue.turns = bounds.max.x < 3; // long beams would sweep through walls and visitors
    statue.model = model;
    statue.pivot.add(model);
    statue.ghost.visible = false;
    statue.state = 'ready';
  } catch (error) {
    if (statue.ticket !== ticket) return;
    console.warn(`Token ${id}: model failed to load.`, error);
    statue.state = 'failed';
  }
  if (focus?.statue === statue) renderCloseup();
}

async function loadPicture(statue, ticket) {
  if (!statue.picture) return;
  try {
    const map = await textures.loadAsync(`art/${statue.id}.jpg`);
    if (statue.ticket !== ticket) return map.dispose();
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    statue.picture.map = map;
    statue.picture.color.set(0xffffff);
    statue.picture.needsUpdate = true;
  } catch { /* the frame stays blank */ }
}

function unload(statue) {
  if (statue.state === 'empty') return;
  statue.state = 'empty';
  statue.ticket = null;
  statue.ghost.visible = true;
  if (statue.model) {
    statue.pivot.remove(statue.model);
    statue.model.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
    });
    statue.model = null;
  }
  if (statue.picture?.map) {
    statue.picture.map.dispose();
    statue.picture.map = null;
    statue.picture.color.copy(statue.pictureColor);
    statue.picture.needsUpdate = true;
  }
}

// Loads the two nearest rooms. The third keeps what it has, so walking back and
// forth across a boundary doesn't reload anything.
function streamRooms() {
  const distance = (r) => Math.hypot(
    Math.max(r.x0 - player.x, 0, player.x - r.x1),
    Math.max(r.z0 - player.z, 0, player.z - r.z1),
  );
  const nearest = [...rooms].sort((a, b) => distance(a) - distance(b));
  nearest.slice(3).forEach((room) => room.statues.forEach(unload));
  hallStatues.forEach(load);
  nearest.slice(0, 2).forEach((room) => room.statues.forEach(load));
}

// ---------- Moving ----------

const player = { x: 0, z: 9, yaw: 0, pitch: 0 }; // yaw 0 looks down the hall (-z)
let walkTo = null;
let focus = null; // { statue, yaw, lift, distance } during a close-up
let gliding = false; // the camera is easing towards its place
const held = new Set();

const blocked = (x, z) => solids.some((s) => x > s.x0 - BODY && x < s.x1 + BODY && z > s.z0 - BODY && z < s.z1 + BODY);

function move(dx, dz) {
  let x = player.x + dx;
  let z = player.z + dz;
  for (const s of statues) {
    const gap = s.radius + BODY;
    const ox = x - s.x;
    const oz = z - s.z;
    const d = Math.hypot(ox, oz);
    if (d < gap && d > 0) { x = s.x + ox / d * gap; z = s.z + oz / d * gap; }
  }
  if (!blocked(x, player.z)) player.x = x;
  if (!blocked(player.x, z)) player.z = z;
}

function walk(dt) {
  const down = (...codes) => codes.some((c) => held.has(c));
  const turn = down('ArrowLeft') - down('ArrowRight');
  const forward = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
  const strafe = down('KeyD') - down('KeyA');
  player.yaw += turn * 1.9 * dt;
  if (forward || strafe) {
    walkTo = null;
    const step = SPEED * dt / Math.hypot(forward, strafe);
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    move((-sin * forward + cos * strafe) * step, (-cos * forward - sin * strafe) * step);
  } else if (walkTo) {
    const dx = walkTo.x - player.x;
    const dz = walkTo.z - player.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(SPEED * dt, d);
    const before = { x: player.x, z: player.z };
    if (d > 0.05) move(dx / d * step, dz / d * step);
    const moved = Math.hypot(player.x - before.x, player.z - before.z);
    if (d <= 0.05 || moved < step * 0.15) walkTo = null; // arrived, or stuck
  }
}

function teleport(x, z, yaw) {
  Object.assign(player, { x, z, yaw, pitch: 0 });
  walkTo = null;
  streamRooms();
}

function enterRoom(room) {
  leaveCloseup();
  teleport(room.side * (HALL.half + 1), room.center, room.side < 0 ? Math.PI / 2 : -Math.PI / 2);
  gliding = false;
  hideHint();
}

// ---------- Close-up ----------

function inspect(statue) {
  const reach = 2.6 * statue.grow;
  if (!focus && Math.hypot(player.x - statue.x, player.z - statue.z) > 6) {
    teleport(statue.x + statue.dx * reach, statue.z + statue.dz * reach, Math.atan2(statue.dx, statue.dz));
  }
  walkTo = null;
  focus = { statue, yaw: statue.homeYaw, lift: 0.1, distance: reach };
  gliding = true;
  load(statue);
  history.replaceState(null, '', `#visit=${statue.id}`);
  hideHint();
  renderCloseup();
}

function renderCloseup() {
  const { statue } = focus;
  $('closeup').hidden = false;
  $('closeup-title').textContent = `#${statue.id}`;
  $('closeup-status').textContent = {
    ready: '', failed: "This token's 3D model isn't available.",
  }[statue.state] ?? 'Loading model';
  $('closeup-link').href = `catalogue.html#token=${statue.id}`;
}

function leaveCloseup() {
  if (!focus) return;
  focus = null;
  gliding = true;
  $('closeup').hidden = true;
  history.replaceState(null, '', location.pathname + location.search);
}

function visit(id) {
  if (!hasArtwork(id)) return false;
  const exhibited = statues.find((s) => s.id === id && s !== visitStatue);
  if (exhibited) {
    leaveCloseup();
    inspect(exhibited);
    return true;
  }
  if (visitStatue.id !== id) {
    unload(visitStatue);
    visitStatue.id = id;
    if (visitLabel) {
      scene.remove(visitLabel);
      visitLabel.geometry.dispose();
      visitLabel.material.map.dispose();
      visitLabel.material.dispose();
    }
    visitLabel = textPlane(`#${id}`, 1.1, '#ffffff');
    visitLabel.position.set(visitRoom.side * (HALL.half + ROOM.depth - WALL - 0.02), 2.3, visitRoom.center + 4);
    facePlane(visitLabel, -visitRoom.side, 0);
  }
  leaveCloseup();
  inspect(visitStatue);
  return true;
}

function randomToken() {
  const ids = keys.flatMap((key, id) => (key === 'hidden' ? [] : [id]));
  return ids[Math.floor(Math.random() * ids.length)];
}

// ---------- Input ----------

const view = $('view');
const pointers = new Map();
const raycaster = new THREE.Raycaster();
let press = null;
let pinch = 0;

function hideHint() { $('hint').classList.add('done'); }

const pinchSize = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const zoom = (factor) => {
  const { grow } = focus.statue;
  focus.distance = THREE.MathUtils.clamp(focus.distance * factor, 1.4 * grow, 3.6 * grow);
};

view.addEventListener('pointerdown', (e) => {
  view.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  press = pointers.size === 1 ? { x: e.clientX, y: e.clientY, dragged: false } : null;
  if (pointers.size === 2) pinch = pinchSize();
});
view.addEventListener('pointermove', (e) => {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  const dx = e.clientX - last.x;
  const dy = e.clientY - last.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const size = pinchSize();
    if (focus && pinch && size) zoom(pinch / size);
    pinch = size;
    return;
  }
  if (!press) return;
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press.dragged = true;
  if (!press.dragged) return;
  if (focus) {
    focus.yaw += dx * 0.01;
    focus.lift = THREE.MathUtils.clamp(focus.lift + dy * 0.005, -0.3, 0.9);
  } else {
    const speed = camera.fov / view.clientHeight * Math.PI / 180;
    player.yaw += dx * speed;
    player.pitch = THREE.MathUtils.clamp(player.pitch + dy * speed, -1.1, 1.1);
    hideHint();
  }
});
function release(e) {
  pointers.delete(e.pointerId);
  if (e.type === 'pointerup' && press && !press.dragged) click(e.clientX, e.clientY);
  press = null;
}
view.addEventListener('pointerup', release);
view.addEventListener('pointercancel', release);
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (focus) zoom(Math.exp(e.deltaY * 0.001));
}, { passive: false });

function click(clientX, clientY) {
  if (focus) return;
  const point = new THREE.Vector2(clientX / view.clientWidth * 2 - 1, 1 - clientY / view.clientHeight * 2);
  raycaster.setFromCamera(point, camera);
  const [hit] = raycaster.intersectObjects(scene.children.filter((o) => o.isMesh && o.material !== frameMaterial), false);
  if (!hit) return;
  const { statue } = hit.object.userData;
  if (statue) {
    if (statue.id !== null) inspect(statue);
  } else if (floors.includes(hit.object)) {
    walkTo = hit.point;
    hideHint();
  }
}

function inspectNearest() {
  const near = statues
    .filter((s) => s.id !== null)
    .map((s) => ({ s, d: Math.hypot(s.x - player.x, s.z - player.z) }))
    .filter(({ s, d }) => d < 6 && (-Math.sin(player.yaw) * (s.x - player.x) - Math.cos(player.yaw) * (s.z - player.z)) / d > 0.5)
    .sort((a, b) => a.d - b.d)[0];
  if (near) inspect(near.s);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return leaveCloseup();
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, button, a, [popover]')) return;
  if (e.code === 'Enter' && !focus) return inspectNearest();
  if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) return;
  e.preventDefault();
  if (focus) leaveCloseup();
  held.add(e.code);
  hideHint();
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

const menu = $('rooms');
function menuButton(title, color, action) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = color;
  button.append(swatch, title);
  button.addEventListener('click', () => { menu.hidePopover(); action(); view.focus(); });
  item.append(button);
  $('room-list').append(item);
}
menuButton('Entrance hall', exhibits.hall.color, () => { leaveCloseup(); teleport(0, 9, 0); gliding = false; });
for (const room of rooms) {
  menuButton(room.title, room.color, () => {
    if (room === visitRoom && visitStatue.id === null) visit(randomToken());
    enterRoom(room);
  });
}

$('visit').addEventListener('submit', (e) => {
  e.preventDefault();
  const ok = visit(Number($('visit-token').value));
  $('visit-error').textContent = ok ? '' : 'No artwork for that token';
  if (ok) { menu.hidePopover(); view.focus(); }
});
$('visit-token').addEventListener('input', () => { $('visit-error').textContent = ''; });
$('visit-token').max = keys.length - 1;
$('random').addEventListener('click', () => { visit(randomToken()); menu.hidePopover(); view.focus(); });
$('closeup-close').addEventListener('click', () => { leaveCloseup(); view.focus(); });

function openLink() {
  const id = new URLSearchParams(location.hash.slice(1)).get('visit');
  if (id !== null) visit(Number(id));
}
window.addEventListener('hashchange', openLink);

// ---------- Frame loop ----------

function resize() {
  const { clientWidth: w, clientHeight: h } = view;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 78 : 65;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);

const goal = new THREE.Object3D();
const lookAt = new THREE.Matrix4();
const up = new THREE.Vector3(0, 1, 0);

function aimCamera(dt) {
  if (focus) {
    const { statue, distance, lift } = focus;
    const center = new THREE.Vector3(statue.x, PLINTH.height + 0.88 * statue.grow, statue.z);
    goal.position.set(
      center.x + statue.dx * distance * Math.cos(lift),
      center.y + distance * Math.sin(lift),
      center.z + statue.dz * distance * Math.cos(lift),
    );
    goal.quaternion.setFromRotationMatrix(lookAt.lookAt(goal.position, center, up));
  } else {
    goal.position.set(player.x, EYE, player.z);
    goal.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  if (gliding && !reducedMotion.matches) {
    const t = 1 - Math.exp(-7 * dt);
    camera.position.lerp(goal.position, t);
    camera.quaternion.slerp(goal.quaternion, t);
    if (!focus && camera.position.distanceTo(goal.position) < 0.02 && camera.quaternion.angleTo(goal.quaternion) < 0.01) gliding = false;
  } else {
    camera.position.copy(goal.position);
    camera.quaternion.copy(goal.quaternion);
  }
}

// Statues turn to face a visitor who comes close.
function turnStatues(dt) {
  for (const s of statues) {
    if (!s.model) continue;
    let yaw = s.homeYaw;
    if (focus?.statue === s) yaw = focus.yaw;
    else if (s.turns && !reducedMotion.matches && Math.hypot(player.x - s.x, player.z - s.z) < 4.5) {
      yaw = Math.atan2(-(player.z - s.z), player.x - s.x);
    }
    const gap = Math.atan2(Math.sin(yaw - s.pivot.rotation.y), Math.cos(yaw - s.pivot.rotation.y));
    const rate = focus?.statue === s ? 14 : 2.5;
    s.pivot.rotation.y += reducedMotion.matches ? gap : gap * (1 - Math.exp(-rate * dt));
  }
}

let last = performance.now();
let sinceStream = Infinity;
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!focus) walk(dt);
  sinceStream += dt;
  if (sinceStream > 0.4) { sinceStream = 0; streamRooms(); }
  turnStatues(dt);
  aimCamera(dt);
  renderer.render(scene, camera);
});

openLink();
// For debugging and browser tests.
window.museum = { player, statues, rooms, renderer, camera, get focus() { return focus; } };
