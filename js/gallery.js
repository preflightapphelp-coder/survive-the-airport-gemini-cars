// Build 3c: the model gallery (gallery.html). Every 3D model in the game, one at a time, on a plain light background,
// under a soft studio light, with a slowly orbiting camera. ?i=N opens model N; the list on the left jumps anywhere.
// It only reads the game's model builders (and the survival map, for the buildings and props that are built straight
// into the map); nothing here is used by the game itself.
import { Renderer } from './engine/renderer.js';
import { MB, hex } from './engine/mesh.js';
import { trs, mul, lookAt, perspective, ortho } from './engine/math.js';
import { buildingMesh, vehicleMesh, planeMesh, trainCarMesh, bannerMesh, personParts, paxMesh, tree, house, cityTower } from './render/models.js';
import { pieceMesh, doorLeafMesh, toolMesh, bagMesh, cartMesh, seatsMesh } from './game/survmodels.js';
import { View, gunMesh } from './game/view.js';
import { buildMap } from './game/map.js';
import { buildAirliner } from './game/airliner.js';
import { WEAPONS, WEAPON_ORDER } from './game/defs.js';
import { ITEMS, PIECES, PIECE_ORDER, NPCS } from './game/items.js';
import { defaultAv } from './render/avatar.js';

const PI = Math.PI;
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ the catalogue
// each entry: { group, name, make(ctx) -> { parts: [{ mb, m }], draw?(items, t), bounds? } }
const M = [];
const add = (group, name, make) => M.push({ group, name, make });
const one = (mb) => ({ parts: [{ mb, m: trs() }] });

// planes
add('Planes', 'Meadowfield Air airliner (story plane)', () => {
  const A = buildAirliner();
  return { parts: ['shell', 'rest', 'doorF', 'doorR', 'flapL', 'flapR', 'slatL', 'slatR', 'spoilL', 'spoilR'].map(k => ({ mb: A[k], m: trs() })) };
});
for (const [cls, name, col] of [['jet', 'Narrow-body jet', '#C9473B'], ['heavy', 'Wide-body jet', '#3D8CD9'], ['regional', 'Regional turboprop', '#E0A030'],
  ['biz', 'Business jet', '#2E4F86'], ['ga', 'Light aircraft (GA)', '#3E6FB8'], ['cargoJ', 'Cargo jet (FreightLine)', '#E8731C'], ['cargoR', 'Cargo turboprop (FreightLine)', '#E8731C']]) {
  add('Planes', name, () => one(planeMesh(cls, col)));
}
// vehicles
for (const [t, name] of [['fuel', 'Fuel truck'], ['tug', 'Pushback tug'], ['bag', 'Baggage tractor'], ['ops', 'Ops truck'], ['follow', 'Follow-me car'],
  ['fire', 'Fire truck (ARFF)'], ['deice', 'De-icing truck'], ['plow', 'Snow plow']]) add('Vehicles', name, () => one(vehicleMesh(t)));
add('Vehicles', 'Baggage cart', () => one(cartMesh()));
add('Vehicles', 'Train car', () => one(trainCarMesh()));
add('Vehicles', 'Parked car (sedan)', (c) => c.cut(-44, -128, -36, -122));
add('Vehicles', 'Catering truck', (c) => c.cut(-646, -46, -634, -34));
add('Vehicles', 'Banner', () => one(bannerMesh()));
// buildings
const BLD = [['terminal', 'Terminal hall'], ['wcon', 'Concourse A'], ['econ', 'Concourse B'], ['t2', 'Terminal 2'], ['ccon', 'Concourse C'], ['dcon', 'Concourse D'],
  ['hangar1', 'Hangar 1'], ['hangar2', 'Hangar 2'], ['fbo', 'FBO and Pilot Shop'], ['cargo1', 'Cargo building 1'], ['cargo2', 'Cargo building 2'], ['mx', 'Maintenance hangar']];
for (const [id, name] of BLD) add('Buildings', name, (c) => c.building(id));
for (const [k, name] of [['tower', 'Control tower'], ['hangar', 'Hangar'], ['thangar', 'T-hangar'], ['mxhangar', 'Maintenance hangar (small)'], ['cargo', 'Cargo hangar'],
  ['firestation', 'Fire station'], ['fuelfarm', 'Fuel farm'], ['fuelpump', 'Fuel pump'], ['garage', 'Parking garage'], ['fbo', 'FBO'], ['flightschool', 'Flight school'],
  ['diner', 'Diner'], ['rental', 'Car rental'], ['hotel', 'Hotel'], ['subway', 'Subway entrance'], ['deicepad', 'De-icing pad'], ['shack', 'Terminal (shack)'],
  ['regional', 'Terminal (regional)'], ['commuter', 'Terminal (commuter)'], ['mainline', 'Terminal (mainline)'], ['hub', 'Terminal (hub)']]) add('Buildings', name, () => one(buildingMesh(k)));
