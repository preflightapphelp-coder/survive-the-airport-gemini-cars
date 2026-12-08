// Draws a frame: the static airport, doors, wall-buys and signs, animated players and zombies (simple rigs built from
// the Meadowfield low-poly primitives), held guns, and the effects (muzzle flash, tracers, blood, sparks, explosions,
// the burning wreck). Dusk lighting with a flashlight pool around each player.
import { MB, shade, hex } from '../engine/mesh.js';
import { trs, mul, lookAt, ortho } from '../engine/math.js';
import { personParts, PAL } from '../render/models.js';
import { avKey } from '../render/avatar.js';
import { WEAPONS } from './defs.js';
import { buildingAt } from './map.js';
import { buildAirliner, AIR, deployM } from './airliner.js';
import { pieceMesh, doorLeafMesh, flameMesh, waterMesh, toolMesh, bagMesh, cartMesh, seatsMesh } from './survmodels.js';
import { PIECES, PIECE_ORDER, ITEMS } from './items.js';

// split a big static mesh into square chunks (by triangle centre) so far-away parts can be skipped
function chunkMB(mb, size) {
  const out = new Map(), P = mb.p, N = mb.n, C = mb.c, E = mb.e;
  for (let t = 0; t < P.length; t += 9) {
    const cx = (P[t] + P[t + 3] + P[t + 6]) / 3, cz = (P[t + 2] + P[t + 5] + P[t + 8]) / 3;
    const k = Math.floor(cx / size) + ':' + Math.floor(cz / size);
    let o = out.get(k); if (!o) out.set(k, o = { p: [], n: [], c: [], e: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
    for (let i = 0; i < 9; i++) { o.p.push(P[t + i]); o.n.push(N[t + i]); o.c.push(C[t + i]); }
    const v = t / 3; o.e.push(E[v], E[v + 1], E[v + 2]);
    for (let i = 0; i < 9; i += 3) { o.x0 = Math.min(o.x0, P[t + i]); o.x1 = Math.max(o.x1, P[t + i]); o.z0 = Math.min(o.z0, P[t + i + 2]); o.z1 = Math.max(o.z1, P[t + i + 2]); }
  }
  return [...out.values()];
}
function bboxMB(mb) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < mb.p.length; i += 3) { x0 = Math.min(x0, mb.p[i]); x1 = Math.max(x1, mb.p[i]); z0 = Math.min(z0, mb.p[i + 2]); z1 = Math.max(z1, mb.p[i + 2]); } return { x0, x1, z0, z1 }; }

