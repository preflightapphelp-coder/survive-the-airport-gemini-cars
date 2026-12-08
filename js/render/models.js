// Cozy toy-like models built from primitives. Local space: ground y=0, forward = +z.
import { MB, hex, shade, mix } from '../engine/mesh.js';
import { trs, mul } from '../engine/math.js';
import { planeInto } from './planes.js';
import { vehicleMesh as gVehicleMesh, carInto } from './cars.js';
import { cleanAv, SKIN, HAIRCOL, SHIRT, PANTS, HAIRS, HATS, hatColor } from './avatar.js';
// Meadowfield Zombies: only the footprint data the reused building models need (the airport builder tables are gone)
const BUILD = { shack: { tier: 1, w: 16, d: 11 }, regional: { tier: 2, gates: 2, gateSize: 2, w: 34, d: 16 }, commuter: { tier: 3, gates: 3, gateSize: 3, w: 62, d: 20 }, mainline: { tier: 4, gates: 4, gateSize: 3, w: 86, d: 24 }, hub: { tier: 5, gates: 4, gateSize: 4, w: 120, d: 28 } };
function terminalLayout(kind) {
  const B = BUILD[kind]; const n = (B && B.gates) || 0;
  if (!n) return { gates: [], lane: null };
  const size = B.gateSize, rad = [0, 5.5, 9, 12, 17][size], spacing = [0, 14, 20, 28, 38][size], gates = [];
  for (let i = 0; i < n; i++) { const lx = (i - (n - 1) / 2) * spacing, parkZ = B.d / 2 + rad + 2.5; gates.push({ lx, parkZ, entryZ: parkZ + rad + 6, size }); }
  return { gates, lane: null };
}

export const PAL = {
  grass: '#6B9E3D', grass2: '#78AD47', grass3: '#5E9136',
  rwy: '#8F8B87', twy: '#ADA59C', apron: '#BDB4A9', shoulder: '#9E978F',
  white: '#F5F2EA', yellow: '#F2C230',
  cream: '#F1E8D8', beige: '#DCCDB2', sand: '#E6D6B2',
  glass: '#7FB6DE', glassDark: '#4E7EA6',
  steel: '#A8B6C4', roofGray: '#9AA3AD',
  blue: '#3D8CD9', navy: '#2E4F86', red: '#D2493F', orange: '#F08A2C', gold: '#F0C53A', purple: '#B07EE8',
  tire: '#2A2A2E', dark: '#3A3D42', wood: '#9A6A3C', terracotta: '#C2664A',
  skin: '#F2C7A0', water: '#4F9ED8',
};

// ---------------------------------------------------------------- buildings
export function buildingMesh(kind, worn = false) {
  const m = new MB();
  const B = BUILD[kind];
  if (worn && kind === 'shack') { shackWorn(m); return m; }
  if (worn && kind === 'fuelpump') { fuelpumpWorn(m); return m; }
  switch (kind) {
    case 'tower': tower(m); break;
    case 'shack': shack(m); break;
    case 'hangar': hangar(m); break;
    case 'thangar': thangar(m); break;
    case 'fuelpump': fuelpump(m); break;
    case 'fuelfarm': fuelfarm(m); break;
    case 'firestation': firestation(m); break;
    case 'flightschool': flightschool(m); break;   // update 25
    case 'diner': diner(m); break;
    case 'mxhangar': mxhangar(m); break;
    case 'fbo': fbo(m); break;
    case 'deicepad': deicepad(m); break;   // update 26
    case 'rental': rental(m); break;
    case 'cargo': cargoHangar(m); break;
    case 'garage': garage(m); break;
    case 'hotel': hotel(m); break;
    case 'subway': subway(m); break;
    default: terminal(m, kind, B); break;
  }
  return m;
}

function windowsRow(m, x0, x1, y, h, z, col = PAL.glass, step = 2.2, w = 1.5, axis = 'z', face = 1) {
  for (let x = x0 + step / 2; x < x1; x += step) {
    if (axis === 'z') m.box(x, y, z, w, h, 0.2, col, { emi: 0.6 });
    else m.box(z, y, x, 0.2, h, w, col, { emi: 0.6 });
  }
}