add('Buildings', 'House', () => { const m = new MB(); let s = 5; house(m, 0, 0, 0, () => (s = (s * 16807) % 2147483647) / 2147483647); return one(m); });
add('Buildings', 'City tower block', () => { const m = new MB(); let s = 9; cityTower(m, 0, 0, 14, 12, 42, () => (s = (s * 16807) % 2147483647) / 2147483647); return one(m); });
// airport props (built into the map: cut out of it where they stand)
add('Airport props', 'Jet bridge', (c) => c.cut(-137, 7.4, -110.7, 12.6, 0.2));
add('Airport props', 'ULD cargo container', (c) => c.cut(-7, -11, -1, -5));
add('Airport props', 'Traffic cone', (c) => c.cut(-63.6, 6.4, -60.4, 9.6));
add('Airport props', 'Chain-link fence', (c) => c.cut(-110.6, 49.5, -109.4, 70.5));
add('Airport props', 'Baggage carousel', (c) => c.cut(11.5, -104.6, 34.6, -95.4));
add('Airport props', 'Departure board', (c) => c.cut(-17.8, -104.6, -10.2, -103.4));
add('Airport props', 'Vending machine', (c) => c.cut(106.3, -93.6, 109.1, -90.4));
add('Airport props', 'Queue stanchions', (c) => c.cut(43.4, -96.6, 60.6, -95.4));
add('Airport props', 'Planter', (c) => c.cut(-37.5, -66.5, -32.5, -61.5));
add('Airport props', 'Litter bin', (c) => c.cut(-21.5, -71.5, -18.5, -68.5));
add('Airport props', 'Suitcases', (c) => c.cut(-9.6, -74.4, -5, -70.6));
add('Airport props', 'Gate seats', () => one(seatsMesh()));
add('Airport props', 'Tree', () => { const m = new MB(); tree(m, 0, 0, 2.4, 0, 0); return one(m); });
add('Airport props', 'Pine tree', () => { const m = new MB(); tree(m, 0, 0, 2.4, 2, 0); return one(m); });
// buildable pieces
for (const k of PIECE_ORDER) add('Buildable pieces', (PIECES[k] && PIECES[k].name) || k, () => one(pieceMesh(k)));
add('Buildable pieces', 'Door leaf (swinging)', () => one(doorLeafMesh()));
// people
const person = (parts, pose = {}) => {
  const P = [{ mb: parts.body, m: trs() }];
  P.push({ mb: parts.leg, m: trs(0.33, 1.3, 0, 0, pose.lL || 0) }, { mb: parts.leg, m: trs(-0.33, 1.3, 0, 0, pose.lR || 0) });
  P.push({ mb: parts.arm, m: trs(0.8, 2.45, 0, 0, pose.aL || 0, 0.06) }, { mb: parts.arm, m: trs(-0.8, 2.45, 0, 0, pose.aR || 0, -0.06) });
  return { parts: P };
};
add('Survivors', 'You (player look A)', () => person(personParts('traveler', 'casual', defaultAv('A')), { aL: -0.15, aR: -0.15 }));
add('Survivors', 'Co-op player (look B)', () => person(personParts('traveler', 'casual', defaultAv('B')), { aL: -0.15, aR: -0.15 }));
for (const n of NPCS) add('Survivors', n.name, () => person(personParts('traveler', 'casual', n.look), { aL: -0.12, aR: -0.2 }));
add('Survivors', 'Flight attendant (intro)', () => person(personParts('traveler', 'casual', { hair: 3, hairCol: 1, skin: 2, shirt: 8, pants: 3, hat: 0, hatCol: 0, vest: 0 })));
add('Survivors', 'Ramp marshal (intro)', () => person(personParts('traveler', 'casual', { hair: 0, hairCol: 0, skin: 3, shirt: 6, pants: 0, hat: 3, hatCol: 2, vest: 1 }), { aL: -2.6, aR: -2.6 }));
add('Survivors', 'Passenger (crowd)', () => one(paxMesh(4)));
// zombies (drawn by the game's own zombie rig)
const ZB = [-1.4, 0, -1.4, 1.4, 4.4, 1.4];
for (let i = 0; i < 6; i++) add('Zombies', ['Zombie: traveler', 'Zombie: ramp agent', 'Zombie: pilot', 'Zombie: flight attendant', 'Zombie: security officer', 'Zombie: mechanic'][i], (c) => ({
  parts: [], bounds: ZB,
  draw: (items, t) => c.view.drawZombie(items, { look: i, scale: 1, y: 0, state: 'chase', ph: 0.25, runner: false, dead: false, hitT: 0 }, { x: 0, z: 0, yaw: 0 }, t, true),
}));
add('Zombies', 'Zombie: runner', (c) => ({
  parts: [], bounds: ZB,
  draw: (items, t) => c.view.drawZombie(items, { look: 1, scale: 1.04, y: 0, state: 'chase', ph: 0.45, runner: true, dead: false, hitT: 0 }, { x: 0, z: 0, yaw: 0 }, t, true),
}));
// weapons and items
for (const k of (WEAPON_ORDER || Object.keys(WEAPONS))) add('Weapons', WEAPONS[k].name, () => one(gunMesh(k)));
for (const id of ['axe', 'crowbar', 'hammer', 'wrench', 'pipe', 'golf', 'spear', 'nailbat', 'torch', 'flashlight', 'bottle', 'molotov', 'frag']) {
  add('Weapons and items', (ITEMS[id] && ITEMS[id].name) || id, () => one(toolMesh(id)));
}
add('Weapons and items', 'Supply bag', () => one(bagMesh(false)));
add('Weapons and items', 'Dropped pack (on death)', () => one(bagMesh(true)));