// ------------------------------------------------------------------ models
export function gunMesh(key) {
  // Gun frame: grip at the origin, barrel toward +z, y up. Built from many small parts so it reads at a glance.
  const m = new MB(), metal = '#2B2E33', dark = '#1A1C20', steel = '#5A6068', tan = '#B59A6A', wood = '#7A5534', od = '#4B5A3A';
  const tg = (z, y = -0.22) => { m.box(0, y - 0.18, z + 0.05, 0.08, 0.04, 0.5, dark); m.box(0, y - 0.18, z + 0.28, 0.08, 0.2, 0.04, dark); m.box(0, y - 0.1, z + 0.12, 0.05, 0.16, 0.04, steel, { rx: 0.3 }); };   // trigger guard + trigger
  const grip = (z, c = dark, ang = -0.25) => { m.box(0, -0.62, z, 0.24, 0.58, 0.32, c, { rx: ang }); for (let k = 0; k < 4; k++) m.box(0, -0.58 + k * 0.12, z - 0.17 - k * 0.03, 0.26, 0.04, 0.03, shade(c, 1.4), { rx: ang }); };
  const rail = (z0, z1, y) => { m.box(0, y, (z0 + z1) / 2, 0.16, 0.06, z1 - z0, dark); for (let z = z0 + 0.06; z < z1; z += 0.14) m.box(0, y + 0.06, z, 0.17, 0.05, 0.06, metal); };
  const ironSights = (zr, zf, y) => { m.box(0, y, zr, 0.16, 0.16, 0.1, dark); m.box(0.05, y + 0.16, zr, 0.04, 0.08, 0.06, dark); m.box(-0.05, y + 0.16, zr, 0.04, 0.08, 0.06, dark); m.box(0, y, zf, 0.06, 0.24, 0.06, dark); m.sph(0, y + 0.26, zf, 0.05, 0.05, 0.05, '#E8F04A', { emi: 1.2, tiny: true }); };
  const barrel = (z0, len, d = 0.13, c = dark) => m.cyl(0, 0.08, z0 + len / 2, d, len, c, { axis: 'z', seg: 8 });
  const brake = (z, d = 0.2) => { m.cyl(0, 0.08, z, d, 0.36, metal, { axis: 'z', seg: 8 }); for (const k of [-0.08, 0.06]) m.box(0, 0.08, z + k, d + 0.04, 0.05, 0.05, dark); };
  const scope = (z, y, len = 1.2) => { m.cyl(0, y, z, 0.24, len, dark, { axis: 'z', seg: 10 }); m.cyl(0, y, z + len / 2 - 0.1, 0.34, 0.3, dark, { axis: 'z', seg: 10 }); m.cyl(0, y, z - len / 2 + 0.08, 0.3, 0.22, dark, { axis: 'z', seg: 10 }); m.cyl(0, y, z + len / 2 + 0.06, 0.28, 0.04, '#7FB6DE', { axis: 'z', seg: 10, emi: 0.7 }); m.cyl(0, y + 0.16, z, 0.12, 0.14, metal, { seg: 8 }); m.cyl(0.16, y, z, 0.12, 0.12, metal, { axis: 'x', seg: 8 }); for (const k of [-0.3, 0.3]) m.box(0, y - 0.2, z + k, 0.14, 0.14, 0.12, metal); };
  switch (key) {
    case 'pistol':
      m.box(0, -0.05, 0.3, 0.24, 0.2, 0.95, '#3A3D42');                    // frame
      m.box(0, 0.12, 0.34, 0.26, 0.26, 1.02, metal);                       // slide
      for (let k = 0; k < 5; k++) m.box(0, 0.14, -0.08 + k * 0.07, 0.27, 0.2, 0.03, dark);   // rear serrations
      m.box(0.13, 0.17, 0.42, 0.02, 0.1, 0.22, dark);                       // ejection port
      m.cyl(0, 0.1, 0.86, 0.1, 0.06, dark, { axis: 'z', seg: 8 });          // muzzle
      m.box(0, -0.12, 0.7, 0.18, 0.05, 0.28, dark);                         // accessory rail
      ironSights(-0.08, 0.76, 0.25); tg(0.08, -0.1); grip(-0.02, '#3A3D42', -0.2);
      m.box(0, -0.94, -0.12, 0.26, 0.08, 0.36, dark, { rx: -0.2 });        // mag base
      m.box(0, 0.32, -0.1, 0.08, 0.1, 0.08, dark);                          // hammer
      break;
    case 'smg':
      m.box(0, 0, 0.35, 0.3, 0.38, 1.3, metal);                             // receiver
      m.box(0, 0.22, 0.35, 0.26, 0.08, 1.2, '#3A3D42');
      m.box(0.16, 0.08, 0.35, 0.02, 0.14, 0.34, dark);                      // ejection port
      m.box(-0.16, 0.12, 0.7, 0.06, 0.06, 0.3, steel);                      // charging handle
      rail(-0.1, 0.9, 0.29); ironSights(-0.1, 0.9, 0.29);
      m.box(0, -0.55, 0.55, 0.2, 0.62, 0.26, dark, { rx: 0.08 }); m.box(0, -0.88, 0.58, 0.24, 0.08, 0.3, metal);   // mag
      tg(0.1); grip(-0.05);
      m.box(0, -0.25, 1.0, 0.14, 0.3, 0.14, dark, { rx: -0.2 });            // fore grip
      barrel(1.0, 0.45); m.cyl(0, 0.08, 1.5, 0.22, 0.5, dark, { axis: 'z', seg: 8 }); for (let k = 0; k < 4; k++) m.cyl(0, 0.08, 1.32 + k * 0.12, 0.24, 0.03, steel, { axis: 'z', seg: 8 });   // suppressor
      m.box(0, 0.02, -0.55, 0.08, 0.08, 0.7, steel); m.box(0, -0.1, -0.55, 0.08, 0.08, 0.7, steel); m.box(0, -0.06, -0.92, 0.1, 0.42, 0.1, dark);   // folding wire stock
      m.box(0.16, -0.05, 0.05, 0.03, 0.06, 0.1, '#D9443A');                 // selector
      break;
    case 'shotgun':
      m.box(0, -0.02, 0.15, 0.3, 0.42, 1.0, metal);                         // receiver
      m.box(0.16, 0.06, 0.25, 0.02, 0.18, 0.4, dark);                       // loading/ejection port
      barrel(0.65, 2.3, 0.18, metal); m.cyl(0, -0.12, 1.5, 0.15, 1.8, dark, { axis: 'z', seg: 8 });   // barrel + mag tube
      m.cyl(0, 0.08, 2.75, 0.22, 0.12, dark, { axis: 'z', seg: 8 });
      m.box(0, -0.14, 1.25, 0.32, 0.3, 0.9, wood); for (let k = 0; k < 6; k++) m.box(0, -0.14, 0.86 + k * 0.16, 0.34, 0.32, 0.04, shade(wood, 0.7));   // pump with grooves
      m.box(0, 0.32, 0.1, 0.06, 0.04, 2.4, dark); m.sph(0, 0.36, 2.7, 0.06, 0.06, 0.06, '#F0C53A', { emi: 1, tiny: true });   // vent rib + bead
      tg(0.0); grip(-0.15, wood, -0.35);
      m.box(0, -0.18, -0.78, 0.28, 0.42, 1.1, wood, { rx: 0.12 }); m.box(0, -0.25, -1.36, 0.3, 0.6, 0.1, dark, { rx: 0.12 });   // stock + recoil pad
      for (let k = 0; k < 4; k++) m.cyl(0.17, -0.2, -0.6 + k * 0.18, 0.1, 0.06, '#C9473B', { axis: 'x', seg: 6 });   // side saddle shells
      m.box(0, -0.42, 1.95, 0.05, 0.08, 0.05, steel); m.box(0, -0.42, -1.1, 0.05, 0.08, 0.05, steel);   // sling swivels
      break;
    case 'rifle':
      m.box(0, -0.05, 0.3, 0.3, 0.36, 1.1, tan);                            // lower
      m.box(0, 0.18, 0.4, 0.28, 0.2, 1.3, tan);                             // upper
      m.box(0.15, 0.12, 0.35, 0.02, 0.14, 0.4, dark); m.cyl(0.17, 0.1, 0.1, 0.12, 0.12, dark, { axis: 'x', seg: 6 });   // port + forward assist
      m.box(0, 0.28, -0.32, 0.22, 0.06, 0.18, dark);                        // charging handle
      rail(-0.2, 1.05, 0.31);
      m.box(0, 0.48, 0.25, 0.2, 0.22, 0.34, dark); m.box(0, 0.5, 0.42, 0.18, 0.16, 0.04, '#E8473A', { emi: 1.4 });   // red-dot optic
      m.box(0, 0.08, 1.45, 0.3, 0.32, 0.9, '#8A7A5A'); for (let k = 0; k < 4; k++) m.box(0.16, 0.08, 1.12 + k * 0.22, 0.02, 0.1, 0.12, dark);   // handguard with vents
      barrel(1.9, 0.6); brake(2.3);
      m.box(0, 0.4, 1.8, 0.06, 0.24, 0.06, dark);                           // front sight post
      m.box(0, -0.56, 0.5, 0.22, 0.6, 0.3, dark, { rx: 0.28 }); m.box(0, -0.86, 0.6, 0.24, 0.06, 0.32, metal, { rx: 0.28 });   // curved mag
      tg(0.0); grip(-0.12);
      m.box(0, 0.05, -0.55, 0.14, 0.14, 0.5, dark); m.box(0, -0.02, -0.95, 0.26, 0.42, 0.5, tan); m.box(0, -0.04, -1.22, 0.28, 0.46, 0.06, dark);   // buffer tube + stock
      m.box(0, -0.2, 1.2, 0.14, 0.3, 0.16, dark, { rx: -0.15 });            // vertical grip
      m.box(0.16, -0.02, 0.05, 0.03, 0.06, 0.1, '#D9443A');
      break;
    case 'dmr':
      m.box(0, -0.05, 0.35, 0.3, 0.38, 1.4, od); m.box(0, 0.17, 0.4, 0.27, 0.12, 1.5, od);
      m.box(0.16, 0.1, 0.35, 0.02, 0.12, 0.4, dark); m.box(0.18, 0.1, 0.05, 0.14, 0.06, 0.06, steel);   // bolt
      rail(-0.3, 1.1, 0.25); scope(0.35, 0.62, 1.5);
      m.box(0, 0.06, 1.6, 0.28, 0.3, 1.0, od); for (let k = 0; k < 5; k++) m.box(-0.15, 0.06, 1.2 + k * 0.2, 0.02, 0.12, 0.1, dark);
      barrel(2.1, 1.3, 0.12); brake(3.35, 0.18);
      for (const sd of [-1, 1]) m.box(sd * 0.12, -0.4, 1.95, 0.04, 0.6, 0.05, dark, { rz: sd * 0.35 });   // bipod
      m.box(0, -0.5, 0.55, 0.22, 0.48, 0.32, dark); m.box(0, -0.76, 0.55, 0.24, 0.05, 0.34, metal);
      tg(0.0); grip(-0.12, dark, -0.3);
      m.box(0, -0.12, -0.8, 0.28, 0.5, 1.1, od); m.box(0, 0.16, -0.75, 0.24, 0.12, 0.5, dark); m.box(0, -0.15, -1.38, 0.3, 0.6, 0.08, dark);   // stock, cheek rest, pad
      break;
    case 'lmg':
      m.box(0, -0.05, 0.35, 0.42, 0.5, 1.6, '#3A3F46');                      // receiver
      m.box(0, 0.26, 0.15, 0.4, 0.14, 0.9, metal); m.box(0, 0.34, -0.25, 0.32, 0.06, 0.14, dark);   // feed cover + latch
      rail(0.65, 1.15, 0.24); ironSights(-0.2, 2.6, 0.26);
      m.box(0, -0.05, 1.5, 0.36, 0.38, 0.9, dark); for (let k = 0; k < 5; k++) m.cyl(0.19, -0.05, 1.15 + k * 0.17, 0.1, 0.03, metal, { axis: 'x', seg: 6 });   // heat shield with holes
      barrel(1.9, 0.9, 0.16); m.cyl(0, 0.08, 2.9, 0.22, 0.3, metal, { axis: 'z', seg: 6 });
      m.box(0, 0.32, 1.3, 0.08, 0.16, 0.5, dark, { rx: 0.4 });               // carry handle
      m.box(0.32, -0.55, 0.3, 0.42, 0.6, 0.7, '#5A5030'); m.box(0.32, -0.25, 0.3, 0.44, 0.05, 0.72, '#4A4228');   // ammo box
      for (let k = 0; k < 6; k++) m.box(0.2, -0.12 + k * 0.05, 0.25 + k * 0.02, 0.14, 0.04, 0.1, '#C9A54A');   // belt links
      tg(0.0); grip(-0.12);
      for (const sd of [-1, 1]) m.box(sd * 0.18, -0.5, 2.3, 0.05, 0.8, 0.06, dark, { rz: sd * 0.4 });   // bipod
      m.box(0, -0.12, -0.75, 0.32, 0.5, 0.9, '#3A3F46'); m.box(0, -0.15, -1.22, 0.34, 0.58, 0.08, dark);
      break;
  }
  return m;
}
const SKINS = ['#7FA06A', '#8FA77C', '#9BA382', '#6E8C64', '#A3A08C', '#7D946F'];
const LOOKS = [
  { top: '#D07A3A', legs: '#3E4F6E', extra: 'traveler' },   // traveler
  { top: '#C8D83A', legs: '#2E3E5C', extra: 'hivis' },      // ramp agent
  { top: '#E8E8EA', legs: '#1F2A44', extra: 'pilot' },      // pilot
  { top: '#B53A3A', legs: '#3A2E2E', extra: 'crew' },       // flight attendant
  { top: '#8FB4D6', legs: '#2B2F3A', extra: 'tsa' },        // security
  { top: '#5E6E7E', legs: '#5E6E7E', extra: 'mech' },       // mechanic
];
function zombieParts(i) {
  const L = LOOKS[i % LOOKS.length], skin = SKINS[i % SKINS.length], blood = '#5A1612';
  const torso = new MB(), head = new MB(), arm = new MB(), leg = new MB();
  torso.box(0, 0, 0, 1.3, 1.38, 0.82, L.top);
  torso.box(0, -0.05, 0, 1.34, 0.26, 0.86, L.legs);
  torso.box(0.25, 0.4, 0.42, 0.5, 0.45, 0.04, blood); torso.box(-0.35, 0.9, 0.42, 0.3, 0.3, 0.04, blood); torso.box(0.1, 0.2, -0.42, 0.6, 0.6, 0.04, shade(L.top, 0.6));
  if (L.extra === 'hivis') { torso.box(0, 0.35, 0.43, 1.32, 0.12, 0.02, '#F5F5F5', { emi: 0.5 }); torso.box(0, 0.75, 0.43, 1.32, 0.12, 0.02, '#F5F5F5', { emi: 0.5 }); }
  if (L.extra === 'pilot') { torso.box(0, 0.1, 0.42, 0.18, 1.2, 0.04, '#1F2A44'); for (const s of [-1, 1]) torso.box(s * 0.55, 1.33, 0, 0.3, 0.08, 0.5, PAL.gold); }
  if (L.extra === 'crew') torso.box(0, 1.05, 0.42, 0.6, 0.18, 0.04, '#F2D24A');
  if (L.extra === 'tsa') torso.box(-0.3, 0.95, 0.42, 0.28, 0.22, 0.04, '#D9C26A');
  if (L.extra === 'mech') torso.box(0, 0.6, 0.42, 0.9, 0.5, 0.04, '#4A5866');
  // head (in the torso frame; the torso pivots at the hip)
  head.sph(0, 1.8, 0.1, 1.22, 1.28, 1.18, skin);
  head.sph(0.25, 1.86, 0.62, 0.2, 0.2, 0.12, '#FFE14A', { emi: 1.6, lo: true }); head.sph(-0.25, 1.86, 0.62, 0.2, 0.2, 0.12, '#FFE14A', { emi: 1.6, lo: true });
  head.box(0, 1.42, 0.55, 0.5, 0.14, 0.12, '#2A0E0C');
  head.sph(0, 2.1, -0.08, 1.26, 0.8, 1.22, ['#2A2420', '#4A3A2A', '#1E1E1E', '#6A5A4A', '#3A3030', '#5A5A60'][i % 6]);
  if (L.extra === 'pilot') { head.sph(0, 2.25, 0, 1.34, 0.5, 1.32, '#1F2A44'); head.box(0, 2.25, 0.62, 1.0, 0.1, 0.4, '#1A1A1A'); head.box(0, 2.42, 0.6, 0.3, 0.2, 0.05, PAL.gold); }
  if (L.extra === 'hivis') { head.sph(0, 2.3, 0, 1.3, 0.62, 1.3, '#E8E8E0'); }
  head.box(0.3, 1.6, 0.58, 0.3, 0.3, 0.06, blood);
  arm.box(0, -1.15, 0, 0.36, 1.15, 0.4, L.top); arm.box(0, -1.15, 0, 0.32, 0.45, 0.36, skin); arm.sph(0, -1.25, 0, 0.38, 0.4, 0.38, skin, { lo: true });
  leg.box(0, -1.25, 0, 0.5, 1.25, 0.55, L.legs); leg.box(0, -1.25, 0.08, 0.52, 0.22, 0.7, '#2A2420');
  return { torso, head, arm, leg };
}