function tower(m) {
  m.box(0, 0, 0, 7.5, 3.2, 7.5, PAL.cream);
  m.box(0, 3.2, 0, 7.9, 0.4, 7.9, PAL.beige);
  windowsRow(m, -3.5, 3.5, 1.1, 1.4, 3.8, PAL.glass, 2.3, 1.4);
  m.box(0, 0, 3.8, 1.6, 2.4, 0.3, PAL.glassDark, { emi: 0.3 });
  m.cyl(0, 3.4, 0, 4.4, 13.2, PAL.beige, { seg: 16 });
  for (let y = 5; y < 16; y += 3.2) m.cyl(0, y, 0, 4.5, 0.25, shade(PAL.beige, 0.9), { seg: 16 });
  m.cyl(0, 16.6, 0, 6.8, 0.8, PAL.cream, { seg: 16 });
  m.cyl(0, 17.4, 0, 6.6, 0.35, PAL.white, { seg: 16 });
  m.cyl(0, 17.75, 0, 5.8, 3.3, PAL.glass, { seg: 16, top: 1.14, emi: 0.45 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; m.box(Math.cos(a) * 3.05, 17.75, Math.sin(a) * 3.05, 0.25, 3.3, 0.25, PAL.cream, { ry: -a }); }
  m.cyl(0, 21.05, 0, 7.4, 0.7, '#CBBFA9', { seg: 16 });
  m.cyl(0, 21.75, 0, 4, 0.9, '#B9AC95', { seg: 12 });
  m.cyl(-1.2, 22.6, 0.4, 0.25, 4.2, PAL.white, { seg: 6 });
  m.cyl(-1.2, 24.0, 0.4, 0.3, 0.7, PAL.red, { seg: 6 });
  m.cyl(-1.2, 25.4, 0.4, 0.3, 0.7, PAL.red, { seg: 6 });
  m.sph(-1.2, 26.9, 0.4, 0.55, 0.55, 0.55, '#FF4A3A', { emi: 1.2, lo: true });
  m.box(1.4, 22.6, -0.5, 1.2, 1.2, 1.2, PAL.steel);
  m.cyl(1.4, 23.8, -0.5, 1.6, 0.25, PAL.white, { seg: 10 });
}

function shack(m) {
  m.box(0, 0, 0, 15, 0.3, 10.5, '#CFC6B8');
  m.box(0, 0.3, 0, 13.5, 4.3, 8.8, PAL.cream);
  m.box(0, 4.6, 0, 14.4, 0.35, 9.6, PAL.beige);
  m.wedge(0, 4.95, 0, 14.6, 2.6, 9.8, '#5F7FA0');
  m.box(-3.5, 4.9, -2.2, 1.2, 3.6, 1.2, '#B8A994');
  // front (airside, +z): windows, door, porch, sign
  windowsRow(m, -6.4, 2.6, 1.4, 2.0, 4.45, PAL.glass, 2.25, 1.7);
  m.box(4.6, 0.3, 4.45, 2.0, 3.0, 0.25, PAL.glassDark, { emi: 0.35 });
  m.box(4.6, 3.6, 5.6, 3.6, 0.25, 2.4, PAL.blue);
  m.box(3.0, 0.3, 6.6, 0.25, 3.3, 0.25, PAL.white); m.box(6.2, 0.3, 6.6, 0.25, 3.3, 0.25, PAL.white);
  m.box(-1.5, 5.5, 4.0, 6.5, 1.5, 0.35, PAL.blue);
  m.box(-1.5, 5.85, 4.2, 5.4, 0.8, 0.1, PAL.white, { emi: 0.4 });
  // back windows
  windowsRow(m, -6.2, 6.2, 1.5, 1.8, -4.45, PAL.glass, 3.0, 1.6);
  // planters
  for (const x of [-6.6, 6.6]) { m.box(x, 0.3, 5.4, 1.2, 0.7, 1.2, PAL.wood); m.sph(x, 1.3, 5.4, 1.3, 1.1, 1.3, '#5C9A3A', { lo: true }); }
  m.cyl(-7.2, 0.3, -5.4, 0.15, 5.2, PAL.white, { seg: 6 });
  m.box(-6.6, 4.4, -5.4, 1.2, 0.8, 0.05, PAL.blue);
}

// update 6: the run-down versions you repair in the tutorial
function shackWorn(m) {
  m.box(0, 0, 0, 15, 0.3, 10.5, '#A79C8A');
  m.box(0, 0.3, 0, 13.5, 4.3, 8.8, '#BFAF93');
  // peeling paint: patches of bare grey wood and old darker paint
  for (const [x, y, w, h, c] of [[-5.2, 2.6, 2.2, 1.3, '#8E8576'], [1.2, 3.3, 1.6, 0.9, '#9D8F78'], [5.6, 1.0, 1.4, 1.6, '#8E8576'], [-1.8, 0.6, 1.2, 0.8, '#A39478']])
    m.box(x, y, 4.42, w, h, 0.08, c);
  for (const [z, y, w, h] of [[-2.5, 2.4, 2.4, 1.2], [2.0, 1.0, 1.6, 1.4]]) m.box(6.78, y, z, 0.08, h, w, '#8E8576');
  m.box(0, 4.6, 0, 14.4, 0.35, 9.6, '#9C8E77');
  m.wedge(0, 4.95, 0, 14.6, 2.6, 9.8, '#7A5A44');
  m.box(3.5, 5.6, 2.0, 2.6, 0.12, 2.2, '#5E4434', { rx: 0.45 });   // loose roof sheet
  m.box(-3.5, 4.9, -2.2, 1.2, 2.4, 1.2, '#8F826E', { rz: 0.12 });
  // broken / boarded windows and door
  for (let i = 0; i < 4; i++) {
    const x = -6.4 + 1.125 + i * 2.25;
    m.box(x, 1.4, 4.45, 1.7, 2.0, 0.2, '#2B3036');
    if (i % 2 === 0) { m.box(x, 1.7, 4.6, 2.0, 0.3, 0.1, PAL.wood, { rz: 0.5 }); m.box(x, 2.6, 4.6, 2.0, 0.3, 0.1, PAL.wood, { rz: -0.4 }); }
    else m.box(x - 0.3, 2.3, 4.58, 0.8, 0.9, 0.06, '#9FC3DD', { rz: 0.6 });   // cracked shard
  }
  m.box(4.6, 0.3, 4.45, 2.0, 3.0, 0.25, '#4A3B2C');
  m.box(4.6, 1.2, 4.62, 2.3, 0.35, 0.1, PAL.wood, { rz: 0.25 });
  m.box(4.6, 3.6, 5.6, 3.6, 0.25, 2.4, '#7E7A70', { rz: 0.12 });
  m.box(3.0, 0.3, 6.6, 0.25, 3.3, 0.25, '#B5AD9C'); m.box(6.2, 0.3, 6.6, 0.25, 2.6, 0.25, '#B5AD9C', { rz: 0.18 });
  // faded sign hanging crooked
  m.box(-1.5, 5.3, 4.0, 6.5, 1.5, 0.35, '#7D93A6', { rz: -0.14 });
  m.box(-1.5, 5.65, 4.2, 5.4, 0.8, 0.1, '#C9C3B4', { rz: -0.14 });
  windowsRow(m, -6.2, 6.2, 1.5, 1.8, -4.45, '#2B3036', 3.0, 1.6);
  // dead planters, weeds and junk
  for (const x of [-6.6, 6.6]) { m.box(x, 0.3, 5.4, 1.2, 0.7, 1.2, '#6E5136'); m.cone(x, 1.0, 5.4, 1.0, 0.9, '#8A7444', { seg: 5 }); }
  for (const [x, z] of [[-7.6, 3], [7.4, -2], [-7.2, -4], [2, 5.8], [-3, 5.6]]) m.cone(x, 0, z, 1.0, 1.1, '#6E9A3A', { seg: 5 });
  m.cyl(-8.4, 0, 1.5, 1.4, 1.6, '#7A4E2E', { seg: 10 });   // rusty barrel
  m.cyl(-7.2, 0.3, -5.4, 0.15, 4.2, '#B5AD9C', { seg: 6, rz: 0.2 });
}
function fuelpumpWorn(m) {
  m.box(0, 0, 0, 7, 0.25, 5, '#A0978A');
  for (const [x, z, r] of [[-3, -2, 0], [3, -2, 0.08], [-3, 2, -0.05], [3, 2, 0]]) m.cyl(x, 0.25, z, 0.35, 3.5, '#9C6A4A', { seg: 6, rz: r });
  m.box(0, 3.7, 0, 7.6, 0.6, 5.4, '#B9AFA0', { rz: 0.05 });
  m.box(0, 3.75, 2.72, 7.6, 0.45, 0.06, '#7E4A36', { rz: 0.05 });
  for (const x of [-1.4, 1.4]) { m.box(x, 0.25, 0, 0.9, 1.8, 0.7, '#8B4A2B', { rz: x < 0 ? 0.12 : 0 }); m.box(x, 1.3, 0.36, 0.6, 0.4, 0.05, '#3A3A3A'); }
  m.box(1.4, 1.9, 0.4, 1.2, 0.5, 0.06, '#E8E2D2');   // OUT OF ORDER tag
  m.box(1.4, 2.0, 0.44, 0.9, 0.12, 0.04, PAL.red);
  m.cyl(0, 0.25, -1.9, 1.2, 1.3, '#8C6A2A', { seg: 10 });
  m.box(-0.6, 0.25, 1.6, 1.8, 0.08, 1.2, '#2A2622');   // oil stain
  for (const [x, z] of [[-3.6, 0.4], [3.5, 1.2], [0.4, -2.8], [-2.2, 2.6]]) m.cone(x, 0.2, z, 0.9, 1.0, '#6E9A3A', { seg: 5 });
}

function hangar(m) {
  m.box(0, 0, 0, 20, 0.3, 16, '#C9C1B5');
  m.box(0, 0.3, 0, 19, 4.4, 15, '#B7C4CF');
  // arched roof along depth (z)
  m.arch(0, 4.7, 0, 15.4, 4.6, 19.4, '#8FA3B5', { ry: Math.PI / 2 });
  // front door panels
  for (let i = 0; i < 5; i++) m.box(-7.6 + i * 3.8, 0.3, 7.55, 3.6, 4.2, 0.3, i % 2 ? '#D8DFE6' : '#CBD3DB');
  m.box(0, 4.7, 7.6, 18.8, 0.4, 0.35, PAL.blue);
  m.box(0, 5.3, 7.7, 6, 1.4, 0.2, PAL.white, { emi: 0.2 });
  windowsRow(m, -9, 9, 2, 1.2, -7.55, PAL.glass, 3.6, 2.2);
}

// update 9: a cheap row of two open-front T-hangar bays
function thangar(m) {
  m.box(0, 0, 0, 14, 0.25, 10, '#C9C1B5');
  m.box(0, 0.25, -1.4, 13, 3.4, 6.4, '#B7C4CF');
  m.box(0, 3.65, -1.4, 13.8, 0.45, 7.2, PAL.roofGray);
  m.box(0, 4.1, -1.4, 13.2, 0.3, 4.6, shade(PAL.roofGray, 0.92));
  for (const x of [-3.3, 3.3]) { m.box(x, 0.25, 1.85, 5.6, 3.1, 0.25, '#4C5560'); m.box(x, 0.25, 2.05, 5.6, 0.12, 0.12, PAL.gold); }
  m.box(0, 3.1, 2.05, 13, 0.5, 0.3, PAL.blue);
  m.box(0, 0.25, 4.3, 9, 0.05, 1.4, '#D9D2C6');
}

function fuelpump(m) {
  m.box(0, 0, 0, 7, 0.25, 5, '#CFC6B8');
  for (const [x, z] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) m.cyl(x, 0.25, z, 0.35, 3.5, PAL.white, { seg: 6 });
  m.box(0, 3.7, 0, 7.6, 0.6, 5.4, PAL.white);
  m.box(0, 3.75, 2.72, 7.6, 0.45, 0.06, PAL.red);
  m.box(0, 3.75, -2.72, 7.6, 0.45, 0.06, PAL.red);
  for (const x of [-1.4, 1.4]) { m.box(x, 0.25, 0, 0.9, 1.8, 0.7, PAL.red); m.box(x, 1.3, 0.36, 0.6, 0.4, 0.05, '#DDEEFF', { emi: 0.7 }); }
  m.cyl(0, 0.25, -1.9, 1.2, 1.3, PAL.gold, { seg: 10 });
}

// update 25: a real fuel farm: two white horizontal tanks (100LL Avgas, Jet-A) on saddles inside a concrete safety berm,
// piping to a covered truck-fill rack on the airside (+z), stairs and a catwalk, placards. Fits the old 16 x 10 footprint.
function fuelfarm(m) {
  m.box(0, 0, 0, 16, 0.3, 10, '#C9C1B5');
  m.box(-1.2, 0.3, -0.6, 12.6, 0.04, 7.4, '#A9A196');                         // the berm floor
  // berm walls
  m.box(-1.2, 0.3, -4.3, 13.4, 1.0, 0.5, '#B5AC9C'); m.box(-1.2, 0.3, 3.1, 13.4, 1.0, 0.5, '#B5AC9C');
  m.box(-7.65, 0.3, -0.6, 0.5, 1.0, 7.9, '#B5AC9C'); m.box(5.25, 0.3, -0.6, 0.5, 1.0, 7.9, '#B5AC9C');
  m.box(-1.2, 1.3, 3.1, 13.4, 0.08, 0.52, '#F2C230');                         // yellow coping on the airside wall
  // tanks: [z, band colour, label colour]
  for (const [z, band, lab] of [[-2.5, '#2F6FD0', '#2F6FD0'], [1.2, '#24272C', '#24272C']]) {
    for (const x of [-5.2, -1.2, 2.8]) m.box(x, 0.3, z, 0.6, 1.0, 1.8, '#8E8880');  // saddles
    m.cyl(-1.2, 2.45, z, 2.9, 10.6, PAL.white, { axis: 'x', seg: 16 });
    for (const x of [-6.5, 4.1]) m.sph(x, 2.45, z, 0.7, 2.9, 2.9, '#ECEBE6', { lo: true });   // dished heads
    m.cyl(-1.2, 2.45, z, 2.95, 0.5, band, { axis: 'x', seg: 16 });
    m.box(-3.8, 2.1, z + 1.46, 2.6, 0.7, 0.05, lab, { emi: 0.15 });              // product placard
    m.box(-3.8, 2.3, z + 1.49, 2.0, 0.25, 0.03, PAL.white, { emi: 0.3 });
    m.cyl(1.8, 3.8, z, 0.5, 0.6, '#9AA3AD', { seg: 8 });                           // vent
  }
  // catwalk between the tanks with a stair at the west end
  m.box(-1.2, 3.95, -0.65, 9.5, 0.12, 0.9, '#8F99A3');
  for (const x of [-5.6, 3.2]) for (const z of [-1.05, -0.25]) m.box(x, 3.95, z, 0.08, 0.9, 0.08, '#F2C230');
  m.box(-1.2, 4.8, -1.05, 9.5, 0.06, 0.06, '#F2C230'); m.box(-1.2, 4.8, -0.25, 9.5, 0.06, 0.06, '#F2C230');
  for (const z of [-1.0, -0.3]) m.box(-6.95, 0.3, z, 0.1, 3.75, 0.1, '#F2C230');   // ladder up to the catwalk
  for (let y = 0.8; y < 4.0; y += 0.5) m.box(-6.95, y, -0.65, 0.08, 0.06, 0.7, '#F2C230');
  // piping out through the berm to the fill rack (east, airside)
  m.cyl(0.9, 0.9, 2.55, 0.32, 9.6, '#C8CDD2', { axis: 'x', seg: 8 });
  m.cyl(-1.2, 0.9, 0.7, 0.32, 3.6, '#C8CDD2', { axis: 'z', seg: 8 });
  m.cyl(5.7, 0.3, 2.55, 0.34, 0.9, '#C8CDD2', { seg: 8 });
  for (const x of [-3, 1, 5]) m.cyl(x, 0.9, 2.55, 0.5, 0.18, PAL.red, { axis: 'x', seg: 8 });   // valves
  // truck-fill rack with a small canopy and two hose reels
  m.box(6.6, 0.3, 1.6, 2.4, 0.06, 6.0, '#D9D2C6');
  for (const z of [-1.0, 4.2]) m.cyl(7.6, 0.3, z, 0.3, 3.4, PAL.white, { seg: 6 });
  m.box(6.8, 3.7, 1.6, 2.8, 0.3, 6.2, PAL.white);
  m.box(6.8, 3.7, 4.72, 2.8, 0.3, 0.06, PAL.red);
  for (const [z, c] of [[0.2, '#2F6FD0'], [3.0, '#24272C']]) { m.box(7.0, 0.3, z, 0.8, 1.6, 1.0, c); m.cyl(7.0, 1.4, z, 1.0, 0.5, '#3A3A3A', { axis: 'x', seg: 10 }); }
  // placards: NO SMOKING board, hazard diamond, product sign facing the road (-z)
  m.box(-6.0, 0.3, -4.9, 0.15, 2.4, 0.15, '#8A8F96'); m.box(-6.0, 2.1, -4.95, 2.4, 1.0, 0.08, PAL.white); m.box(-6.0, 2.45, -5.0, 2.0, 0.3, 0.04, PAL.red, { emi: 0.2 });
  m.box(3.5, 1.0, -4.62, 0.9, 0.9, 0.05, '#E2564A', { rz: Math.PI / 4 });
  m.box(-1.2, 0.3, -4.95, 0.15, 3.2, 0.15, '#8A8F96'); m.box(-1.2, 2.6, -5.0, 3.6, 0.9, 0.1, PAL.navy); m.box(-2.0, 2.75, -5.06, 1.4, 0.55, 0.04, '#2F6FD0', { emi: 0.4 }); m.box(-0.4, 2.75, -5.06, 1.4, 0.55, 0.04, '#E8E8E4', { emi: 0.4 });
}

// update 25: a trainer (the GA model) parked at a tie-down inside a building model; x, z in the building frame, nose toward yaw
function trainerAt(m, x, z, yaw, accent) {
  const prev = m.base;
  m.setBase(trs(x, 0, z, yaw, 0, 0, 0.733, 0.733, 0.733));
  gaInto(m, accent);
  m.setBase(prev);
}
// tie-down: a yellow T, two anchor rings and chocks (flat, just above the slab)
function tieDown(m, x, z, y = 0.31) {
  m.box(x, y, z, 0.35, 0.02, 4.2, PAL.yellow); m.box(x, y, z - 2.0, 5.0, 0.02, 0.35, PAL.yellow);
  for (const sx of [-2.6, 2.6]) m.cyl(x + sx, y, z - 0.6, 0.45, 0.12, '#55595F', { seg: 8 });
}

// update 25: Flight School. A cosy clapboard schoolhouse with a gabled roof, a big sign, a porch with a bench, a windsock, and
// two trainer tie-downs on the airside ramp (local +z) with Cessna trainers tied down.
function flightschool(m) {
  m.box(0, 0, 0, 18, 0.3, 14, '#CFC6B8');
  m.box(0, 0.3, 4.0, 18, 0.02, 6.0, '#BDB4A9');                          // ramp concrete
  m.box(0, 0.3, -3.8, 14, 4.0, 6.0, '#F3EEE4');                          // building
  for (let y = 0.9; y < 4.2; y += 0.55) m.box(0, 0.3 + y, -3.8, 14.06, 0.05, 6.06, '#E2DACB');   // clapboard lines
  m.box(0, 4.3, -3.8, 14.6, 0.3, 6.6, PAL.beige);
  m.wedge(0, 4.6, -3.8, 14.8, 2.4, 6.8, '#B5523F');
  m.box(4.6, 4.6, -4.8, 1.0, 2.6, 1.0, '#9A8F80');                      // chimney
  // airside front: windows, double door, porch roof on posts, bench
  windowsRow(m, -6.6, 1.8, 1.4, 1.8, -0.72, PAL.glass, 2.1, 1.5);
  m.box(4.0, 0.3, -0.72, 2.4, 2.9, 0.2, PAL.glassDark, { emi: 0.35 });
  m.box(4.0, 3.3, 0.1, 4.4, 0.22, 1.8, PAL.navy);
  for (const x of [2.0, 6.0]) m.cyl(x, 0.3, 0.85, 0.3, 3.0, PAL.white, { seg: 6 });
  m.box(-3.0, 0.3, -0.15, 3.0, 0.5, 0.6, PAL.wood); m.box(-3.0, 0.8, -0.42, 3.0, 0.6, 0.12, PAL.wood);
  // big sign on the roof: blue board, white band, a little gold wing
  m.box(-2.0, 5.0, -1.8, 7.2, 1.8, 0.3, PAL.blue);
  m.box(-2.0, 5.35, -1.62, 6.2, 0.7, 0.06, PAL.white, { emi: 0.4 });
  m.box(-2.0, 6.15, -1.62, 2.6, 0.22, 0.06, PAL.gold, { emi: 0.3 }); m.box(-2.0, 6.0, -1.62, 0.5, 0.5, 0.06, PAL.gold, { emi: 0.3 });
  // landside: back windows, door, a small sign on a post
  windowsRow(m, -6.4, 6.4, 1.5, 1.6, -6.82, PAL.glass, 3.2, 1.6);
  m.box(-5.0, 0.3, -6.82, 1.6, 2.6, 0.2, PAL.glassDark, { emi: 0.3 });
  m.box(7.8, 0.3, -6.4, 0.2, 2.6, 0.2, '#8A8F96'); m.box(7.8, 2.4, -6.45, 2.2, 1.0, 0.1, PAL.blue); m.box(7.8, 2.6, -6.52, 1.8, 0.4, 0.04, PAL.white, { emi: 0.3 });
  // windsock beside the building (west end)
  m.cyl(-8.3, 0.3, -2.0, 0.18, 4.6, PAL.white, { seg: 6 });
  m.cyl(-8.3, 4.7, -1.3, 0.55, 1.4, PAL.orange, { axis: 'z', seg: 8, top: 0.6 });
  // the trainer ramp: two tie-downs with trainers nose-in (toward the building)
  for (const [x, acc] of [[-4.5, PAL.red], [4.5, PAL.blue]]) { tieDown(m, x, 4.2); trainerAt(m, x, 4.0, Math.PI, acc); }
}

// update 25: Airport Diner. A chrome-and-red railcar diner with a rounded roof, a neon sign on a tall post, an outdoor patio and
// observation deck facing the field (+z), and six nose-in parking spaces on the landside forecourt (-z) where local cars park.
function diner(m) {
  m.box(0, 0, 0, 18, 0.25, 16, '#CFC6B8');
  m.box(0, 0.25, -5.0, 18, 0.03, 6.0, '#5B6066');                            // forecourt asphalt (cars park here)
  for (let i = 0; i <= 6; i++) m.box(-9 + i * 3, 0.29, -4.1, 0.14, 0.02, 3.8, '#F2F2F2');   // space lines
  for (let i = 0; i < 6; i++) m.box(-7.5 + i * 3, 0.28, -2.4, 1.4, 0.16, 0.3, '#E8E2D2');      // wheel stops
  m.box(0, 0.25, -1.6, 18, 0.12, 0.8, '#D9D2C6');                            // sidewalk
  // the railcar body
  m.box(0, 0.4, 1.4, 14, 3.4, 5.6, '#EFEBE2');
  m.box(0, 0.4, 1.4, 14.1, 0.7, 5.7, '#C7CDD3');                             // stainless skirt
  m.box(0, 1.15, 1.4, 14.15, 0.35, 5.75, '#D2493F');                         // red stripe
  m.box(0, 3.25, 1.4, 14.15, 0.3, 5.75, '#D2493F');
  windowsRow(m, -6.4, 6.4, 1.6, 1.5, -1.42, '#F7E2A6', 1.8, 1.3);            // warm windows, both long sides
  windowsRow(m, -6.4, 6.4, 1.6, 1.5, 4.22, '#F7E2A6', 1.8, 1.3);
  m.arch(0, 3.8, 1.4, 5.8, 0.9, 14.2, '#C7CDD3', { ry: Math.PI / 2 });   // rounded railcar roof along the length
  m.box(-7.2, 0.4, 1.4, 0.4, 3.6, 5.6, '#D2493F');                           // rounded ends (red caps)
  m.box(7.2, 0.4, 1.4, 0.4, 3.6, 5.6, '#D2493F');
  m.box(0, 0.4, -1.5, 2.0, 2.6, 0.3, PAL.glassDark, { emi: 0.3 });           // landside door + steps
  m.box(0, 0.25, -1.9, 2.6, 0.3, 0.8, '#B9B1A4');
  m.box(-3.2, 3.8, -1.55, 6.0, 1.1, 0.25, '#2B2F36'); m.box(-3.2, 4.0, -1.71, 5.4, 0.65, 0.05, '#FF6A5A', { emi: 1.0 }); m.box(-3.2, 4.0, -1.0, 6.0, 1.1, 0.25, '#2B2F36'); m.box(-3.2, 4.2, -0.86, 5.4, 0.65, 0.05, '#FF6A5A', { emi: 1.0 });   // neon "DINER" both ways
  m.box(3.6, 4.55, 1.4, 1.2, 0.7, 1.2, '#9AA3AD');                            // hood vent
  // patio / observation deck facing the field: boards, rail, umbrellas and tables
  m.box(0, 0.25, 6.1, 17, 0.6, 3.6, '#A9774A');
  for (let x = -8.2; x <= 8.2; x += 1.2) m.box(x, 0.85, 6.1, 0.05, 0.02, 3.5, '#8A5E38');
  m.box(0, 0.85, 7.85, 17, 0.9, 0.12, PAL.white); m.box(0, 1.75, 7.85, 17, 0.1, 0.18, PAL.white);
  for (const x of [-8.45, 8.45]) m.box(x, 0.85, 6.1, 0.12, 1.0, 3.6, PAL.white);
  for (const [x, c] of [[-5.6, '#D2493F'], [-1.6, '#F0C53A'], [2.4, '#D2493F'], [6.2, '#3E6FB8']]) {
    m.cyl(x, 0.85, 6.0, 1.4, 0.75, PAL.white, { seg: 10 });
    m.cyl(x, 0.85, 6.0, 0.12, 2.8, '#8A8F96', { seg: 6 });
    m.cone(x, 3.0, 6.0, 3.4, 0.9, c, { seg: 8 });
    for (const dx of [-0.9, 0.9]) m.box(x + dx, 0.85, 6.0, 0.5, 0.5, 0.5, '#7A5534');
  }
  // tall roadside sign: pole, red board, white "EAT" band, little burger
  m.cyl(8.0, 0.25, -7.3, 0.35, 7.2, '#8A8F96', { seg: 8 });
  m.box(8.0, 6.0, -7.3, 3.6, 1.8, 0.4, '#D2493F');
  m.box(8.0, 6.35, -7.08, 3.0, 0.8, 0.06, PAL.white, { emi: 0.9 });
  m.sph(8.0, 8.3, -7.3, 1.4, 0.5, 1.4, '#C9873A', { lo: true }); m.box(8.0, 7.9, -7.3, 1.4, 0.2, 1.4, '#6B3A22'); m.sph(8.0, 7.75, -7.3, 1.4, 0.4, 1.4, '#D9A050', { lo: true });
}

// update 25: Maintenance Hangar. A Quonset-roofed shop with the bay doors rolled open (a work light inside), a red tool chest
// and bench, an engine stand and a parts rack on the apron edge, an orange MAINTENANCE band and a small parts office on the landside.
function mxhangar(m) {
  m.box(0, 0, 0, 22, 0.3, 16, '#C9C1B5');
  m.box(0, 0.3, -0.8, 20, 4.6, 13.4, '#C3CCD4');
  m.arch(0, 4.9, -0.8, 20.4, 3.6, 13.6, '#8C9AA8');
  // open bay: a dark interior panel, the rolled-back door leaves at the sides, a work light and a plane's tail inside
  m.box(0, 0.3, 5.92, 12.0, 4.3, 0.1, '#4A525C');
  m.box(0, 0.3, 5.9, 12.0, 1.2, 0.12, '#3A4048');                            // shadowed floor of the bay
  for (const x of [-4.5, -1.5, 1.5, 4.5]) m.box(x, 3.9, 5.99, 1.6, 0.18, 0.06, '#FFF2C8', { emi: 1.3 });   // shop lights
  m.box(0, 0.32, 7.4, 11.6, 0.02, 0.3, PAL.yellow);                          // safety line across the door
  for (const x of [-8.0, 8.0]) m.box(x, 0.3, 6.0, 4.0, 4.3, 0.3, '#DDE3E9');
  trainerAt(m, 0, 6.3, 0, PAL.orange);                                       // a Cessna nosing out of the bay, in for service
  m.box(1.5, 0.3, 7.7, 0.7, 1.8, 0.5, '#D2493F', { rz: 0.12 });              // stepladder at the cowling
  // orange band and the sign over the door
  m.box(0, 4.6, 6.2, 20.0, 0.4, 0.3, PAL.orange);
  m.box(0, 5.1, 6.15, 8.0, 1.3, 0.25, PAL.white, { emi: 0.25 });
  m.box(-2.6, 5.35, 6.3, 1.0, 0.8, 0.06, PAL.orange); m.box(-1.6, 5.6, 6.3, 0.9, 0.25, 0.06, '#5D6670', { rz: 0.6 });   // wrench mark
  m.box(1.0, 5.55, 6.3, 4.2, 0.35, 0.05, '#3A3D42');
  // tool bench, red tool chest, engine stand, parts rack, oil drums (on the slab in front)
  m.box(-9.0, 0.3, 7.0, 3.0, 1.0, 1.0, PAL.wood); m.box(-9.0, 1.3, 7.0, 3.0, 0.1, 1.05, '#7A7F86');
  m.box(-6.7, 0.3, 7.1, 1.4, 1.5, 0.8, '#C8323C'); for (let y = 0.6; y < 1.7; y += 0.3) m.box(-6.7, 0.3 + y, 7.52, 1.3, 0.04, 0.04, '#E8E2D2');
  m.box(6.6, 0.3, 7.1, 1.6, 0.8, 1.0, '#3A3D42'); m.cyl(6.6, 1.5, 7.1, 1.0, 1.4, '#9AA3AD', { axis: 'x', seg: 10 }); m.cone(7.5, 1.5, 7.1, 0.6, 0.5, '#7A7F86', { axis: 'x', seg: 8 });
  m.box(9.2, 0.3, 6.8, 1.0, 2.6, 2.0, '#5D6670'); for (const y of [0.9, 1.7, 2.5]) m.box(9.2, 0.3 + y, 6.8, 1.05, 0.08, 2.05, '#8A8F96');
  for (const [x, z] of [[-10.2, 5.2], [-10.2, 6.2]]) m.cyl(x, 0.3, z, 0.8, 1.1, '#2F6FD0', { seg: 10 });
  // landside: lean-to parts office with a window and door
  m.box(-6.0, 0.3, -7.2, 7.0, 3.0, 1.6, '#E6DFD2'); m.box(-6.0, 3.3, -7.2, 7.4, 0.25, 1.8, '#8C9AA8');
  windowsRow(m, -9.2, -4.0, 1.3, 1.3, -8.02, PAL.glass, 2.4, 1.6);
  m.box(-3.2, 0.3, -8.02, 1.2, 2.3, 0.1, PAL.glassDark, { emi: 0.3 });
  windowsRow(m, 0, 9.5, 2.2, 1.0, -7.52, PAL.glass, 3.2, 2.0);
}

// update 25: Private Jet FBO. A low, sleek executive lounge: floor-to-ceiling glass under a thin floating roof, a dark cantilevered
// canopy out over the airside walk (+z) with a red carpet to the ramp, navy fins and gold trim, a porte-cochère on the landside.
function fbo(m) {
  m.box(0, 0, 0, 24, 0.3, 14, '#D6D0C6');
  m.box(0, 0.3, -1.0, 17, 4.0, 8.0, '#ECEFF2');
  m.box(0, 0.6, 3.02, 15.4, 3.4, 0.12, PAL.glass, { emi: 0.5 });             // airside lounge glass
  m.box(0, 0.6, -5.02, 15.4, 3.4, 0.12, PAL.glass, { emi: 0.5 });            // landside glass
  for (let x = -7.2; x <= 7.3; x += 2.4) { m.box(x, 0.6, 3.1, 0.12, 3.4, 0.12, '#2B2F36'); m.box(x, 0.6, -5.1, 0.12, 3.4, 0.12, '#2B2F36'); }
  for (const x of [-4.5, 0, 4.5]) m.box(x, 0.6, 1.8, 1.6, 0.6, 0.9, '#7A5534');   // lounge chairs seen through the glass
  m.box(0, 4.3, -1.0, 21, 0.45, 11.0, PAL.white);                             // floating roof slab
  m.box(0, 4.75, -1.0, 18.6, 0.05, 8.8, '#D9DDE2');                          // roof membrane
  for (const x of [-5.5, 5.5]) { m.box(x, 4.8, -2.4, 2.6, 1.0, 2.0, PAL.roofGray); m.cyl(x, 5.8, -2.4, 1.3, 0.25, '#7F8A95', { seg: 10 }); }   // HVAC
  m.box(0, 4.3, 4.52, 21, 0.45, 0.06, '#C9A54A', { emi: 0.2 });               // gold fascia
  m.box(0, 4.3, -6.52, 21, 0.45, 0.06, '#C9A54A', { emi: 0.2 });
  for (const x of [-9.8, 9.8]) m.box(x, 0.3, -1.0, 1.2, 4.0, 8.0, PAL.navy);   // navy end fins
  // cantilevered airside canopy over the walk and the red carpet out to the ramp
  m.box(0, 3.6, 5.6, 12.0, 0.3, 3.0, '#2B2F36');
  for (const x of [-5.6, 5.6]) m.cyl(x, 0.3, 6.8, 0.25, 3.3, '#C9A54A', { seg: 8 });
  for (let x = -5; x <= 5; x += 2.5) m.box(x, 3.55, 5.6, 0.8, 0.06, 0.8, '#FFF2C8', { emi: 1.2 });   // downlights
  m.box(0, 0.31, 5.4, 2.2, 0.03, 3.4, '#B0273A');
  for (const x of [-1.6, 1.6]) { m.cyl(x, 0.3, 6.9, 0.25, 0.9, '#C9A54A', { seg: 6 }); }
  m.box(0, 1.1, 6.9, 3.2, 0.06, 0.06, '#B0273A');                            // velvet rope
  for (const x of [-7.6, 7.6]) { m.box(x, 0.3, 5.2, 1.0, 0.8, 1.0, '#3A3D42'); m.sph(x, 1.6, 5.2, 1.4, 1.4, 1.4, '#4E8A34', { lo: true }); }
  // sign: navy board with a gold bar
  m.box(4.6, 4.75, 4.2, 6.0, 1.2, 0.3, PAL.navy);
  m.box(4.6, 5.15, 4.38, 4.6, 0.35, 0.05, '#E8D08A', { emi: 0.6 });
  // landside porte-cochère and a flagpole
  m.box(0, 3.4, -7.0, 7.0, 0.3, 2.6, '#2B2F36');
  for (const x of [-3.2, 3.2]) m.cyl(x, 0.3, -7.9, 0.25, 3.1, '#C9A54A', { seg: 8 });
  m.cyl(-11.4, 0.3, -6.7, 0.18, 8.0, PAL.white, { seg: 6 }); m.box(-10.8, 7.0, -6.7, 1.2, 0.8, 0.05, '#2F6FD0');
}

// ------------------------------------------------------------------ update 26: building expansion, batch 2
// a car parked inside a building model (x, y, z in the building frame, nose toward yaw)
function carAt(m, x, y, z, yaw, col) { carInto(m, x, y, z, yaw, col, 0); }
const CAR_PAINT = ['#C9473B', '#3E6FB8', '#E8E2D2', '#4C8A5A', '#E0B23A', '#59606B', '#F5F2EA', '#2F3B52'];
// a vehicle model parked inside a building model
function vehicleAt(m, type, x, z, yaw) { const prev = m.base; m.setBase(prev ? mul(prev, trs(x, 0.3, z, yaw)) : trs(x, 0.3, z, yaw)); vehicleMesh(type, m); m.setBase(prev); }
// low ULD container (LD3-ish: a box with a sloped side) on a dolly
function uldAt(m, x, z, col = '#C8CDD2') {
  m.box(x, 0.3, z, 2.2, 0.35, 2.6, '#55595F');
  for (const dx of [-0.8, 0.8]) for (const dz of [-0.9, 0.9]) m.cyl(x + dx, 0.45, z + dz, 0.45, 0.25, PAL.tire, { axis: 'x', seg: 8 });
  m.box(x + 0.25, 0.65, z, 1.6, 1.7, 2.3, col);
  m.wedge(x - 0.75, 0.65, z, 0.5, 1.2, 2.3, col);
  m.box(x + 0.25, 1.2, z + 1.16, 1.4, 0.8, 0.04, '#E8731C');
}

// De-icing Pad & Snowplow Barn. Airside (+z): a glycol-stained de-icing pad with a collection trench, an orange spray-boom
// gantry with an operator cab, and Type I (orange) / Type IV (green) glycol tanks. Landside (-z): a red snowplow barn with a
// white-trimmed door, the plow parked outside it, and a salt pile.
function deicepad(m) {
  m.box(0, 0, 0, 24, 0.3, 18, '#C9C1B5');
  m.box(2.5, 0.3, 4.0, 17, 0.02, 9.0, '#B1AB9F');                               // the pad
  m.box(2.5, 0.32, 4.0, 15.8, 0.02, 0.35, '#2F3237');                           // collection trench
  for (const x of [-5.9, 10.9]) m.box(x, 0.32, 4.0, 0.35, 0.02, 8.6, '#2F3237');
  m.box(2.5, 0.33, 4.0, 0.25, 0.02, 8.8, PAL.yellow);                            // lead-in line
  m.box(2.5, 0.33, 0.1, 5.0, 0.02, 0.4, '#D2493F');                              // stop bar
  for (let x = -5; x <= 10; x += 3) m.box(x, 0.33, 8.2, 1.4, 0.02, 0.4, '#E8892B', { emi: 0.1 });   // glycol stains
  // spray-boom gantry
  for (const x of [-5.6, 10.6]) { m.box(x, 0.3, 4.0, 1.6, 0.4, 1.6, '#8A8F96'); m.box(x, 0.7, 4.0, 1.0, 7.0, 1.0, '#E07A1F'); }
  m.box(2.5, 7.7, 4.0, 17.4, 0.8, 1.1, '#E07A1F');
  for (let x = -5; x <= 10; x += 2) m.box(x, 7.7, 4.57, 1.0, 0.8, 0.04, '#2B2F36', { rz: 0.5 });   // hazard chevrons
  m.box(10.6, 5.0, 5.6, 2.2, 2.0, 1.9, PAL.white);                              // operator cab
  m.box(10.6, 5.6, 6.56, 1.8, 1.0, 0.06, PAL.glassDark, { emi: 0.35 });
  m.box(2.5, 5.6, 4.0, 0.5, 2.1, 0.5, '#C9CDD2');                               // boom drop and spray bar
  m.box(2.5, 5.3, 4.0, 10.0, 0.35, 0.4, '#C9CDD2');
  for (let x = -2; x <= 7; x += 1.0) m.box(x, 4.95, 4.0, 0.16, 0.35, 0.16, '#3A3D42');
  m.box(2.5, 8.5, 4.0, 0.6, 0.35, 0.6, PAL.orange, { emi: 1.2 });               // beacon
  // glycol tanks with ladders and placards
  for (const [z, c] of [[6.6, '#E8892B'], [2.6, '#3D9A5B']]) {
    m.cyl(-9.6, 0.3, z, 2.6, 4.8, c, { seg: 14 });
    m.cyl(-9.6, 5.1, z, 2.5, 0.35, '#C9CDD2', { seg: 14, top: 0.6 });
    m.box(-8.25, 0.3, z, 0.08, 4.8, 0.5, '#8A8F96');
    m.box(-9.6, 2.4, z + 1.3, 1.2, 0.7, 0.05, PAL.white, { emi: 0.2 });
  }
  // the snowplow barn
  m.box(-4.5, 0.3, -4.8, 13, 4.4, 7.6, '#B5523F');
  for (let y = 1.0; y < 4.6; y += 0.8) m.box(-4.5, 0.3 + y, -4.8, 13.06, 0.06, 7.66, '#9E4636');   // board lines
  m.wedge(-4.5, 4.7, -4.8, 13.6, 2.6, 8.1, '#5E636B');
  m.box(2.05, 0.3, -4.8, 0.12, 3.8, 4.6, '#E9E3D6');                            // big door on the east end, X-braced
  for (const r of [0.7, -0.7]) m.box(2.13, 2.2, -4.8, 0.05, 0.22, 5.6, PAL.white, { rx: r });
  m.box(2.13, 4.05, -4.8, 0.06, 0.2, 4.8, PAL.white);
  windowsRow(m, -10, -1, 2.0, 1.0, -8.62, PAL.glass, 3.0, 1.4);
  m.box(-4.5, 3.4, -8.66, 5.6, 0.9, 0.1, PAL.navy); m.box(-4.5, 3.6, -8.73, 4.6, 0.45, 0.04, PAL.white, { emi: 0.3 });
  vehicleAt(m, 'plow', 6.8, -4.8, Math.PI / 2);                                  // the plow, parked out front of its barn
  m.cone(-10.2, 0.3, -6.6, 3.2, 1.7, '#B7AFA0', { seg: 10 });                    // salt / sand pile
  m.cyl(10.8, 0.3, -7.6, 0.3, 6.5, '#8A8F96', { seg: 6 }); m.box(10.8, 6.6, -7.3, 1.2, 0.4, 0.8, '#FFF2C8', { emi: 1.2 });   // yard light
}

// Rental Car Center. Airside (+z): a counter building with a glass front, entrance canopy and a teal brand board. Landside
// (-z): the fleet lot, two rows of clean rental cars nose-in, and a covered returns lane.
function rental(m) {
  m.box(0, 0, 0, 22, 0.3, 18, '#CFC6B8');
  m.box(0, 0.3, -3.0, 22, 0.03, 12, '#5B6066');                                 // fleet lot asphalt
  for (let i = 0; i <= 6; i++) { m.box(-8.4 + i * 2.8, 0.34, -6.0, 0.12, 0.02, 4.0, '#F2F2F2'); m.box(-8.4 + i * 2.8, 0.34, 0.0, 0.12, 0.02, 4.0, '#F2F2F2'); }
  for (let i = 0; i < 6; i++) { carAt(m, -7.0 + i * 2.8, 0.3, -6.0, Math.PI, CAR_PAINT[(i * 3 + 1) % 8]); if (i !== 2) carAt(m, -7.0 + i * 2.8, 0.3, 0.0, 0, CAR_PAINT[(i * 5 + 2) % 8]); }
  // returns lane canopy on the east side
  m.box(9.4, 3.2, -3.0, 3.6, 0.3, 11, PAL.white); for (const z of [-8, 2]) m.cyl(10.9, 0.3, z, 0.3, 2.9, '#8A8F96', { seg: 6 });
  m.box(9.4, 3.5, -8.4, 3.6, 0.7, 0.1, '#1F9C8C'); m.box(9.4, 3.62, -8.47, 2.8, 0.35, 0.04, PAL.white, { emi: 0.4 });
  // counter building
  m.box(-1.5, 0.3, 6.0, 15, 3.8, 5.6, '#F3F1EC');
  m.box(-1.5, 0.7, 8.82, 13.6, 2.8, 0.1, PAL.glass, { emi: 0.45 });
  for (let x = -8; x <= 5; x += 2.6) m.box(x, 0.6, 8.88, 0.12, 3.0, 0.12, '#2B2F36');
  m.box(-1.5, 4.1, 6.0, 15.4, 0.35, 6.0, '#1F9C8C');                           // teal roof band
  m.box(-1.5, 4.45, 6.0, 14.8, 0.05, 5.4, '#D9DDE2');
  m.box(-1.5, 3.5, 9.9, 6.0, 0.25, 2.4, PAL.white); for (const x of [-4.2, 1.2]) m.cyl(x, 0.3, 10.9, 0.25, 3.2, '#8A8F96', { seg: 6 });
  m.box(-4.0, 4.5, 8.7, 7.0, 1.4, 0.3, '#1F9C8C'); m.box(-4.0, 4.8, 8.88, 6.2, 0.7, 0.05, PAL.white, { emi: 0.6 });   // RENTAL CARS board
  m.sph(-7.5, 5.2, 8.9, 0.9, 0.9, 0.2, '#F0C53A', { emi: 0.5, lo: true });      // key-tag logo
  m.box(-1.5, 0.7, 3.18, 13.6, 2.4, 0.1, PAL.glass, { emi: 0.35 });             // lot-side windows and door
  m.box(4.0, 0.3, 3.16, 1.8, 2.6, 0.12, PAL.glassDark, { emi: 0.3 });
  for (const x of [-10.2, 10.2]) { m.cyl(x, 0.3, 8.6, 0.2, 5.0, PAL.white, { seg: 6 }); m.box(x + 0.5, 4.0, 8.6, 1.0, 0.7, 0.05, '#1F9C8C'); }   // flags
}

// Cargo Hangar & Ramp. A big corrugated freight warehouse with four roll-up doors (one open, lit inside) facing the ramp (+z),
// an orange FreightLine band, ULD containers on dollies and a tug on the ramp, truck docks and a parked semi on the landside.
function cargoHangar(m) {
  m.box(0, 0, 0, 30, 0.3, 20, '#C9C1B5');
  m.box(0, 0.3, 7.0, 30, 0.02, 6.0, '#BDB4A9');                                 // ramp
  m.box(0, 0.3, -2.5, 28, 7.6, 13, '#D3D8DD');
  for (let y = 1.2; y < 7.6; y += 0.6) m.box(0, 0.3 + y, -2.5, 28.06, 0.05, 13.06, '#BCC3CA');   // corrugation
  m.box(0, 7.9, -2.5, 28.8, 0.4, 13.8, '#8C9AA8'); m.wedge(0, 8.3, -2.5, 28.8, 1.0, 13.8, '#8C9AA8');
  for (const [i, x] of [-10.5, -3.5, 3.5, 10.5].entries()) {
    if (i === 1) {   // the open door: dark bay, shop lights, a container inside
      m.box(x, 0.3, 4.0, 5.2, 5.4, 0.1, '#3A4048'); m.box(x, 5.2, 4.06, 5.0, 0.18, 0.06, '#FFF2C8', { emi: 1.3 });
      m.box(x, 5.4, 4.1, 5.4, 0.5, 0.4, '#9AA3AD');                             // rolled-up door drum
    } else {
      m.box(x, 0.3, 4.03, 5.2, 5.4, 0.12, '#B9C2CA');
      for (let y = 0.8; y < 5.6; y += 0.45) m.box(x, 0.3 + y, 4.1, 5.2, 0.04, 0.04, '#9AA3AD');
    }
    m.box(x, 6.0, 4.15, 0.9, 0.3, 0.4, '#FFF2C8', { emi: 1.0 });               // dock light
    m.box(x - 2.9, 0.3, 4.2, 0.25, 0.9, 0.25, PAL.yellow);                       // bollard
  }
  m.box(0, 6.5, 4.08, 28, 1.0, 0.1, '#E8731C');                                 // FreightLine band
  m.box(-7.0, 6.65, 4.15, 10, 0.7, 0.05, '#2E3A5C'); m.box(-7.0, 6.8, 4.2, 8.6, 0.35, 0.03, PAL.white, { emi: 0.5 });
  // ramp: ULDs on a dolly train behind a baggage tug, a loose container, chocks, a K-loader
  m.box(-6.8, 0.3, 8.6, 1.6, 1.0, 2.6, PAL.gold); m.box(-6.8, 1.3, 8.1, 1.3, 0.8, 1.0, '#E6EEF5');
  for (const [i, c] of ['#C8CDD2', '#C8CDD2', '#B9C2CA'].entries()) uldAt(m, -3.6 + i * 3.0, 8.6, c);
  uldAt(m, 8.5, 7.4, '#C8CDD2');
  m.box(12.2, 0.3, 8.4, 2.6, 1.2, 4.0, '#E2E5E8'); m.box(12.2, 1.5, 8.4, 2.4, 0.2, 3.6, '#55595F'); m.box(12.2, 1.7, 10.0, 2.0, 1.4, 0.8, '#E8731C');   // K-loader
  // landside: three truck dock doors, a parked semi, an office lean-to with windows
  for (const x of [-9, -3, 3]) { m.box(x, 0.3, -9.06, 3.6, 3.8, 0.12, '#9AA3AD'); m.box(x, 0.3, -9.5, 3.8, 1.2, 0.8, '#55595F'); }
  m.box(-3, 0.3, -12.2, 2.6, 3.4, 8.0, '#F1EFE9'); m.box(-3, 3.7, -12.2, 2.6, 0.08, 8.0, '#E8731C');   // trailer at the dock
  for (const dz of [-14.6, -15.6, -10]) for (const dx of [-1.1, 1.1]) m.cyl(-3 + dx, 0.75, dz, 0.9, 0.35, PAL.tire, { axis: 'x', seg: 8 });
  m.box(9.0, 0.3, -6.6, 9.6, 3.4, 3.4, '#E6DFD2'); m.box(9.0, 3.7, -6.6, 10, 0.25, 3.8, '#8C9AA8');
  windowsRow(m, 4.6, 13.4, 1.4, 1.4, -8.32, PAL.glass, 2.4, 1.6);
  m.box(12.6, 0.3, -8.32, 1.2, 2.4, 0.1, PAL.glassDark, { emi: 0.3 });
}

// Parking Garage. Four levels of open concrete decks on a lot-sized footprint: columns, parapets, a ramp between levels,
// stair / elevator towers at the two front corners (where people walk out), a blue P sign and gate arm at the landside
// entrance, light poles and parked cars on the decks.
function garage(m) {
  const W = 20, D = 22, decks = [0.3, 3.1, 5.9, 8.7], con = '#C9C3B9', par = '#DCD6CC';
  m.box(0, 0, 0, W, 0.3, D, '#BDB6AC');
  for (const y of decks.slice(1)) m.box(0, y - 0.35, 0, W, 0.35, D, con);
  for (const x of [-9.4, -3.1, 3.1, 9.4]) for (const z of [-10.4, -3.5, 3.5, 10.4]) m.box(x, 0.3, z, 0.7, 8.4, 0.7, '#B5AFA5');
  for (const y of decks.slice(1)) {   // parapets (open sides, the deck edges read as bands)
    m.box(0, y, D / 2 - 0.15, W, 1.0, 0.3, par); m.box(0, y, -D / 2 + 0.15, W, 1.0, 0.3, par);
    m.box(W / 2 - 0.15, y, 0, 0.3, 1.0, D, par); m.box(-W / 2 + 0.15, y, 0, 0.3, 1.0, D, par);
  }
  m.box(0, 0.3, D / 2 - 0.15, W - 8, 1.0, 0.3, par);                            // ground-floor front wall (entrance is at the back)
  for (const y of [1.7, 4.5, 7.3]) m.box(-5.6, y, 0, 4.2, 0.3, 11, '#B5AFA5', { rx: 0.25 });   // ramps
  for (const [i, y] of decks.entries()) {   // cars on every deck
    const n = [5, 6, 5, 7][i];
    for (let k = 0; k < n; k++) {
      const row = k % 2, x = 2.5 + (row ? 4.5 : 0) + (k % 3) * 0.2, z = -8.5 + Math.floor(k / 2) * 3.0 + row * 1.4;
      carAt(m, x - (i % 2) * 1.5, y, z, Math.PI / 2 * (row ? 1 : -1), CAR_PAINT[(k * 3 + i * 2) % 8]);
    }
    if (i === 3) for (let k = 0; k < 3; k++) carAt(m, -7.4, y, 4 + k * 2.6, Math.PI / 2, CAR_PAINT[(k + 5) % 8]);
  }
  for (let k = 0; k < 7; k++) m.box(-1 + k * 1.5, 8.72, 6.0, 0.1, 0.02, 3.8, '#F2F2F2');   // roof stall lines
  for (const [x, z] of [[-6, -8], [6, 8]]) { m.cyl(x, 8.7, z, 0.25, 4.0, '#8A8F96', { seg: 6 }); m.box(x, 12.7, z, 1.2, 0.3, 0.6, '#FFF2C8', { emi: 1.2 }); }
  // stair / elevator towers at the front corners, glass strips
  for (const sx of [-1, 1]) { const x = sx * (W / 2 - 1.6); m.box(x, 0.3, D / 2 - 1.0, 3.2, 11.0, 2.6, '#8C9AA8'); m.box(x, 0.8, D / 2 + 0.32, 1.4, 9.6, 0.06, PAL.glass, { emi: 0.4 }); m.box(x, 11.3, D / 2 - 1.0, 3.4, 0.3, 2.8, '#6E7A86'); }
  // entrance at the back (landside): P sign, gate arm, ticket post
  m.box(0, 2.9, -D / 2 - 0.2, 7.0, 0.9, 0.3, '#2F6FD0'); m.box(-2.6, 3.0, -D / 2 - 0.37, 0.7, 0.7, 0.05, PAL.white, { emi: 0.6 });
  m.box(1.0, 3.1, -D / 2 - 0.37, 4.0, 0.3, 0.05, PAL.white, { emi: 0.5 });
  m.box(-2.6, 0.3, -D / 2 + 0.6, 0.5, 1.2, 0.5, '#E0B23A'); m.box(0.4, 1.2, -D / 2 + 0.6, 5.6, 0.12, 0.12, '#D2493F');
  m.box(2.8, 0.3, -D / 2 + 0.6, 0.6, 1.4, 0.5, '#3A3D42'); m.box(2.8, 1.25, -D / 2 + 0.36, 0.4, 0.3, 0.04, '#9CC8E8', { emi: 0.6 });
}

// Airport Hotel. A glassy lobby podium with a rooftop terrace pool facing the field, a six-floor tower of rooms whose windows
// glow at dusk and through the night (a few left dark), red HOTEL letters on the roof both ways, and a covered entrance
// (porte-cochère) out over the driveway on the landside.
function hotel(m) {
  m.box(0, 0, 0, 22, 0.3, 16, '#CFC6B8');
  m.box(0, 0.3, 0, 20, 4.0, 14, '#E8E1D4');                                     // podium
  m.box(0, 0.6, -7.02, 16, 3.2, 0.1, PAL.glass, { emi: 0.5 });                  // lobby glass (landside)
  for (let x = -7.5; x <= 7.6; x += 2.5) m.box(x, 0.5, -7.08, 0.14, 3.5, 0.14, '#2B2F36');
  m.box(0, 4.3, 0, 20.4, 0.35, 14.4, '#C9C1B5');
  m.box(5.0, 4.65, 5.4, 6.0, 0.1, 2.6, '#4FB3E0', { emi: 0.25 });                // terrace pool
  for (const x of [1.4, 8.6]) m.box(x, 4.65, 3.6, 1.4, 0.5, 0.6, PAL.white);
  // the tower: six floors of rooms
  const fl = 2.6, y0 = 4.65, n = 6, tw = 18, td = 9.6, tz = -0.6;
  m.box(0, y0, tz, tw, fl * n, td, '#F1ECE2');
  for (let f = 0; f < n; f++) {
    const y = y0 + f * fl;
    m.box(0, y + fl - 0.2, tz, tw + 0.2, 0.2, td + 0.2, '#D9CFBF');            // floor band
    for (let i = 0; i < 7; i++) {
      const x = -7.7 + i * 2.57;
      for (const side of [1, -1]) {
        const lit = ((f * 7 + i * 3 + (side > 0 ? 1 : 4)) % 5) !== 0;
        m.box(x, y + 0.7, tz + side * (td / 2 + 0.02), 1.6, 1.4, 0.08, lit ? '#F7E2A6' : '#3E5572', { emi: lit ? 0.7 : 0.15 });
      }
    }
    for (const side of [1, -1]) m.box(side * (tw / 2 + 0.02), y + 0.7, tz, 0.08, 1.4, 1.6, ((f + side) % 3) ? '#F7E2A6' : '#3E5572', { emi: ((f + side) % 3) ? 0.7 : 0.15 });
  }
  const top = y0 + fl * n;
  m.box(0, top, tz, tw + 0.6, 0.5, td + 0.6, '#C9C1B5');
  m.box(-4, top + 0.5, tz - 1, 3.0, 1.4, 2.4, PAL.roofGray);                     // rooftop plant
  for (const side of [1, -1]) {   // HOTEL letters on a dark rail, both faces
    m.box(3.5, top + 0.5, tz + side * (td / 2 - 0.4), 9.0, 1.8, 0.3, '#2B2F36');
    for (let k = 0; k < 5; k++) m.box(0.3 + k * 1.6, top + 0.8, tz + side * (td / 2 - 0.2), 1.1, 1.2, 0.08, '#FF5A4A', { emi: 1.1 });
  }
  // covered entrance over the driveway (landside), warm downlights, planters
  m.box(0, 3.6, -9.0, 10, 0.45, 5.0, PAL.white);
  m.box(0, 3.6, -11.48, 10, 0.45, 0.06, '#C9A54A', { emi: 0.2 });
  for (const x of [-4.4, 4.4]) m.cyl(x, 0.3, -11.0, 0.35, 3.3, '#C9A54A', { seg: 8 });
  for (const x of [-3, 0, 3]) m.box(x, 3.55, -9.0, 0.8, 0.06, 0.8, '#FFF2C8', { emi: 1.3 });
  for (const x of [-9, 9]) { m.box(x, 0.3, -7.6, 1.6, 0.7, 1.2, '#8A7F70'); m.sph(x, 1.4, -7.6, 1.6, 1.3, 1.2, '#4E8A34', { lo: true }); }
}

// Airport Subway Station. An elevated people-mover station: a platform deck on columns with two side platforms around the
// guideway (the train runs along local x at deck height), a glass barrel-vault roof with white ribs, a glass concourse below,
// escalators up at both sides, and a blue line sign. The spur to Bellwater and the train are drawn live by the scene.
function subway(m) {
  const W = 28, D = 12, dy = 5.6;
  m.box(0, 0, 0, W, 0.3, D, '#CFC6B8');
  for (const x of [-11.5, -4, 4, 11.5]) for (const z of [-4.6, 3.4]) m.cyl(x, 0.3, z, 1.0, dy - 0.3, '#C9CDD2', { seg: 10 });
  m.box(0, dy, -0.6, W, 0.45, 10, '#CFD5DA');                                   // platform deck
  m.box(0, dy + 0.45, -0.6, W, 0.25, 3.0, '#8C949C');                           // guideway beam through the station
  for (const z of [-3.6, 2.4]) { m.box(0, dy + 0.45, z, W - 2, 0.35, 2.4, '#E4E7EA'); m.box(0, dy + 0.8, z + (z < 0 ? 1.12 : -1.12), W - 2, 0.03, 0.2, PAL.yellow); }   // side platforms + edge lines
  for (const z of [-4.75, 3.55]) for (let x = -12; x <= 12; x += 2) m.box(x, dy + 0.8, z, 0.06, 1.1, 0.06, '#8A8F96');   // rails
  for (const z of [-4.75, 3.55]) m.box(0, dy + 1.85, z, W - 2, 0.08, 0.08, '#8A8F96');
  // glass barrel vault and ribs
  // glass canopies over the two side platforms, open over the trackway so the train shows from above
  for (const [z, t] of [[-3.75, 0.12], [2.55, -0.12]]) {
    m.box(0, dy + 3.9, z, W - 1, 0.22, 3.3, PAL.glass, { emi: 0.35, rx: t });
    m.box(0, dy + 3.85, z + (z < 0 ? -1.6 : 1.6), W - 1, 0.35, 0.18, PAL.white);
    m.box(0, dy + 3.85, z + (z < 0 ? 1.6 : -1.6), W - 1, 0.25, 0.12, '#2F6FD0', { emi: 0.3 });
    for (let x = -12; x <= 12; x += 4) m.box(x, dy + 0.8, z + (z < 0 ? -1.5 : 1.5), 0.22, 3.2, 0.22, PAL.white);
  }
  // ground-level concourse, landside doors, airside walkway canopy toward the terminal
  m.box(0, 0.3, -0.6, 14, 4.4, 7.0, PAL.glass, { emi: 0.45 });
  for (let x = -6.5; x <= 6.6; x += 2.6) { m.box(x, 0.3, 2.92, 0.14, 4.4, 0.14, '#2B2F36'); m.box(x, 0.3, -4.12, 0.14, 4.4, 0.14, '#2B2F36'); }
  m.box(0, 0.3, -4.2, 3.0, 2.8, 0.12, PAL.glassDark, { emi: 0.35 });
  m.box(0, 3.4, 4.8, 6.0, 0.3, 3.6, PAL.white); for (const x of [-2.6, 2.6]) m.cyl(x, 0.3, 6.3, 0.25, 3.1, '#8A8F96', { seg: 6 });
  // escalators / stairs up to the platforms at both ends
  for (const sx of [-1, 1]) for (let k = 0; k < 11; k++) m.box(sx * 13.0, 0.3, 5.2 - k * 0.78, 1.8, 0.5 * (k + 1), 0.78, k % 2 ? '#A9B2BB' : '#B5BDC5');   // stairs up to the deck at both ends
  // line sign (both faces) and a totem with the roundel
  for (const z of [-5.75, 4.55]) { m.box(0, dy - 1.5, z, 12, 1.1, 0.3, '#2F6FD0'); m.box(0, dy - 1.3, z + (z < 0 ? -0.17 : 0.17), 10.4, 0.5, 0.04, PAL.white, { emi: 0.6 }); }
  m.cyl(-8.0, 0.3, -5.6, 0.25, 4.0, '#8A8F96', { seg: 6 }); m.cyl(-8.0, 4.3, -5.6, 1.6, 0.25, '#2F6FD0', { axis: 'z', seg: 16, emi: 0.4 }); m.box(-8.0, 4.6, -5.45, 1.1, 0.3, 0.04, PAL.white, { emi: 0.6 });
}

// the people-mover car (local +z = forward); the scene draws it on the guideway at deck height
export function trainCarMesh() {
  const m = new MB();
  m.box(0, 0.2, 0, 2.7, 2.6, 7.0, '#F4F6F8');
  m.box(0, 0.6, 0, 2.74, 0.3, 7.04, '#2F6FD0');
  for (const x of [-1.37, 1.37]) m.box(x, 1.2, 0, 0.06, 1.0, 5.8, '#2E4562', { emi: 0.5 });
  m.box(0, 2.8, 0, 2.3, 0.25, 6.4, '#DDE3E9');
  for (const z of [-3.52, 3.52]) { m.box(0, 1.1, z, 2.2, 1.2, 0.06, '#2E4562', { emi: 0.4 }); m.box(-0.8, 0.5, z, 0.4, 0.25, 0.06, '#FFF6D8', { emi: 1.4 }); m.box(0.8, 0.5, z, 0.4, 0.25, 0.06, '#FFF6D8', { emi: 1.4 }); }
  m.box(0, 0, 0, 2.2, 0.3, 6.4, '#5D6670');                                      // running gear
  return m;
}

function firestation(m) {
  m.box(0, 0, 0, 16, 0.3, 12, '#CFC6B8');
  m.box(0, 0.3, -0.5, 15, 5.2, 10, '#B9473C');
  m.box(0, 5.5, -0.5, 15.6, 0.5, 10.6, PAL.cream);
  for (let i = 0; i < 3; i++) m.box(-4.8 + i * 4.8, 0.3, 4.55, 3.8, 4.0, 0.25, i === 1 ? '#E9E3D6' : '#D9D2C4');
  m.box(5.5, 0.3, -4.5, 3, 9, 3, '#A63E35');
  m.box(5.5, 9.3, -4.5, 3.4, 0.6, 3.4, PAL.cream);
  m.sph(5.5, 9.9, -4.5, 0.7, 0.7, 0.7, '#FF4A3A', { emi: 1, lo: true });
  m.box(0, 5.9, 4.4, 6, 1.1, 0.3, PAL.white, { emi: 0.2 });
}

function terminal(m, kind, B) {
  const tier = B.tier, w = B.w, d = B.d;
  const h = [0, 4, 6.5, 8, 9, 11][tier];
  m.box(0, 0, 0, w + 1, 0.35, d + 1, '#CFC6B8');
  m.box(0, 0.35, 0, w, h, d, PAL.cream);
  m.box(0, 0.35 + h, 0, w + 0.6, 0.45, d + 0.6, PAL.beige);
  // front curtain wall + mullions
  m.box(0, 1.0, d / 2 + 0.05, w - 2.5, h - 1.4, 0.3, PAL.glass, { emi: 0.45 });
  for (let x = -w / 2 + 1.25; x <= w / 2 - 1.2; x += 3) m.box(x, 0.9, d / 2 + 0.22, 0.25, h - 1.2, 0.2, PAL.white);
  m.box(0, h * 0.55, d / 2 + 0.25, w - 2.5, 0.3, 0.2, PAL.white);
  // back windows + entrance canopy (landside)
  windowsRow(m, -w / 2 + 1, w / 2 - 1, 1.4, 2.2, -d / 2 - 0.05, PAL.glass, 3.4, 2.6);
  m.box(0, 3.4, -d / 2 - 2.5, Math.min(w * 0.5, 22), 0.4, 5, PAL.white);
  for (const x of [-Math.min(w * 0.25, 11) + 0.6, Math.min(w * 0.25, 11) - 0.6]) m.cyl(x, 0.35, -d / 2 - 4.6, 0.35, 3.1, PAL.white, { seg: 6 });
  // update 11: landside drop-off lane with a kerb, so the curb reads as a place (people and cars are drawn live)
  // update 24: the lane is the same asphalt and height as player roads, so a driveway meets it flush
  m.box(0, 0, -d / 2 - 4.7, w + 6, 0.055, 9.3, '#D9D2C6');   // update 24: paved walk from the doors to the curb (no grass under the canopy)
  m.box(0, 0, -d / 2 - 11.4, w + 6, 0.064, 3.4, '#5B6066');
  m.box(0, 0.064, -d / 2 - 9.5, w + 6, 0.16, 0.5, '#CFC6B8');
  for (let x = -w / 2 + 3; x < w / 2 - 2; x += 6) m.box(x, 0.066, -d / 2 - 11.4, 2.6, 0.02, 0.25, '#F2E2A0');
  // arched hall roof (concept-art signature)
  const aw = Math.min(w * 0.5, 30);
  m.arch(0, 0.8 + h, 0, aw, 3.2 + tier * 0.6, d * 0.92, PAL.steel, {});
  m.box(0, 0.8 + h, d * 0.46, aw, 0.35, 0.3, PAL.white);
  // the arch front glass
  m.arch(0, 0.8 + h, d * 0.465 + 0.05, aw * 0.92, (3.2 + tier * 0.6) * 0.92, 0.2, PAL.glass, { emi: 0.4 });
  // side blocks / HVAC
  for (const x of [-w * 0.36, w * 0.36]) { m.box(x, 0.8 + h, -d * 0.15, 3.2, 1.2, 2.8, PAL.roofGray); m.cyl(x, 2 + h, -d * 0.15, 1.4, 0.35, '#7F8A95', { seg: 10 }); }
  m.box(0, h + 0.8 + 3.2 + tier * 0.6, 0, 0.1, 0.1, 0.1, PAL.white);
  // signage band
  m.box(-w * 0.32, h - 1.3, d / 2 + 0.4, Math.min(12, w * 0.25), 1.1, 0.2, PAL.blue);
  m.box(-w * 0.32, h - 1.05, d / 2 + 0.52, Math.min(10, w * 0.21), 0.6, 0.06, PAL.white, { emi: 0.5 });
  // jet bridges (tier 3+)
  if (tier >= 3) {
    const L = terminalLayout(kind);
    for (const g of L.gates) {
      const rad = [0, 5.5, 9, 12, 17][g.size];
      const z0 = d / 2, z1 = g.parkZ - rad + 2.5;
      const bx = g.lx - (g.size >= 4 ? 4.2 : 3.2);
      const len = z1 - z0;
      m.box(bx, 2.9, z0 + len / 2, 2.4, 2.4, len, '#B6C2CE', { });
      m.box(bx, 4.35, z0 + len / 2, 2.6, 0.3, len + 0.2, PAL.blue);
      windowsRow(m, z0 + 0.5, z1 - 0.5, 3.5, 0.8, bx + 1.22, '#9CC8E8', 1.5, 0.9, 'x');
      m.cyl(bx, 2.7, z1, 3.2, 3.0, '#A3AFBB', { seg: 10 });
      m.cyl(bx, 0, z1 - 0.4, 0.5, 2.8, PAL.dark, { seg: 6 });
      m.box(bx, 0, z1 - 0.4, 1.8, 0.6, 1.0, PAL.dark);
    }
  } else if (tier === 2) {
    // boarding stairs/doors for regional
    const L = terminalLayout(kind);
    for (const g of L.gates) { m.box(g.lx, 0.35, d / 2 + 1.5, 4, 2.8, 3, PAL.cream); m.box(g.lx, 3.15, d / 2 + 1.5, 4.4, 0.3, 3.4, PAL.blue); m.box(g.lx, 0.35, d / 2 + 3.02, 2, 2.3, 0.1, PAL.glassDark, { emi: 0.35 }); }
  }
  if (tier === 5) {
    m.box(0, 0.35, -d / 2 - 12, w * 0.6, 4, 6, '#D8D2C6');
    m.box(0, 4.35, -d / 2 - 12, w * 0.62, 0.4, 6.4, PAL.steel);
  }
}

// ---------------------------------------------------------------- vehicles
function wheels(m, xs, zs, d = 1.1, y = 0) { for (const x of xs) for (const z of zs) m.cyl(x, y + d / 2, z, d, 0.5, PAL.tire, { axis: 'x', seg: 10 }); }
export function vehicleMesh(type, into = null) { return gVehicleMesh(type, into); }
function oldVehicleMesh(type, into = null) {   // update 26: `into` draws the vehicle into another mesh (a building's parked plow)
  const m = into || new MB();
  switch (type) {
    case 'ops':
      m.box(0, 0.5, 0, 2.2, 0.8, 5, PAL.white);
      m.box(0, 1.3, 0.6, 2.1, 1.2, 2.2, PAL.white);
      m.box(0, 1.5, 1.72, 1.9, 0.75, 0.08, PAL.glassDark, { emi: 0.2 });
      m.box(1.06, 1.5, 0.6, 0.06, 0.7, 1.8, PAL.glassDark);
      m.box(-1.06, 1.5, 0.6, 0.06, 0.7, 1.8, PAL.glassDark);
      m.box(0, 2.5, 0.6, 1.6, 0.28, 0.4, PAL.orange, { emi: 1 });
      m.box(0, 0.55, -1.4, 2.3, 0.2, 2.1, PAL.orange);
      m.box(0, 1.3, -2.45, 2.2, 0.5, 0.15, PAL.white);
      wheels(m, [-1.05, 1.05], [-1.6, 1.6], 1.0);
      break;
    case 'fuel':
      m.box(0, 0.5, 2.1, 2.3, 1.9, 1.8, PAL.gold);
      m.box(0, 1.5, 3.02, 2.0, 0.8, 0.08, PAL.glassDark, { emi: 0.2 });
      m.box(0, 0.4, -0.6, 2.0, 0.35, 5.6, PAL.dark);
      m.cyl(0, 1.75, -1.0, 2.3, 4.4, '#F3CD3C', { axis: 'z', seg: 14 });
      m.cyl(0, 1.75, -1.0, 2.36, 0.25, '#D9A821', { axis: 'z', seg: 14 });
      m.box(0, 2.9, -1, 0.8, 0.25, 2.5, '#C8C8C8');
      m.box(0, 2.45, 2.1, 1.4, 0.2, 0.4, PAL.orange, { emi: 1 });
      wheels(m, [-1.1, 1.1], [-2.4, -1.2, 2.1], 1.05);
      break;
    case 'plow':
      m.box(0, 0.5, 1.4, 2.3, 1.9, 2, PAL.orange);
      m.box(0, 1.5, 2.42, 2.0, 0.8, 0.08, PAL.glassDark, { emi: 0.2 });
      m.box(0, 0.5, -1.2, 2.4, 1.3, 3.2, '#E07A1F');
      m.wedge(0, 0.3, 3.4, 4.6, 1.3, 1.0, '#C9CDD2', { ry: 0 });
      m.box(0, 2.45, 1.4, 1.4, 0.2, 0.4, PAL.orange, { emi: 1 });
      wheels(m, [-1.15, 1.15], [-1.6, 1.4], 1.15);
      break;
    case 'bag':
      m.box(0, 0.4, 2.2, 1.8, 0.9, 1.8, PAL.blue);
      m.box(0, 1.3, 2.0, 1.6, 0.9, 0.9, '#E6EEF5');
      for (const z of [-0.2, -3.0]) {
        m.box(0, 0.5, z, 1.8, 0.25, 2.4, '#7E8790');
        m.box(-0.3, 0.75, z - 0.4, 0.9, 0.7, 0.8, '#C08A52'); m.box(0.4, 0.75, z + 0.4, 0.8, 0.6, 0.9, '#B07A45'); m.box(0, 1.45, z, 0.8, 0.5, 0.7, '#CF9A60');
        wheels(m, [-0.85, 0.85], [z - 0.8, z + 0.8], 0.6);
      }
      wheels(m, [-0.85, 0.85], [1.6, 2.8], 0.75);
      break;
    case 'tug':
      m.box(0, 0.35, 0, 2.6, 0.9, 4.2, PAL.gold);
      m.box(0, 1.25, -0.9, 1.6, 0.9, 1.3, '#E6EEF5');
      m.box(0, 0.35, 2.2, 1.0, 0.4, 0.6, PAL.dark);
      wheels(m, [-1.2, 1.2], [-1.3, 1.3], 0.9);
      break;
    case 'deice':
      m.box(0, 0.5, 2, 2.3, 1.8, 1.8, PAL.white);
      m.box(0, 1.5, 2.92, 2.0, 0.8, 0.08, PAL.glassDark);
      m.box(0, 0.5, -1.2, 2.3, 1.6, 3.4, '#4FA3C9');
      m.box(0, 2.1, -1.2, 0.5, 0.5, 4.5, '#DDD', { rx: -0.5 });
      m.box(0, 3.9, -3.2, 1.3, 1.0, 1.3, PAL.orange);
      wheels(m, [-1.1, 1.1], [-2.0, 2.0], 1.05);
      break;
    case 'follow':
      m.box(0, 0.4, 0, 2.0, 0.8, 4.4, PAL.gold);
      m.box(0, 1.2, -0.2, 1.8, 0.8, 2.2, PAL.gold);
      m.box(0, 1.35, 0.92, 1.7, 0.6, 0.06, PAL.glassDark);
      m.box(0, 2.0, -0.6, 1.6, 0.8, 0.12, PAL.dark);
      for (let i = 0; i < 4; i++) m.box(-0.6 + i * 0.4, 2.05 + (i % 2) * 0.35, -0.53, 0.4, 0.35, 0.05, PAL.gold, { emi: 0.6 });
      m.box(0, 2.0, -0.2, 1.2, 0.2, 0.35, PAL.orange, { emi: 1 });
      wheels(m, [-0.95, 0.95], [-1.4, 1.4], 0.9);
      break;
    case 'fire':
      m.box(0, 0.5, 0, 2.5, 2.4, 7, '#D33A30');
      m.box(0, 1.8, 2.9, 2.3, 0.9, 1.0, PAL.glassDark);
      m.box(0, 2.9, -0.5, 0.9, 0.3, 5.5, '#DDD');
      m.box(0, 3.0, 2.6, 1.6, 0.3, 0.4, '#3A8CFF', { emi: 1 });
      m.box(0, 1.2, 0, 2.55, 0.25, 6.6, PAL.white);
      wheels(m, [-1.2, 1.2], [-2.4, -1.0, 2.4], 1.2);
      break;
    default:
      m.box(0, 0.4, 0, 2, 1.6, 4.5, PAL.white);
      wheels(m, [-1, 1], [-1.4, 1.4], 0.9);
  }
  return m;
}

// ---------------------------------------------------------------- aircraft
// update 15: the banner a tow plane trails (local +z is the nose, so it streams out behind at -z)
export function bannerMesh() {
  const m = new MB();
  m.box(0, 0.85, -2.2, 0.08, 0.08, 4.4, '#3A3A3A');   // tow line
  for (let i = 0; i < 6; i++) m.box(0, 0.1, -4.6 - i * 2.1, 0.12, 1.5, 2.05, i % 2 ? '#F3EAD0' : '#E2564A', { emi: 0.15 });
  m.box(0, 0.05, -4.6 - 6 * 2.1 + 0.05, 0.14, 1.6, 0.25, '#E2564A');
  return m;
}
// build 3d: every plane is built by js/render/planes.js (smooth fuselages, airfoil wings and tails, nacelles, gear, livery)
const PLANES = new Map();   // built once per type and colour (callers copy it into their own meshes)
export function planeMesh(cls, accent = PAL.blue) {
  const k = cls + accent; if (!PLANES.has(k)) PLANES.set(k, planeInto(new MB(), cls, accent));
  return PLANES.get(k);
}
// the GA trainer (Cessna-style); shared with the Flight School's tied-down trainers (honours the mesh's base matrix)
function gaInto(m, accent = PAL.blue) { planeInto(m, 'ga', accent); }

// ---------------------------------------------------------------- people
const OUTFIT_COL = {
  casual: { ops: ['#3E6FB8', '#2E3E5C'], traveler: ['#E08A3C', '#4A5A78'] },
  hivis: { ops: ['#D7E83A', '#2E3E5C'], traveler: ['#D7E83A', '#4A5A78'] },
  field: { ops: ['#6E7A45', '#4B4436'], traveler: ['#7C8A4C', '#4B4436'] },
  manager: { ops: ['#3B3F4A', '#2A2D35'], traveler: ['#3B3F4A', '#2A2D35'] },
  intl: { ops: ['#1F3E73', '#1B2030'], traveler: ['#1F3E73', '#1B2030'] },
  prestige: { ops: ['#7C55C9', '#2E2E3E'], traveler: ['#7C55C9', '#2E2E3E'] },
};
export function personParts(look, outfit, av) {
  let [top, legs] = (OUTFIT_COL[outfit] || OUTFIT_COL.casual)[look] || ['#3E6FB8', '#2E3E5C'];
  const A = av ? cleanAv(av) : null;
  if (A) { if (!outfit || outfit === 'casual') top = SHIRT[A.shirt]; legs = (outfit && outfit !== 'casual') ? legs : PANTS[A.pants]; }   // update 13: your own colours, level outfits still override
  const skin = A ? SKIN[A.skin] : PAL.skin;
  const body = new MB();
  body.box(0, 1.3, 0, 1.25, 1.25, 0.8, top);
  body.box(0, 1.25, 0, 1.3, 0.25, 0.85, legs);
  if (outfit === 'hivis') { body.box(0, 1.55, 0.41, 1.27, 0.12, 0.02, '#F5F5F5', { emi: 0.6 }); body.box(0, 1.95, 0.41, 1.27, 0.12, 0.02, '#F5F5F5', { emi: 0.6 }); }
  if (outfit === 'prestige') body.box(-0.3, 2.1, 0.41, 0.3, 0.3, 0.02, PAL.gold);
  if (A && A.vest) {   // hi-vis vest over the shirt
    body.box(0, 1.3, 0, 1.3, 1.0, 0.84, '#D7E83A', { emi: 0.35 });
    body.box(0, 1.62, 0.43, 1.32, 0.12, 0.02, '#F5F5F5', { emi: 0.7 }); body.box(0, 1.98, 0.43, 1.32, 0.12, 0.02, '#F5F5F5', { emi: 0.7 });
  }
  body.sph(0, 2.95, 0, 1.25, 1.3, 1.2, skin);
  body.sph(0.25, 3.0, 0.56, 0.12, 0.16, 0.1, '#2A2A2A', { lo: true }); body.sph(-0.25, 3.0, 0.56, 0.12, 0.16, 0.1, '#2A2A2A', { lo: true });
  if (A) {
    const hc = HAIRCOL[A.hairCol], hs = HAIRS[A.hair].id;
    if (hs !== 'bald' && hs !== 'mohawk') body.sph(0, 3.3, -0.1, 1.32, 0.9, 1.3, hc);
    if (hs === 'short') body.box(0, 3.45, 0.5, 1.0, 0.18, 0.3, hc);
    if (hs === 'long') { body.box(0, 2.35, -0.55, 1.25, 1.3, 0.35, hc); body.box(0.62, 2.55, -0.1, 0.18, 0.9, 0.8, hc); body.box(-0.62, 2.55, -0.1, 0.18, 0.9, 0.8, hc); }
    if (hs === 'curly') { body.sph(0, 3.55, 0, 1.6, 1.0, 1.55, hc); body.sph(0.75, 3.1, -0.1, 0.6, 0.7, 0.8, hc); body.sph(-0.75, 3.1, -0.1, 0.6, 0.7, 0.8, hc); }
    if (hs === 'bun') body.sph(0, 3.95, -0.35, 0.65, 0.65, 0.65, hc);
    if (hs === 'mohawk') body.box(0, 3.4, -0.55, 0.28, 0.75, 1.15, hc);
    const hat = HATS[A.hat].id;
    if (hat === 'cap') { body.sph(0, 3.4, -0.05, 1.36, 0.78, 1.34, hatColor(A)); body.box(0, 3.4, 0.62, 1.0, 0.1, 0.55, shade(hatColor(A), 0.8)); }
    if (hat === 'beanie') { body.sph(0, 3.4, 0, 1.42, 1.0, 1.4, hatColor(A)); body.box(0, 3.3, 0, 1.44, 0.22, 1.42, shade(hatColor(A), 0.85)); body.sph(0, 3.98, 0, 0.32, 0.32, 0.32, '#F5F5F5', { lo: true }); }
    if (hat === 'hard') { body.sph(0, 3.4, -0.02, 1.4, 0.85, 1.38, hatColor(A)); body.box(0, 3.35, 0, 1.55, 0.1, 1.5, shade(hatColor(A), 0.88)); body.box(0, 3.9, -0.02, 0.22, 0.12, 1.1, shade(hatColor(A), 0.88)); }
  } else if (look === 'ops') {
    body.sph(0, 3.35, -0.05, 1.32, 0.85, 1.3, PAL.navy);
    body.box(0, 3.35, 0.55, 1.0, 0.12, 0.6, PAL.navy);
    for (const x of [-0.68, 0.68]) body.cyl(x, 2.95, 0, 0.6, 0.3, '#F2C230', { axis: 'x', seg: 10 });
    body.box(0, 3.55, 0, 1.4, 0.12, 0.25, '#F2C230');
  } else {
    body.sph(0, 3.3, -0.12, 1.36, 1.0, 1.3, '#7A4A2A');
    body.sph(0.1, 3.45, 0.35, 0.9, 0.5, 0.6, '#7A4A2A');
    body.box(0, 1.35, -0.6, 1.0, 1.1, 0.5, '#2F8F8B');
  }
  const leg = new MB(); leg.box(0, -1.25, 0, 0.5, 1.25, 0.55, legs); leg.box(0, -1.25, 0.08, 0.52, 0.22, 0.7, '#3A2E26');
  const arm = new MB(); arm.box(0, -1.15, 0, 0.36, 1.15, 0.4, top); arm.sph(0, -1.2, 0, 0.36, 0.36, 0.36, skin, { lo: true });
  return { body, leg, arm };
}
export function paxMesh(seed) {
  const cols = ['#E26D5A', '#4C8BD6', '#F0B84A', '#6BB36B', '#9E6BD0', '#E58FB5', '#3BA7A0', '#D9D9D9'];
  const m = new MB();
  const c = cols[seed % cols.length], l = ['#3A3F55', '#5A4A3A', '#2E3E5C'][seed % 3];
  m.box(0, 0, 0, 0.45, 1.1, 0.5, l);
  m.box(0, 1.1, 0, 0.85, 1.0, 0.55, c);
  m.sph(0, 2.45, 0, 0.8, 0.85, 0.8, PAL.skin, { lo: true });
  m.sph(0, 2.7, -0.08, 0.84, 0.55, 0.82, ['#3A2A1E', '#8A5A2A', '#1E1E1E', '#C89A5A'][seed % 4], { lo: true });
  if (seed % 3 === 0) m.box(0.6, 0, 0.3, 0.5, 0.75, 0.32, ['#4A6FA5', '#A54A4A', '#3A3A3A'][seed % 3]);
  return m;
}

// ---------------------------------------------------------------- scenery
export function tree(m, x, z, s = 1, kind = 0, tint = 0) {
  const leaf = [['#4E8A34', '#5F9C3E', '#447A2D'], ['#3F7A3A', '#4E8C45', '#356B31']][kind === 2 ? 1 : 0][tint % 3];
  m.cyl(x, 0, z, 0.7 * s, 2.2 * s, '#7A5534', { seg: 5 });
  if (kind === 2) { m.cone(x, 1.4 * s, z, 3.6 * s, 6.5 * s, leaf, { seg: 6 }); return; }
  m.sph(x, 3.6 * s, z, 4.2 * s, 3.8 * s, 4.2 * s, leaf, { tiny: true });
  m.sph(x + 0.9 * s, 4.6 * s, z - 0.4 * s, 2.8 * s, 2.6 * s, 2.8 * s, shade(leaf, 1.12), { tiny: true });
}
export function house(m, x, z, yaw, rnd) {
  const walls = ['#F1E8D8', '#E8DCC6', '#F3EEE4', '#E9D7BE'][Math.floor(rnd() * 4)];
  const roof = ['#B5523F', '#8E5A3C', '#6E7C8C', '#A0473A'][Math.floor(rnd() * 4)];
  const w = 7 + rnd() * 4, d = 6 + rnd() * 3, h = 3.2 + rnd() * 2;
  m.box(x, 0, z, w, h, d, walls, { ry: yaw });
  m.wedge(x, h, z, w + 0.8, 2.6, d + 0.8, roof, { ry: yaw });
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const fx = x + s * (d / 2 + 0.05), fz = z + c * (d / 2 + 0.05);
  m.box(fx, 0.9, fz, 1.6, 1.3, 0.15, '#8CC4E8', { ry: yaw, emi: 0.6 });
  m.box(fx + c * 2.2, 0, fz - s * 2.2, 1.1, 2.0, 0.15, '#7A5534', { ry: yaw });
}
export function cityTower(m, x, z, w, d, h, rnd) {
  const cols = ['#B9C8D6', '#A7B8C9', '#D8D0C2', '#C4CFDA', '#9FB2C6', '#E2DACB'];
  const c = cols[Math.floor(rnd() * cols.length)];
  m.box(x, 0, z, w, h, d, c);
  for (let y = 3; y < h - 2; y += 3.2) m.box(x, y, z, w + 0.1, 1.2, d + 0.1, shade(c, 0.86), { emi: 0.35 });
  if (rnd() < 0.5) m.box(x, h, z, w * 0.6, h * 0.12, d * 0.6, shade(c, 0.95));
  if (rnd() < 0.3) m.cyl(x, h, z, 0.4, 6, '#DDD', { seg: 6 });
}

// 7-segment style digits painted on pavement (local: x right, z forward, digit 3 wide x 5 tall)
const SEG = { a: [0, 4.5, 3, 0.55], b: [2.45, 2.3, 0.55, 2.7], c: [2.45, 0, 0.55, 2.7], d: [0, 0, 3, 0.55], e: [0, 0, 0.55, 2.7], f: [0, 2.3, 0.55, 2.7], g: [0, 2.25, 3, 0.55] };
const DIG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const GLYPH = {
  L: { r: [[0, 0, 0.55, 5], [0, 0, 3, 0.55]] },
  C: { r: [[0, 0, 0.55, 5], [0, 4.45, 3, 0.55], [0, 0, 3, 0.55]] },
  R: { r: [[0, 0, 0.55, 5], [0, 4.45, 3, 0.55], [2.45, 2.5, 0.55, 2.5], [0, 2.25, 3, 0.55]], p: [[[1.1, 2.4], [1.8, 2.4], [3, 0], [2.3, 0]]] },
};
// Runway designator painted on pavement: digits, plus an L/C/R letter nearer the threshold.
// toW(lx, lz) -> world [x,z]; lx = to the pilot's right, lz = away from the threshold.
export function paintNumber(m, str, toW, y, col) {
  const digits = str.replace(/[LCR]/g, ''), letter = str.replace(/[0-9]/g, '');
  const n = digits.length, total = n * 3 + (n - 1) * 1.2;
  const dz = letter ? 6.5 : 0;
  for (let i = 0; i < n; i++) {
    const ox = -total / 2 + i * 4.2;
    for (const s of DIG[digits[i]] || '') {
      const [x, zz, w, h] = SEG[s];
      m.flat([[ox + x, zz + dz], [ox + x + w, zz + dz], [ox + x + w, zz + dz + h], [ox + x, zz + dz + h]].map(([a, b]) => toW(a, b)), y, col, -1);
    }
  }
  if (letter && GLYPH[letter]) {
    const G = GLYPH[letter], ox = -1.5;
    for (const [x, zz, w, h] of G.r) m.flat([[ox + x, zz], [ox + x + w, zz], [ox + x + w, zz + h], [ox + x, zz + h]].map(([a, b]) => toW(a, b)), y, col, -1);
    for (const poly of G.p || []) m.flat(poly.map(([a, b]) => toW(ox + a, b)), y, col, -1);
  }
}