// ------------------------------------------------------------------ helpers
function boundsOf(parts) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const { mb, m } of parts) {
    const P = mb.p;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (Z < b[2]) b[2] = Z; if (X > b[3]) b[3] = X; if (Y > b[4]) b[4] = Y; if (Z > b[5]) b[5] = Z;
    }
  }
  return b;
}
// copy the triangles of the given meshes whose centre lies in the box (and above y0), recentred on the box; long
// triangles that merely pass through (walls, floors, rails of the next thing over) are left behind
function cutFrom(meshes, x0, z0, x1, z1, y0 = 0.09) {
  const out = new MB(), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, maxE = Math.max(8, Math.hypot(x1 - x0, z1 - z0) * 1.05);
  const d = (P, a, b) => Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
  for (const src of meshes) {
    const P = src.p, N = src.n, C = src.c, E = src.e;
    for (let t = 0; t < P.length; t += 9) {
      const x = (P[t] + P[t + 3] + P[t + 6]) / 3, z = (P[t + 2] + P[t + 5] + P[t + 8]) / 3, ymax = Math.max(P[t + 1], P[t + 4], P[t + 7]);
      if (x < x0 || x > x1 || z < z0 || z > z1 || ymax < y0) continue;
      if (Math.max(d(P, t, t + 3), d(P, t + 3, t + 6), d(P, t + 6, t)) > maxE) continue;
      for (let k = 0; k < 9; k += 3) { out.p.push(P[t + k] - cx, P[t + k + 1], P[t + k + 2] - cz); out.n.push(N[t + k], N[t + k + 1], N[t + k + 2]); }
      const v = t / 3; for (let k = 0; k < 3; k++) { out.c.push(C[(v + k) * 3], C[(v + k) * 3 + 1], C[(v + k) * 3 + 2]); out.e.push(E[v + k]); }
    }
  }
  return out;
}

// ------------------------------------------------------------------ the page
const canvas = $('gl');
let R;
try { R = new Renderer(canvas); } catch (e) { $('label').textContent = 'WebGL2 is not available in this browser.'; throw e; }
R.setShadowSize(2048);
const map = buildMap({ survival: true });
const view = new View(R, map);
const sources = map.meshes.filter(c => c.mb && (c.key === 'static' || c.key === 'trees' || (c.key.startsWith('b:') && c.part === 'lo'))).map(c => c.mb);
R.texCount = 0;   // the map's signs (built by the View) are not part of any model
const ctx = {
  view,
  cut: (x0, z0, x1, z1, y0) => one(cutFrom(sources, x0, z0, x1, z1, y0)),
  building: (id) => {
    const lo = map.meshes.find(c => c.key === 'b:' + id + ':lo'), hi = map.meshes.find(c => c.key === 'b:' + id + ':hi');
    const parts = [lo, hi].filter(Boolean).map(c => ({ mb: c.mb, m: trs() })), b = boundsOf(parts);
    const m = trs(-(b[0] + b[3]) / 2, 0, -(b[2] + b[5]) / 2);
    return { parts: parts.map(p => ({ mb: p.mb, m })) };
  },
};
const cache = new Map();
function load(i) {
  if (cache.has(i)) return cache.get(i);
  const e = M[i], made = e.make(ctx);
  const b = made.bounds || boundsOf(made.parts);
  const items = made.parts.filter(p => p.mb && p.mb.p.length).map(p => ({ mesh: R.mesh(p.mb), m: p.m, shadow: true }));
  const L = { items, draw: made.draw, b };
  cache.set(i, L);
  return L;
}
// a light floor that catches the shadow
const floorMesh = R.mesh(new MB().disc(0, 0, 1, 0, '#C7CDD5', 48));