// ------------------------------------------------------------------ sign atlas (canvas text on self-lit quads)
function signAtlas(signs) {
  const AH = Math.max(1024, 1 << Math.ceil(Math.log2(Math.max(1, signs.length) * 64)));
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = AH;
  const g = cv.getContext('2d'), RH = 64, pos = [], uv = [], nrm = [];
  signs.forEach((s, i) => {
    const y0 = i * RH, pw = Math.min(1024, Math.round(RH * s.w / s.h));
    g.fillStyle = s.bg; g.fillRect(0, y0, pw, RH);
    g.fillStyle = s.fg; g.font = `800 ${Math.round(RH * 0.62)}px system-ui, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s.text, pw / 2, y0 + RH / 2 + 2, pw - 12);
    const u1 = pw / 1024, v0 = y0 / AH, v1 = (y0 + RH) / AH;
    const f = s.face, hw = s.w / 2;
    // left/right edge points as seen by someone looking at the face
    let L, R, n;
    if (f === 1) { L = [s.x - hw, s.z]; R = [s.x + hw, s.z]; n = [0, 0, 1]; }
    else if (f === -1) { L = [s.x + hw, s.z]; R = [s.x - hw, s.z]; n = [0, 0, -1]; }
    else if (f === 2) { L = [s.x, s.z + hw]; R = [s.x, s.z - hw]; n = [1, 0, 0]; }
    else { L = [s.x, s.z - hw]; R = [s.x, s.z + hw]; n = [-1, 0, 0]; }
    const A = [L[0], s.y, L[1]], B = [R[0], s.y, R[1]], C = [R[0], s.y + s.h, R[1]], D = [L[0], s.y + s.h, L[1]];
    pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    uv.push(0, v1, u1, v1, u1, v0, 0, v1, u1, v0, 0, v0);
    for (let k = 0; k < 6; k++) nrm.push(...n);
  });
  return { pos, uv, nrm, cv };
}

// ------------------------------------------------------------------ particles
class Fx {
  constructor() { this.p = []; this.lines = []; this.decals = []; this.decalDirty = false; }
  add(kind, x, y, z, vx, vy, vz, life, g = 0) { if (this.p.length < 2500) this.p.push({ kind, x, y, z, vx, vy, vz, life, max: life, g }); }
  burst(kind, x, y, z, n, spd, life, g = 0, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.2, s = spd * (0.4 + Math.random() * 0.8);
      this.add(kind, x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up, Math.sin(a) * Math.cos(e) * s, life * (0.6 + Math.random() * 0.6), g);
    }
  }
  line(a, b, life = 0.07, col = 'tracer') { this.lines.push({ a, b, life, col }); }
  decal(x, z, r) { this.decals.push([x, z, r]); if (this.decals.length > 60) this.decals.shift(); this.decalDirty = true; }
  step(dt) {
    for (const q of this.p) { q.life -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.05 && q.g) { q.y = 0.05; q.vx *= 0.5; q.vz *= 0.5; q.vy = 0; } }
    this.p = this.p.filter(q => q.life > 0);
    for (const l of this.lines) l.life -= dt;
    this.lines = this.lines.filter(l => l.life > 0);
  }
}
const FXCOL = {
  blood: { color: [0.55, 0.04, 0.03, 0.95], size: 5, mode: 'points' },
  gore: { color: [0.38, 0.03, 0.02, 1], size: 8, mode: 'points' },
  spark: { color: [1, 0.85, 0.45, 1], size: 7, mode: 'glow' },
  muzzle: { color: [1, 0.78, 0.35, 1], size: 46, mode: 'glow' },
  dust: { color: [0.45, 0.38, 0.3, 0.75], size: 9, mode: 'points' },
  fire: { color: [1, 0.5, 0.12, 0.9], size: 26, mode: 'glow' },
  smoke: { color: [0.16, 0.14, 0.14, 0.55], size: 22, mode: 'points' },
  boom: { color: [1, 0.62, 0.2, 1], size: 60, mode: 'glow' },
  nade: { color: [0.15, 0.2, 0.12, 1], size: 9, mode: 'points' },
  heal: { color: [0.4, 1, 0.6, 1], size: 9, mode: 'glow' },
  glint: { color: [1, 0.92, 0.55, 1], size: 6, mode: 'glow' },
  ember: { color: [1, 0.6, 0.2, 1], size: 5, mode: 'glow' },
};

export class View {
  constructor(R, M) {
    this.R = R; this.M = M; this.fx = new Fx(); this.time = 0;
    // the scenery: big meshes are split into 120-unit chunks with a bounding box each, culled by distance in draw()
    this.static = [];
    for (const c of M.meshes) {
      if (c.key === 'static' || c.key === 'trees') {
        for (const ch of chunkMB(c.mb, 120)) this.static.push({ ...c, mb: null, mesh: R.mesh(ch), x0: ch.x0, x1: ch.x1, z0: ch.z0, z1: ch.z1 });
      } else {
        // the ground's layers (grass 0, paving ~0.03, markings ~0.07) are pulled further apart so they never shimmer
        // against each other in the distance (z-fighting), e.g. from the airliner on approach
        if (c.key === 'ground') for (let i = 1; i < c.mb.p.length; i += 3) if (c.mb.p[i] > 0.001 && c.mb.p[i] < 0.2) c.mb.p[i] *= 2;
        this.static.push({ ...c, mb: null, mesh: R.mesh(c.mb), ...(c.key === 'ground' ? { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 } : bboxMB(c.mb)) });
      }
    }
    for (const c of this.static) c.m = trs();
    for (const d of M.doors) { d.mesh = R.mesh(d.mb); d.m = trs(); }
    // wall-buy boards: a dark chalkboard, a chalk outline and the gun itself
    const wb = new MB();
    for (const w of M.wallbuys) {
      const yaw = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][w.face], base = trs(w.x, 0, w.z, yaw);
      wb.setBase(base);
      wb.box(0, 1.1, 0, 5.2, 2.3, 0.25, '#23302A'); wb.box(0, 1.1, 0.14, 5.4, 0.12, 0.08, '#8A6A44'); wb.box(0, 3.3, 0.14, 5.4, 0.12, 0.08, '#8A6A44');
      wb.box(0, 1.25, 0.2, 4.6, 0.06, 0.04, '#E8E8DE', { emi: 0.6 }); wb.box(0, 3.08, 0.2, 4.6, 0.06, 0.04, '#E8E8DE', { emi: 0.6 });
      wb.box(-2.3, 1.25, 0.2, 0.06, 1.9, 0.04, '#E8E8DE', { emi: 0.6 }); wb.box(2.3, 1.25, 0.2, 0.06, 1.9, 0.04, '#E8E8DE', { emi: 0.6 });
      wb.setBase(null);
      const g = gunMesh(w.wpn);
      let z0 = 1e9, z1 = -1e9; for (let i = 2; i < g.p.length; i += 3) { z0 = Math.min(z0, g.p[i]); z1 = Math.max(z1, g.p[i]); }
      const gs = Math.min(1.5, 4.4 / (z1 - z0)), gm = mul(base, trs(-(z0 + z1) / 2 * gs, 2.3, 0.45, Math.PI / 2, 0, 0, gs, gs, gs));
      const tmp = new MB(); tmp.p = g.p; tmp.n = g.n; tmp.c = g.c; tmp.e = g.e.map(e => Math.max(e, 0.25));
      mergeXf(wb, tmp, gm);
    }
    this.wallbuys = { mesh: R.mesh(wb), m: trs() };
    this.signs = signAtlas(M.signs); this.activate();
    // rigs
    this.zrig = []; for (let i = 0; i < LOOKS.length; i++) { const p = zombieParts(i); this.zrig.push({ torso: R.mesh(p.torso), head: R.mesh(p.head), arm: R.mesh(p.arm), leg: R.mesh(p.leg) }); }
    this.prig = new Map(); this.guns = {}; for (const k of Object.keys(WEAPONS)) this.guns[k] = R.mesh(gunMesh(k));
    const nm = new MB(); nm.sph(0, 0, 0, 0.6, 0.75, 0.6, '#3D4A2E'); nm.box(0, 0.3, 0, 0.2, 0.25, 0.2, '#B5A040'); this.nadeMesh = R.mesh(nm);
    const dm = new MB(); this.decalMesh = R.mesh(dm);
    // the arrow under the local player (so you always find yourself)
    const ring = new MB(); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; ring.box(Math.cos(a) * 1.7, 0.08, Math.sin(a) * 1.7, 0.5, 0.05, 0.22, '#5FD0FF', { ry: -a, emi: 1.2 }); } ring.box(0, 0.08, 2.4, 0.5, 0.05, 1.2, '#5FD0FF', { emi: 1.4 });
    this.ringMesh = R.mesh(ring);
    this.fireT = 0;
    const A = buildAirliner(); this.air = {}; for (const k in A) this.air[k] = R.mesh(A[k]);
    if (M.survival) {   // survival: buildable pieces, tools, bags, carts
      this.pieces = {}; for (const k of PIECE_ORDER) this.pieces[k] = R.mesh(pieceMesh(k));
      this.doorLeaf = R.mesh(doorLeafMesh()); this.flame = R.mesh(flameMesh()); this.water = R.mesh(waterMesh());
      this.tools = {}; for (const k of ['axe', 'pipe', 'golf', 'spear', 'nailbat', 'crowbar', 'hammer', 'wrench', 'torch', 'flashlight', 'bottle', 'molotov', 'frag']) this.tools[k] = R.mesh(toolMesh(k));
      this.bag = R.mesh(bagMesh(false)); this.deathBag = R.mesh(bagMesh(true)); this.cart = R.mesh(cartMesh()); this.seats = R.mesh(seatsMesh());
    }
  }
  // survival: your buildings, dropped bags, carts and seat rows, the survivors, the build ghost, loot glints
  survItems(items, W, S, cx, cz) {
    const near = (x, z, r) => Math.abs(x - cx) < r && Math.abs(z - cz) < r, t = this.time;
    for (const s of W.structs) {
      if (!near(s.x, s.z, 220)) continue;
      const D = PIECES[s.type], m = trs(s.x, s.lv ? 2.4 : 0, s.z, s.rot * Math.PI / 2), k = s.hp / s.maxHp;
      const tint = k < 0.99 ? [0.55 + 0.45 * k, 0.5 + 0.5 * k, 0.48 + 0.52 * k] : null;
      items.push({ mesh: this.pieces[s.type], m, tint, shadow: true });
      if (D.door) { s.anim = (s.anim || 0) + ((s.open ? 1 : 0) - (s.anim || 0)) * 0.2; items.push({ mesh: this.doorLeaf, m: mul(m, trs(-1, 0, 0, -s.anim * 1.7, 0, 0)), tint, shadow: true }); items.push({ mesh: this.doorLeaf, m: mul(m, trs(1, 0, 0, Math.PI + s.anim * 1.7, 0, 0)), tint, shadow: true }); }
      if (D.fire && s.fuel > 0) {
        const f = 0.85 + Math.sin(t * 13 + s.x) * 0.1 + Math.sin(t * 7.3) * 0.06;
        items.push({ mesh: this.flame, m: trs(s.x, 0.2, s.z, t * 2, 0, 0, f, f * (1 + Math.sin(t * 9) * 0.1), f), shadow: false });
        if (Math.random() < 0.35) this.fx.add('ember', s.x + (Math.random() - 0.5) * 0.6, 1.2, s.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, 2 + Math.random() * 2, (Math.random() - 0.5) * 0.8, 1.0);
        if (Math.random() < 0.08) this.fx.add('smoke', s.x, 2, s.z, 0.6, 2, 0.2, 2.2);
      }
      if (D.collector && s.water > 0) items.push({ mesh: this.water, m: trs(s.x, 0.2 + s.water * 0.3, s.z), shadow: false });
    }
    for (const m of W.movables) if (near(m.x, m.z, 200)) items.push({ mesh: m.type === 'cart' ? this.cart : this.seats, m: trs(m.x, 0, m.z, m.rot * Math.PI / 2), shadow: true });
    for (const b of W.bags) if (near(b.x, b.z, 200)) items.push({ mesh: b.deathBag ? this.deathBag : this.bag, m: trs(b.x, 0, b.z, (b.x * 7) % 6), shadow: true, over: b.deathBag ? [1, 0.3, 0.2, 0.15 + 0.15 * Math.sin(t * 4)] : null });
    for (const f of W.fires) if (near(f.x, f.z, 200) && Math.random() < 0.9) this.fx.add('fire', f.x + (Math.random() - 0.5) * f.r * 1.3, 0.3, f.z + (Math.random() - 0.5) * f.r * 1.3, 0, 3 + Math.random() * 3, 0, 0.6);
    for (const q of W.npcs) {
      if (q.state === 'dead' || !near(q.x, q.z, 200)) continue;
      if (q.pose === 'sleep') {   // asleep in a bed: lying on the mattress, a slow breath
        const rig = this.playerRig(q.def.look), br = Math.sin(t * 1.3 + q.x) * 0.02;
        const base = mul(trs(q.x, 0.86 + br, q.z, q.yaw), trs(0, 0, 1.75, 0, -Math.PI / 2, 0, 0.9, 0.9, 0.9));   // head on the pillow end
        items.push({ mesh: rig.body, m: base, shadow: true });
        for (const sx of [0.33, -0.33]) items.push({ mesh: rig.leg, m: mul(base, trs(sx, 1.3, 0, 0, 0)), shadow: true });
        for (const sx of [0.8, -0.8]) items.push({ mesh: rig.arm, m: mul(base, trs(sx, 2.45, 0, 0, 0.1)), shadow: true });
        if (Math.random() < 0.01) this.fx.add('glint', q.x, 2.4, q.z, 0.2, 0.5, 0, 1.6);
        continue;
      }
      // what they're doing at the base shows in their hands: stirring the fire, hammering at the bench, tending
      const a = q.anim, beat = (k) => ((t * k + (q.ph || 0)) % 1) * 0.35;
      const hold = q.def.role === 'guard' ? null : a === 'work' ? 'hammer' : 'fists';
      const fake = { av: q.def.look, walkPh: q.ph || 0, moved: q.moving ? 1 : 0, hold, wkey: 'pistol', shotT: 0, reloadT: 0, sprint: false, y: q.y || 0,
        swingT: a === 'work' ? beat(1.4) : a === 'cook' ? beat(0.6) : a === 'rummage' || a === 'tend' ? beat(0.45) : 0 };
      this.drawPlayer(items, fake, { x: q.x, z: q.z, yaw: q.yaw }, t, false);
    }
    if (S.ghost) {
      const g = S.ghost, m = trs(g.x, g.lv ? 2.4 : 0, g.z, g.rot * Math.PI / 2), col = g.ok ? [0.3, 1, 0.45, 0.62] : [1, 0.25, 0.2, 0.62];
      items.push({ mesh: this.pieces[g.type], m, over: col, shadow: false });
      if (PIECES[g.type].door) { items.push({ mesh: this.doorLeaf, m: mul(m, trs(-1, 0, 0)), over: col, shadow: false }); items.push({ mesh: this.doorLeaf, m: mul(m, trs(1, 0, 0, Math.PI)), over: col, shadow: false }); }
    }
    // loot glints: a faint sparkle over containers you have not searched (or that have refilled) close to you
    if (S.me && (this.glintT = (this.glintT || 0) - 1) <= 0) {
      this.glintT = 6;
      for (const c of this.M.containers) {
        if (c.empty && W.total < c.refillAt) continue;
        const d = Math.hypot(c.x - S.me.x, c.z - S.me.z); if (d > 26) continue;
        if (Math.random() < 0.5) this.fx.add('glint', c.x + (Math.random() - 0.5) * 1.2, 1.4 + Math.random() * 1.2, c.z + (Math.random() - 0.5) * 1.2, 0, 0.6, 0, 0.7);
      }
      for (const b of W.bags) if (Math.hypot(b.x - S.me.x, b.z - S.me.z) < 30) this.fx.add('glint', b.x, 1.6, b.z, 0, 0.8, 0, 0.7);
    }
  }
  // the sign atlas lives in the renderer: whichever map is in use puts its own back
  activate() { const sa = this.signs; this.R.setSigns(sa.pos, sa.uv, sa.nrm, sa.cv); }
  // the airliner: pose matrix (or the parked one), doors 0..1, slide 0..1, inside = camera in the cabin (hide the skin)
  planeItems(items, o = {}) {
    const P = this.M.myPlane; if (!P) return;
    const st = o.state || P.state, base = o.m || trs(P.x, 0, P.z, P.yaw), A = this.air;
    if (!o.inside) items.push({ mesh: o.cabin && A.shellCut ? A.shellCut : A.shell, m: base });   // 3c: the cutscene's skin has the rear doorway cut out
    items.push({ mesh: A.rest, m: base });
    // high-lift surfaces (slats and flaps out on approach, spoilers up on touchdown) and the wing-tip strobes
    for (const [k, v] of [['slat', o.slats || 0], ['flap', o.flaps || 0], ['spoil', o.spoil || 0]]) for (const sd of ['L', 'R']) {
      const D = deployM(k + sd, v); items.push({ mesh: A[k + sd], m: D ? mul(base, D) : base });
    }
    if (o.strobe) items.push({ mesh: A.strobe, m: base, shadow: false });
    if (o.cabin) items.push({ mesh: A.cabin, m: base });
    const door = (mesh, side, k) => { const a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1); items.push({ mesh, m: mul(base, trs(side * 0.75 * a, 0, 2.5 * b)) }); };
    door(A.doorF, AIR.frontDoor.side, st.front); door(A.doorR, AIR.rearDoor.side, st.rear);
    if (st.slide > 0) {
      const S = AIR.slide, k = Math.min(1, st.slide), wob = 1 + Math.sin(k * 14) * 0.06 * (1 - k);
      items.push({ mesh: A.slide, m: mul(base, mul(trs(S.x0, AIR.FLOOR, S.z, 0, 0, S.ang), trs(-S.L * k / 2, 0, 0, 0, 0, 0, k, 0.35 + 0.65 * k * wob, wob))) });
    }
  }
  playerRig(av) {
    const k = avKey(av); let r = this.prig.get(k);
    if (!r) { const p = personParts('traveler', 'casual', av); r = { body: this.R.mesh(p.body), arm: this.R.mesh(p.arm), leg: this.R.mesh(p.leg) }; this.prig.set(k, r); }
    return r;
  }
  rebuildDecals() {
    const m = new MB();
    for (const [x, z, r] of this.fx.decals) m.disc(x, z, r, 0.075, '#4A0F0C', 10, -1);
    this.R.updateMesh(this.decalMesh, m); this.fx.decalDirty = false;
  }

  // ------------------------------------------------------------------ frame
  draw(world, cam, localId, dt, opts = {}) {
    this.time += dt;
    const R = this.R, items = [], t = this.time, me = world.players.get(localId);
    this.fx.step(dt);
    if (this.fx.decalDirty) this.rebuildDecals();
    // cut-away: hide the walls/roof of the building the local player is in
    const inB = me && !opts.menu ? buildingAt(this.M, me.x, me.z) : null;
    const cx = cam.tx, cz = cam.tz, cullR = opts.menu ? 1e9 : (opts.cullR || 330), shR = 120;
    for (const c of this.static) {
      if (c.part === 'hi' && inB && inB.id === c.cut) continue;
      const dx = Math.max(c.x0 - cx, 0, cx - c.x1), dz = Math.max(c.z0 - cz, 0, cz - c.z1), d = Math.hypot(dx, dz);
      if (d > cullR) continue;
      if (opts.ground && c.key === 'ground') { items.push({ mesh: opts.ground, m: c.m, shadow: true, blanket: false }); continue; }   // the cutscene's layered copy
      items.push({ mesh: c.mesh, m: c.m, shadow: c.shadow !== false && (opts.menu || d < shR), blanket: false });
    }
    if (world.mode === 'survival' && opts.surv) this.survItems(items, world, opts.surv, cx, cz);
    items.push({ mesh: this.wallbuys.mesh, m: this.wallbuys.m });
    this.planeItems(items, opts.plane || {});
    if (opts.extra) for (const it of opts.extra) items.push(it);
    items.push({ mesh: this.decalMesh, m: trs(), shadow: false });
    for (const d of this.M.doors) {
      if (d.open) { d.t = Math.min(1.2, d.t + dt); if (d.t >= 1.2) continue; }
      items.push({ mesh: d.mesh, m: trs(0, -7.6 * Math.min(1, d.t), 0), shadow: !d.open });
    }
    // zombies
    const fx = cam.tx, fz = cam.tz;
    for (const z of world.zombies) {
      const pos = this.interp(z, world.authority);
      if (Math.abs(pos.x - fx) > 130 || Math.abs(pos.z - fz) > 130) continue;
      this.drawZombie(items, z, pos, t);
    }
    // players
    for (const p of world.players.values()) {
      if (p.dead || (opts.hideMe && p.id === localId)) continue;
      const pos = p.local || world.authority ? { x: p.x, z: p.z, yaw: p.yaw } : this.interp(p, false);
      this.drawPlayer(items, p, pos, t, p.id === localId);
    }
    for (const n of world.nades) items.push({ mesh: this.nadeMesh, m: trs(n.x, n.y, n.z, t * 9, t * 7), shadow: true });
    // the wreck on the runway keeps burning
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = 0.05;
      for (const [x, y, z] of this.M.fires) {
        if (Math.abs(x - fx) > 160 || Math.abs(z - fz) > 160) continue;
        this.fx.add('fire', x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, 4 + Math.random() * 3, (Math.random() - 0.5) * 1.5, 0.7);
        if (Math.random() < 0.5) this.fx.add('smoke', x, y + 3, z, (Math.random() - 0.5) * 2 + 1.5, 3 + Math.random() * 2, (Math.random() - 0.5) * 2, 2.5);
      }
    }
    // particles
    const parts = [];
    const groups = {};
    for (const q of this.fx.p) (groups[q.kind] || (groups[q.kind] = [])).push(q.x, q.y, q.z);
    for (const k in groups) { const C = FXCOL[k]; parts.push({ data: new Float32Array(groups[k]), color: C.color, size: C.size, mode: C.mode }); }
    if (opts.parts) for (const p of opts.parts) parts.push(p);
    if (this.fx.lines.length) {
      const L = []; for (const l of this.fx.lines) L.push(...l.a, ...l.b);
      parts.push({ data: new Float32Array(L), color: [1, 0.9, 0.55, 0.9], size: 1, mode: 'lines' });
      const G = []; for (const l of this.fx.lines) { for (let k = 1; k <= 6; k++) { const u = k / 7; G.push(l.a[0] + (l.b[0] - l.a[0]) * u, l.a[1] + (l.b[1] - l.a[1]) * u, l.a[2] + (l.b[2] - l.a[2]) * u); } }
      parts.push({ data: new Float32Array(G), color: [1, 0.85, 0.5, 0.5], size: 4, mode: 'glow' });
    }
    // lighting: dusk over Meadowfield
    const sunDir = norm3([-0.62, 0.5, 0.42]);
    const tgt = [cam.tx, cam.ty || 0, cam.tz], ext = 85;
    const L = lookAt([tgt[0] + sunDir[0] * 500, sunDir[1] * 500, tgt[2] + sunDir[2] * 500], tgt, [0, 1, 0]);
    const lightVP = snapShadow(mul(ortho(-ext, ext, -ext, ext, 100, 1100), L), R.shadowSize || 2048);
    const lamps = new Float32Array(8), lampK = [0, 0];
    let li = 0;
    for (const p of world.players.values()) {
      if (li > 1 || p.dead) continue;
      lamps[li * 4] = p.x; lamps[li * 4 + 1] = p.z; lamps[li * 4 + 2] = Math.sin(p.yaw) * 6; lamps[li * 4 + 3] = Math.cos(p.yaw) * 6; lampK[li] = 0.4; li++;
    }
    const F = {
      items, vp: cam.vp, lightVP, shadowOn: opts.shadows !== false, sunDir, sunCol: [0.9, 0.62, 0.42], skyAmb: [0.32, 0.36, 0.48], gndAmb: [0.21, 0.2, 0.19],
      skyTop: hex('#16152E'), skyBot: hex('#8E4A3A'), fogCol: hex('#2E2430'), fogNear: 110, fogFar: 300, focus: [cam.tx, 0, cam.tz],
      night: 0.5, lights: 0.45, dusk: 0.12, lamps, lampK, particles: parts,
    };
    if (opts.light) Object.assign(F, opts.light);
    if (opts.lamps) { F.lamps = opts.lamps.data; F.lampK = opts.lamps.k; }
    if (opts.logDepth) { F.logDepth = true; F.logFar = opts.logFar; F.shadowSlope = opts.shadowSlope || 0; }   // cutscene only
    if (opts.shadowExt) F.lightVP = snapShadow(mul(ortho(-opts.shadowExt, opts.shadowExt, -opts.shadowExt, opts.shadowExt, 100, 1100), L), R.shadowSize || 2048);
    R.render(F);
  }
  interp(o, authority) {
    if (authority || o.at === undefined) return { x: o.x, z: o.z, yaw: o.yaw };
    const k = Math.min(1, (performance.now() - o.at) / 90);
    const x = o.px + (o.x - o.px) * k, z = o.pz + (o.z - o.pz) * k;
    let d = ((o.yaw - o.pyaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const yaw = o.pyaw + d * k;
    o.ix = x; o.iz = z; o.iyaw = yaw;
    return { x, z, yaw };
  }
  drawZombie(items, z, pos, t, noGhost = false) {
    const rig = this.zrig[(z.look || 0) % this.zrig.length], s = z.scale || 1;
    let base = trs(pos.x, z.y || 0, pos.z, pos.yaw, 0, 0, s, s, s);
    const ghost = [0.95, 0.2, 0.12];
    let over = z.hitT > 0 || (z.hitFlashT && performance.now() - z.hitFlashT < 110) ? [1, 1, 1, 0.55] : null;
    if (z.dead) {
      const k = Math.min(1, z.t / 0.45), sink = Math.max(0, z.t - 1.3) * 2.2;
      const dir = (z.killDir || 0) - pos.yaw;   // fall away from the shot
      base = mul(trs(pos.x, -sink, pos.z, pos.yaw, 0, 0, s, s, s), trs(0, 0, 0, dir, 0, 0));
      base = mul(base, trs(0, 0, 0, 0, k * 1.45, 0));
      base = mul(base, trs(0, 0, 0, -dir, 0, 0));
      over = null;
    }
    const ph = z.ph || 0, run = z.runner, moving = !z.dead && z.state !== 'attack' && z.state !== 'rise';
    const flinch = z.hitT > 0 || (z.hitFlashT && performance.now() - z.hitFlashT < 140) ? -0.38 : 0;
    const lean = (run ? 0.45 : 0.25) + flinch;
    const torso = mul(base, trs(0, 1.25, 0, Math.sin(ph * 0.5) * 0.08, lean, Math.sin(ph) * (run ? 0.05 : 0.12)));
    const sw = moving ? Math.sin(ph * Math.PI) * (run ? 0.9 : 0.55) : 0;
    const push = (mesh, m) => items.push({ mesh, m, ghost: z.dead || noGhost ? null : ghost, over, shadow: true });
    push(rig.torso, torso);
    if (!z.headless) push(rig.head, torso);
    // arms: reaching forward (walkers), pumping (runners), swinging down in an attack
    let aL = -1.35 + Math.sin(ph * 1.3) * 0.15, aR = -1.25 - Math.sin(ph * 1.3 + 1) * 0.15;
    if (run && moving) { aL = -0.6 + sw * 0.9; aR = -0.6 - sw * 0.9; }
    if (z.state === 'attack') { const a = Math.min(1, (z.atkT || 0) / 0.5); const sweep = a < 1 ? -2.6 + a * 0.2 : -2.4 + Math.min(1, ((z.atkT || 0) - 0.5) / 0.15) * 1.7; aL = sweep; aR = sweep + 0.15; }
    if (z.state === 'rise') { aL = -2.8; aR = -2.6; }
    push(rig.arm, mul(torso, trs(0.82, 1.25, 0, 0, aL, -0.05)));
    push(rig.arm, mul(torso, trs(-0.82, 1.25, 0, 0, aR, 0.05)));
    push(rig.leg, mul(base, trs(0.33, 1.25, 0, 0, sw)));
    push(rig.leg, mul(base, trs(-0.33, 1.25, 0, 0, -sw)));
  }
  drawPlayer(items, p, pos, t, isMe) {
    const rig = this.playerRig(p.av);
    const ghost = isMe ? [0.25, 0.8, 1] : [0.35, 1, 0.5];
    const y = p.y || 0;
    if (isMe) items.push({ mesh: this.ringMesh, m: trs(pos.x, 0.0, pos.z, pos.yaw), shadow: false });
    if (p.down) {   // lying on the ground, propped on an arm
      const base = mul(trs(pos.x, 0.25, pos.z, pos.yaw), trs(0, 0, 0, 0, -1.3, 0));
      items.push({ mesh: rig.body, m: base, ghost, shadow: true });
      items.push({ mesh: rig.leg, m: mul(base, trs(0.33, 1.3, 0, 0, 0.2)), ghost, shadow: true });
      items.push({ mesh: rig.leg, m: mul(base, trs(-0.33, 1.3, 0, 0, -0.1)), ghost, shadow: true });
      items.push({ mesh: rig.arm, m: mul(base, trs(0.82, 2.45, 0, 0, -1.2)), ghost, shadow: true });
      items.push({ mesh: rig.arm, m: mul(base, trs(-0.82, 2.45, 0, 0, 0.6)), ghost, shadow: true });
      return;
    }
    const base = trs(pos.x, y, pos.z, pos.yaw);
    const ph = p.walkPh || 0, mv = Math.min(1, (p.moved || 0));
    const sw = Math.sin(ph) * 0.65 * mv;
    items.push({ mesh: rig.body, m: base, ghost, shadow: true });
    items.push({ mesh: rig.leg, m: mul(base, trs(0.33, 1.3, 0, 0, sw)), ghost, shadow: true });
    items.push({ mesh: rig.leg, m: mul(base, trs(-0.33, 1.3, 0, 0, -sw)), ghost, shadow: true });
    // arms hold the gun out toward the aim; recoil kicks it back; reloading tips it down
    const rec = Math.max(0, (p.shotT || 0)) * 3, rl = p.reloadT > 0 ? Math.sin(Math.min(1, p.reloadT * 1.5) * Math.PI) * 0.6 : 0;
    const sprint = p.sprint && mv > 0.3;
    const swing = p.swingT > 0 ? Math.sin((1 - p.swingT / 0.35) * Math.PI) : 0;
    const armR = sprint ? -0.5 + Math.sin(ph) * 0.4 : p.hold ? -1.1 - swing * 1.2 : -1.42 + rec * 0.4 + rl, armL = sprint ? -0.5 - Math.sin(ph) * 0.4 : -1.3 + rec * 0.4 + rl;
    items.push({ mesh: rig.arm, m: mul(base, trs(0.8, 2.45, 0, -0.25, armR)), ghost, shadow: true });
    items.push({ mesh: rig.arm, m: mul(base, trs(-0.8, 2.45, 0, 0.45, armL)), ghost, shadow: true });
    if (p.hold) {   // survival: a melee weapon, tool or throwable instead of a gun (or empty hands)
      if (p.hold === 'fists') return;
      const tm = this.tools && this.tools[p.hold]; if (!tm) return;
      const sw = p.swingT > 0 ? Math.sin((1 - p.swingT / 0.35) * Math.PI) : 0;
      const tmM = mul(base, trs(0.75, 2.0, 0.7, -0.5 + sw * 1.6, -0.3 - sw * 0.4, 0, 1.2, 1.2, 1.2));
      items.push({ mesh: tm, m: tmM, shadow: true });
      return;
    }
    const gun = this.guns[p.wkey] || this.guns.pistol;
    const gm = sprint ? mul(base, trs(0.6, 1.7, 0.6, 0.4, 0.7, 0, 1.3, 1.3, 1.3)) : mul(base, trs(0.25, MUZ_GUN_Y + 0.15, 1.2 - rec * 0.6, 0, -rec * 0.5 + rl * 0.9, 0, 1.3, 1.3, 1.3));
    items.push({ mesh: gun, m: gm, shadow: true });
  }
}
const MUZ_GUN_Y = 2.15;
// keep the shadow map from swimming as the camera moves: snap the light's view to whole shadow-map texels
function snapShadow(m, size) {
  const ox = m[12] * size / 2, oy = m[13] * size / 2;
  m[12] += (Math.round(ox) - ox) * 2 / size; m[13] += (Math.round(oy) - oy) * 2 / size;
  return m;
}
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function mergeXf(dst, src, M) {
  const prev = dst.base; dst.base = null;
  const n = src.p.length / 3;
  for (let i = 0; i < n; i++) {
    const x = src.p[i * 3], y = src.p[i * 3 + 1], z = src.p[i * 3 + 2];
    dst.p.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
    const a = src.n[i * 3], b = src.n[i * 3 + 1], c = src.n[i * 3 + 2];
    dst.n.push(M[0] * a + M[4] * b + M[8] * c, M[1] * a + M[5] * b + M[9] * c, M[2] * a + M[6] * b + M[10] * c);
    dst.c.push(src.c[i * 3], src.c[i * 3 + 1], src.c[i * 3 + 2]); dst.e.push(src.e[i]);
  }
  dst.base = prev;
}