let idx = 0, t0 = performance.now();
function go(i, push = true) {
  idx = ((i % M.length) + M.length) % M.length;
  const e = M[idx];
  $('label').innerHTML = `<small>${e.group} · ${idx + 1} / ${M.length}</small>${e.name}`;
  document.title = `${e.name} · Models · Survive the Airport`;
  for (const li of $('list').querySelectorAll('li')) li.classList.toggle('on', +li.dataset.i === idx);
  const on = $('list').querySelector('li.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  if (push) history.replaceState(null, '', `?i=${idx}`);
  t0 = performance.now();
}
// the list of every model, by group
{
  const ul = $('list'); let g = '';
  M.forEach((e, i) => {
    if (e.group !== g) { g = e.group; const h = document.createElement('li'); h.className = 'grp'; h.textContent = g; ul.appendChild(h); }
    const li = document.createElement('li'); li.dataset.i = i; li.textContent = `${i}. ${e.name}`; li.onclick = () => go(i); ul.appendChild(li);
  });
}
$('prev').onclick = () => go(idx - 1);
$('next').onclick = () => go(idx + 1);
addEventListener('keydown', (ev) => { if (ev.key === 'ArrowRight' || ev.key === 'PageDown') go(idx + 1); if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') go(idx - 1); });
const q = new URLSearchParams(location.search), qi = parseInt(q.get('i'), 10);
go(Number.isFinite(qi) ? qi : 0, false);
let freeze = null;   // tests: { yaw, el, zoom } freezes the camera
window.__gallery = { M, go, get idx() { return idx; }, view: (v) => { freeze = v; } };

const BG_TOP = hex('#F7F8FA'), BG_BOT = hex('#E4E8ED');
function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  R.resize(w, h, Math.min(2, devicePixelRatio || 1));
  const L = load(idx), b = L.b, t = (performance.now() - t0) / 1000;
  const cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2;
  const rad = Math.max(0.3, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2);
  const fov = 34 * PI / 180, aspect = w / Math.max(1, h), fit = Math.min(1, aspect);
  const dist = rad / Math.sin(fov / 2 * fit) * 1.04 * (freeze && freeze.zoom ? freeze.zoom : 1);
  const yaw = freeze ? freeze.yaw : 0.7 + t * 0.32, el = freeze ? freeze.el : 0.36;
  const eye = [cx + Math.sin(yaw) * Math.cos(el) * dist, cy + Math.sin(el) * dist, cz + Math.cos(yaw) * Math.cos(el) * dist];
  const vp = mul(perspective(fov, aspect, Math.max(0.01, dist - rad * 2.2), dist + rad * 4), lookAt(eye, [cx, cy, cz], [0, 1, 0]));
  const sunDir = (() => { const v = [-0.45, 0.78, 0.43], l = Math.hypot(...v); return v.map(x => x / l); })();
  const ext = rad * 1.25, tgt = [cx, cy, cz];
  const lightVP = mul(ortho(-ext, ext, -ext, ext, 1, rad * 8 + 10), lookAt([cx + sunDir[0] * (rad * 4 + 5), cy + sunDir[1] * (rad * 4 + 5), cz + sunDir[2] * (rad * 4 + 5)], tgt, [0, 1, 0]));
  const items = L.items.slice();
  if (L.draw) L.draw(items, t);
  items.push({ mesh: floorMesh, m: trs(cx, b[1] - 0.01, cz, 0, 0, 0, rad * 3, 1, rad * 3), shadow: false });
  R.render({
    items, vp, lightVP, shadowOn: true, sunDir, sunCol: [0.78, 0.76, 0.72], skyAmb: [0.44, 0.46, 0.5], gndAmb: [0.3, 0.29, 0.28],
    skyTop: BG_TOP, skyBot: BG_BOT, fogCol: BG_BOT, fogNear: 1e6, fogFar: 1e6 + 1, focus: [cx, 0, cz],
    night: 0, lights: 0, dusk: 0, lamps: new Float32Array(8), lampK: [0, 0], particles: [],
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
