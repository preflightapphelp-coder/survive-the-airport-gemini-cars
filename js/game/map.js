// Meadowfield Zombies: the airport map. Everything static lives here: ground, buildings (enterable ones split into a
// "lo" part that is always drawn and a "hi" part, walls above head height and the roof, that is hidden while you are
// inside), colliders (axis-aligned boxes: they stop players and zombies, and bullets when `shoot`), zones that unlock
// through doors bought with points, zombie spawn points, wall-buy guns and the two gun stores.
//
// World units: a person is ~3.7 units tall (1 unit ≈ 0.48 m). +x = east, -z = north (top of the screen).
import { MB, shade } from '../engine/mesh.js';
import { trs, mul, normalMat } from '../engine/math.js';
import { buildingMesh, planeMesh, vehicleMesh, tree, PAL } from '../render/models.js';
import { carMesh } from '../render/cars.js';
import { AIR_COLLIDERS } from './airliner.js';

export const BOUNDS = { x0: -300, x1: 300, z0: -260, z1: 250 };
export const BIG = { x0: -780, x1: 760, z0: -560, z1: 480 };   // Survive the Airport: the whole airport
import { extendSurvival } from './mapx.js';
const WALL_H = 10, SPLIT = 3.2;

// copy a mesh into another one through a transform (the reused Meadowfield models build their own MB)
function xformInto(dst, src, M) {
  const nm = normalMat(M), p = src.p, n = src.n;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    dst.p.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
    const a = n[i], b = n[i + 1], c = n[i + 2];
    let nx = nm[0] * a + nm[1] * b + nm[2] * c, ny = nm[3] * a + nm[4] * b + nm[5] * c, nz = nm[6] * a + nm[7] * b + nm[8] * c;
    const l = Math.hypot(nx, ny, nz) || 1; dst.n.push(nx / l, ny / l, nz / l);
  }
  for (const c of src.c) dst.c.push(c);
  for (const e of src.e) dst.e.push(e);
  return dst;
}
const rbox = (mb, x0, y0, z0, x1, y1, z1, col, o = {}) => mb.box((x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), col, o);
// local box (lx0..lx1, lz0..lz1) of an object at (x,z) turned by a multiple of 90° -> world AABB
function rotRect(x, z, yaw, lx0, lz0, lx1, lz1) {
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const pts = [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
  return [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
}

export function buildMap(opts = {}) {
  const SURV = !!opts.survival;
  const M = {
    colliders: [], doors: [], zones: [], spawns: [], wallbuys: [], stores: [], buildings: [], signs: [], lights: [], fires: [], blueLights: [],
    meshes: [], start: [[0, 5], [6, 5], [-6, 5], [0, 11]], survival: SURV, bounds: SURV ? BIG : BOUNDS, containers: [], places: {}, movables: [],
  };
  // survival: searchable containers ({kind, x, z, tag}); the interaction point is where you stand
  const cont = (kind, x, z, tag) => { if (SURV) M.containers.push({ id: 'c' + M.containers.length, kind, x, z, tag: tag || null }); };
  const ground = new MB(), stat = new MB(), trees = new MB();
  M.meshes.push({ key: 'ground', mb: ground, shadow: false }, { key: 'static', mb: stat }, { key: 'trees', mb: trees });

  const col = (x0, z0, x1, z1, h = WALL_H, o = {}) => { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, shoot: o.shoot !== false, door: o.door || null }; M.colliders.push(c); return c; };
  const zone = (id, name, rects) => { M.zones.push({ id, name, rects, active: false }); };
  const place = (mb, src, x, z, yaw = 0, s = 1, y = 0) => xformInto(mb, src, trs(x, y, z, yaw, 0, 0, s, s, s));

  // ------------------------------------------------------------------ zones (unlocked by doors)
  zone('apron', 'Main Apron', [[-80, -60, 80, 20]]);
  zone('terminal', 'Terminal Hall', [[-110, -110, 110, -60]]);
  zone('wcon', 'Concourse A', [[-110, -60, -80, 50]]);
  zone('econ', 'Concourse B', [[80, -60, 110, 50]]);
  zone('landside', 'Landside & Parking', [[-110, -260, 110, -110]]);
  zone('hangars', 'Hangar Row & FBO', [[-300, -160, -110, 70]]);
  zone('tower', 'Tower & Fuel Farm', [[110, -160, 300, 70]]);
  zone('field', 'Taxiway & Runway', [[-300, 70, 300, 250], [-80, 20, 80, 70], [-110, 50, -80, 70], [80, 50, 110, 70]]);

  // ------------------------------------------------------------------ ground
  const G = SURV ? 1300 : 700;
  ground.flat([[-G, -G], [G, -G], [G, G], [-G, G]], 0, '#5F8F37');
  for (let i = 0; i < 70; i++) {   // mottled grass so the field does not read as flat paint
    const x = -420 + ((i * 197) % 840), z = -420 + ((i * 331) % 840), r = 14 + (i * 7) % 22;
    ground.disc(x, z, r, 0.005, i % 2 ? '#678F3C' : '#58833A', 9);
  }
  const pave = (x0, z0, x1, z1, c, y = 0.03) => ground.flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, c);
  pave(-112, -62, 112, 70, '#A9A196');               // apron + under the concourses
  pave(-300, -160, -110, 70, '#9E978C');              // hangar ramp
  pave(110, -160, 300, 70, '#9E978C');                // tower / fuel ramp
  pave(-112, -112, 112, -58, '#CFC8BC', 0.04);        // terminal floor (terrazzo)
  pave(-112, -62, -78, 52, '#CFC8BC', 0.045); pave(78, -62, 112, 52, '#CFC8BC', 0.045);   // concourse floors
  // apron markings: lead-in lines to the two parked jets, a service road
  for (const x of [-45, 45]) { ground.strip(x, -54, x, 14, 0.5, 0.06, PAL.yellow); ground.strip(x - 8, 14, x + 8, 14, 0.5, 0.06, PAL.yellow); }
  ground.strip(-78, -6, 78, -6, 0.35, 0.06, '#E8E2D2'); ground.strip(-78, -2, 78, -2, 0.35, 0.06, '#E8E2D2');
  // landside: roads, curb, lots
  pave(-110, -260, 110, -110, '#7F8288');
  pave(-110, -138, 110, -112, '#5B6066', 0.05);      // drop-off lane
  pave(-110, -112, 110, -110, '#D9D2C6', 0.06);
  pave(-110, -200, 110, -182, '#5B6066', 0.05);      // cross road
  for (let x = -104; x < 108; x += 10) { ground.strip(x, -191, x + 5, -191, 0.4, 0.07, '#F2E2A0'); ground.strip(x, -125, x + 5, -125, 0.4, 0.07, '#F2E2A0'); }
  for (let x = -100; x <= -20; x += 8) for (const z of [-170, -150, -230, -210]) ground.strip(x, z - 6, x, z + 6, 0.3, 0.07, '#EDEDE6');
  // field: taxiway, runway, markings, edge lights
  pave(-300, 96, 300, 114, '#8A867F', 0.04);
  for (const x of [-200, 0, 200]) pave(x - 9, 60, x + 9, 156, '#8A867F', 0.04);
  pave(-300, 155, 300, 187, '#6E6B68', 0.05);
  for (let x = -290; x < 290; x += 16) ground.strip(x, 171, x + 9, 171, 0.7, 0.08, PAL.white);
  for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) ground.strip(sx * 280 + (k - 4) * 3 * sx, 158, sx * 280 + (k - 4) * 3 * sx, 168, 1.2, 0.08, PAL.white);
  for (let x = -296; x <= 296; x += 24) for (const z of [154.5, 187.5]) { stat.cyl(x, 0, z, 0.5, 0.7, '#E8E8E0', { seg: 6 }); M.lights.push([x, 0.8, z]); stat.sph(x, 0.85, z, 0.45, 0.45, 0.45, '#FFF2C8', { emi: 1.4, tiny: true }); }
  for (let x = -296; x <= 296; x += 24) { ground.strip(x, 105, x + 12, 105, 0.35, 0.07, PAL.yellow); for (const z of [96.5, 113.5]) { stat.cyl(x + (z > 100 ? 12 : 0), 0, z, 0.25, 0.3, '#8A8F96', { seg: 5 }); stat.sph(x + (z > 100 ? 12 : 0), 0.4, z, 0.4, 0.4, 0.4, '#3A8CFF', { emi: 1.8, tiny: true }); M.blueLights.push([x + (z > 100 ? 12 : 0), 0.45, z]); } }
  // approach lights east of runway 27 (outside the fence): a bar every 12 units, two crossbars
  if (!SURV) for (let x = 306; x <= 450; x += 12) { stat.cyl(x, 0, 171, 0.3, 1.6, '#8A8F96', { seg: 5 }); for (let k = -2; k <= 2; k++) stat.sph(x, 1.7, 171 + k * 1.4, 0.45, 0.45, 0.45, '#FFF2C8', { emi: 1.8, tiny: true }); }
  if (!SURV) for (const x of [330, 390]) for (let k = -6; k <= 6; k++) stat.sph(x, 1.7, 171 + k * 1.6, 0.4, 0.4, 0.4, '#FFF2C8', { emi: 1.6, tiny: true });
  for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) stat.box(282, 0, 171 + sz * (20 + k * 2), 1.2, 0.8, 1.2, k < 2 ? '#FF4A3A' : '#F5F5F5', { emi: 1.4 });   // PAPI

  // ------------------------------------------------------------------ walls & enterable buildings
  // A wall runs along x (at z = `at`) or along z (at x = `at`), from a0 to a1, with door openings `gaps` ([centre, width]).
  function wall(B, along, at, a0, a1, o = {}) {
    const t = o.t || 1.2, h = o.h || WALL_H, c = o.col || PAL.cream, gaps = (o.gaps || []).slice().sort((p, q) => p[0] - q[0]);
    const lo = B ? B.lo : stat, hi = B ? B.hi : stat;
    const segs = []; let s = a0;
    for (const [gc, gw] of gaps) { segs.push([s, gc - gw / 2]); s = gc + gw / 2; }
    segs.push([s, a1]);
    const put = (mb, s0, s1, y0, y1, cc, e = 0) => {
      if (s1 - s0 < 0.01) return;
      if (along === 'x') rbox(mb, s0, y0, at - t / 2, s1, y1, at + t / 2, cc, { emi: e }); else rbox(mb, at - t / 2, y0, s0, at + t / 2, y1, s1, cc, { emi: e });
    };
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.01) continue;
      put(lo, s0, s1, 0, SPLIT, o.lowCol || shade(c, 0.86));
      put(hi, s0, s1, SPLIT, h, c);
      if (o.glass) {   // window band in the upper wall, slightly proud of both faces
        for (let w = s0 + 2; w + 3 <= s1 - 1; w += 5) {
          if (along === 'x') rbox(hi, w, 4.2, at - t / 2 - 0.12, w + 3.6, 8.2, at + t / 2 + 0.12, PAL.glass, { emi: 0.55 });
          else rbox(hi, at - t / 2 - 0.12, 4.2, w, at + t / 2 + 0.12, 8.2, w + 3.6, PAL.glass, { emi: 0.55 });
        }
      }
      if (along === 'x') col(s0, at - t / 2, s1, at + t / 2, h); else col(at - t / 2, s0, at + t / 2, s1, h);
    }
    for (const [gc, gw] of gaps) put(hi, gc - gw / 2, gc + gw / 2, 7, h, c);   // lintel over each opening
  }
  function building(id, x0, z0, x1, z1, o = {}) {
    const B = { id, x0, z0, x1, z1, lo: new MB(), hi: new MB() };
    M.buildings.push(B);
    M.meshes.push({ key: 'b:' + id + ':lo', mb: B.lo, cut: id, part: 'lo' }, { key: 'b:' + id + ':hi', mb: B.hi, cut: id, part: 'hi' });
    const h = o.h || WALL_H;
    rbox(B.hi, x0 - 0.8, h, z0 - 0.8, x1 + 0.8, h + 0.6, z1 + 0.8, o.roof || PAL.beige);
    rbox(B.hi, x0 + 2, h + 0.6, z0 + 2, x1 - 2, h + 0.7, z1 - 2, o.roof2 || '#B9BEC4');
    return B;
  }
  // a door: blocks movement and bullets until bought; links two zones
  function door(id, name, cost, zones, x0, z0, x1, z1, style = 'shutter') {
    if (SURV) return;   // survival is an open world: the openings stay open
    const mb = new MB(), w = Math.max(x1 - x0, z1 - z0), alongX = (x1 - x0) >= (z1 - z0);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (style === 'shutter') {   // roll-down security shutter with hazard stripes
      rbox(mb, x0, 0, z0, x1, 7, z1, '#8D959E');
      for (let y = 0.6; y < 7; y += 0.7) rbox(mb, alongX ? x0 : x0 - 0.05, y, alongX ? z0 - 0.05 : z0, alongX ? x1 : x1 + 0.05, y + 0.12, alongX ? z1 + 0.05 : z1, '#6F7780');
      for (let k = 0; k < Math.floor(w / 1.4); k++) {
        const a = -w / 2 + 0.7 + k * 1.4;
        mb.box(alongX ? cx + a : cx, 0.1, alongX ? cz : cz + a, alongX ? 0.7 : (z1 - z0) + 0.14, 0.8, alongX ? (z1 - z0) + 0.14 : 0.7, k % 2 ? '#F2C230' : '#2A2A2E');
      }
    } else if (style === 'gate') {   // chain-link gate on wheels with a red CLOSED panel
      for (let k = 0; k <= Math.ceil(w / 2.5); k++) { const a = -w / 2 + Math.min(w, k * 2.5); mb.box(alongX ? cx + a : cx, 0, alongX ? cz : cz + a, 0.25, 5.6, 0.25, '#9AA0A6'); }
      for (const y of [0.4, 2.8, 5.4]) mb.box(cx, y, cz, alongX ? w : 0.2, 0.18, alongX ? 0.2 : w, '#9AA0A6');
      for (let k = 0; k < Math.floor(w / 0.8); k++) { const a = -w / 2 + 0.4 + k * 0.8; mb.box(alongX ? cx + a : cx, 0.4, alongX ? cz : cz + a, 0.05, 5, 0.05, '#7C8288'); }
      mb.box(cx, 2.2, cz, alongX ? 3.2 : 0.3, 1.2, alongX ? 0.3 : 3.2, PAL.red, { emi: 0.3 });
    } else {   // jersey barriers + a striped boom
      for (let k = 0; k < Math.floor(w / 3.2); k++) { const a = -w / 2 + 1.6 + k * 3.2; mb.box(alongX ? cx + a : cx, 0, alongX ? cz : cz + a, alongX ? 3.0 : 1.8, 2.4, alongX ? 1.8 : 3.0, k % 2 ? '#D8D2C6' : '#E8E2D6'); }
      for (let k = 0; k < Math.floor(w / 1.6); k++) { const a = -w / 2 + 0.8 + k * 1.6; mb.box(alongX ? cx + a : cx, 3.3, alongX ? cz : cz + a, alongX ? 1.6 : 0.4, 0.5, alongX ? 0.4 : 1.6, k % 2 ? PAL.red : PAL.white, { emi: 0.25 }); }
      for (const s of [-1, 1]) mb.box(alongX ? cx + s * w / 2 : cx, 0, alongX ? cz : cz + s * w / 2, 0.5, 3.8, 0.5, '#3A3D42');
    }
    const c = col(x0, z0, x1, z1, 7.2, { door: id });
    M.doors.push({ id, name, cost, zones, x0, z0, x1, z1, cx, cz, mb, col: c, open: false, t: 0, alongX });
  }
  // decorative plus solid: a box that is also a collider
  const solid = (mb, x0, z0, x1, z1, h, c, o = {}) => { rbox(mb, x0, 0, z0, x1, h, z1, c, o); return col(x0, z0, x1, z1, h, { shoot: o.shoot }); };

  // ---------------- Terminal Hall: x -110..110, z -110..-60
  const T = building('terminal', -110, -110, 110, -60, { roof: '#D8D2C6' });
  wall(T, 'x', -60, -110, 110, { gaps: [[0, 9], [-95, 8], [95, 8]], glass: true });    // south (apron side)
  wall(T, 'x', -110, -110, 110, { gaps: [[0, 10]], glass: true });                       // north (landside)
  wall(T, 'z', -110, -110, -60, { glass: true }); wall(T, 'z', 110, -110, -60, { glass: true });
  T.hi.arch(0, WALL_H + 0.6, -85, 80, 8, 44, PAL.steel, { });                            // the arched hall roof
  T.hi.arch(0, WALL_H + 0.6, -62.6, 74, 7.4, 0.4, PAL.glass, { emi: 0.4 });
  // security checkpoint lanes (x-ray belts + walk-through arches) across the middle
  for (const x of [-28, -12, 12, 28]) {
    solid(T.lo, x - 2, -88, x + 2, -76, 2.2, '#5B6670'); T.lo.box(x, 2.2, -82, 4.2, 0.2, 12.2, '#3A3F46');
    T.lo.box(x - 4.5, 0, -79, 0.4, 5, 0.4, '#C9CED4'); T.lo.box(x - 1.3, 0, -79, 0.4, 5, 0.4, '#C9CED4'); T.lo.box(x - 2.9, 4.8, -79, 3.6, 0.5, 0.6, '#C9CED4');
  }
  for (const x of [-40, 40]) T.lo.box(x, 0, -82, 0.25, 1.8, 12, '#B53A33', {});
  // ticket counters along the north wall (east half) and rows of gate seats
  solid(T.lo, 40, -104, 100, -100, 2.4, '#3E6FB8'); T.lo.box(70, 2.4, -102, 60.4, 0.25, 4.4, PAL.white);
  for (let x = 44; x < 100; x += 8) T.lo.box(x, 2.65, -101.2, 2.4, 1.0, 0.25, '#2B3036', { emi: 0.3 });
  for (const z of [-90, -78]) for (const x0 of [45, 75]) { solid(T.lo, x0, z - 1, x0 + 22, z + 1, 1.3, '#2F3B52'); T.lo.box(x0 + 11, 1.3, z - 0.9, 22, 1.2, 0.3, '#2F3B52'); }
  for (const [x, z] of [[-60, -96], [-60, -72], [60, -68], [-90, -70]]) { T.lo.cyl(x, 0, z, 2.2, WALL_H, '#E4DED3', { seg: 10 }); col(x - 1.1, z - 1.1, x + 1.1, z + 1.1, WALL_H); }
  // MFZ build 1b: a food court (west), a baggage carousel and departure boards (middle), queue stanchions, vending,
  // planters, bins and abandoned luggage everywhere
  const bag = (mb, x, z, c, r = 0, y = 0) => { if (y) { mb.box(x, y, z, 1.1, 0.6, 1.5, c, { ry: r }); mb.box(x, y + 0.6, z, 0.5, 0.12, 0.2, '#2A2A2E', { ry: r }); return; } mb.box(x, 0, z, 1.1, 1.5, 0.6, c, { ry: r }); mb.box(x, 1.5, z, 0.5, 0.2, 0.12, '#2A2A2E', { ry: r }); for (const s of [-0.4, 0.4]) mb.cyl(x + Math.cos(r) * s, 0, z - Math.sin(r) * s, 0.18, 0.14, '#1A1A1A', { seg: 6 }); };
  const planter = (mb, x, z) => { mb.cyl(x, 0, z, 2.2, 1.1, '#6E6A64', { seg: 10 }); mb.sph(x, 1.9, z, 2.4, 2.0, 2.4, '#4E7A34', { lo: true }); mb.sph(x + 0.5, 2.6, z - 0.3, 1.4, 1.4, 1.4, '#5E8C3E', { lo: true }); col(x - 1.1, z - 1.1, x + 1.1, z + 1.1, 1.2, { shoot: false }); };
  const bin = (mb, x, z) => { mb.cyl(x, 0, z, 0.9, 1.4, '#3A3F46', { seg: 8 }); mb.cyl(x, 1.4, z, 1.0, 0.12, '#2A2D33', { seg: 8 }); };
  // food court: three stalls along the north wall, tables and chairs (some knocked over)
  for (const [x0, name, c] of [[-75, 'BURGERS', '#C9473B'], [-62, 'COFFEE', '#7A5534'], [-49, 'PIZZA', '#E0A030']]) {
    solid(T.lo, x0 - 5, -109.4, x0 + 5, -106, 2.4, '#D8D0C2'); T.lo.box(x0, 2.4, -107.7, 10.2, 0.2, 3.6, '#5A5048');
    T.lo.box(x0, 1.0, -105.9, 9, 1.0, 0.06, c, { emi: 0.25 });
    for (let k = 0; k < 3; k++) T.lo.box(x0 - 3 + k * 3, 2.6, -108.6, 1.2, 0.6, 0.8, k % 2 ? '#B9BEC4' : '#8A9096');   // coffee machines / registers
    M.signs.push({ text: name, x: x0, y: 1.05, z: -105.85, w: 6, h: 0.9, face: 1, bg: c, fg: '#FFFFFF' });
  }
  for (const [x, z, tip] of [[-72, -98, 0], [-62, -100, 1], [-50, -98, 0], [-70, -88, 0], [-50, -88, 1], [-74, -78, 0], [-48, -78, 0]]) {
    T.lo.cyl(x, 0, z, 0.4, 2.2, '#8A9096', { seg: 6 }); T.lo.cyl(x, 2.2, z, 3.2, 0.14, '#EDE8DE', { seg: 12 }); col(x - 1.5, z - 1.5, x + 1.5, z + 1.5, 2.3);
    for (let a = 0; a < 4; a++) { const ca = Math.cos(a * Math.PI / 2 + 0.4), sa = Math.sin(a * Math.PI / 2 + 0.4), cx = x + ca * 2.4, cz = z + sa * 2.4;
      if (tip && a === 1) { T.lo.box(cx, 0, cz, 1.0, 0.18, 1.0, '#C9473B', { ry: a, rz: 1.4 }); continue; }
      T.lo.box(cx, 0, cz, 0.12, 1.1, 0.12, '#2A2D33'); T.lo.box(cx, 1.1, cz, 1.0, 0.14, 1.0, '#C9473B', { ry: -a * Math.PI / 2 }); T.lo.box(cx + ca * 0.45, 1.2, cz + sa * 0.45, 1.0, 1.0, 0.12, '#C9473B', { ry: Math.PI / 2 - a * Math.PI / 2 - 0.4 }); }
    T.lo.box(x + 0.4, 2.36, z - 0.3, 0.5, 0.3, 0.5, '#E8E2D2'); T.lo.cyl(x - 0.5, 2.36, z + 0.4, 0.4, 0.5, '#F5F2EA', { seg: 6 });
  }
  M.signs.push({ text: 'FOOD COURT', x: -62, y: 1.0, z: -70.3, w: 9, h: 1.3, face: 1, bg: '#7A2A22', fg: '#FFE9C7' });
  T.lo.box(-66, 0, -70.4, 0.3, 1.0, 0.3, '#8A9096'); T.lo.box(-58, 0, -70.4, 0.3, 1.0, 0.3, '#8A9096');
  // baggage carousel between the checkpoint and the north doors
  solid(T.lo, 12, -104, 34, -96, 1.2, '#5B6066'); T.lo.box(23, 1.2, -100, 22.4, 0.12, 8.4, '#2A2D33');
  for (let k = 0; k < 9; k++) bag(T.lo, 14 + k * 2.4, k % 2 ? -97.6 : -102.4, ['#3E6FB8', '#2A2D33', '#C9473B', '#4C8A5A', '#E0B23A', '#7C55C9'][k % 6], k * 0.4, 1.32);
  // departure boards (glowing screens on stands), check-in queue stanchions, vending machines, planters, bins, luggage
  for (const [x, z] of [[-14, -104], [44, -94]]) { T.lo.box(x, 0, z, 0.5, 3.0, 0.5, '#3A3D42'); T.lo.box(x, 3.0, z, 7, 3.4, 0.5, '#1A1D22'); for (let r = 0; r < 6; r++) T.lo.box(x, 3.3 + r * 0.5, z + 0.27, 6.4, 0.32, 0.04, r % 2 ? '#F2C230' : '#E8E8DE', { emi: 1.1 }); col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 6.4); }
  M.signs.push({ text: 'DEPARTURES', x: -14, y: 6.45, z: -103.72, w: 7, h: 0.6, face: 1, bg: '#1A1D22', fg: '#F2C230' });
  for (let x = 44; x <= 96; x += 4) { T.lo.cyl(x, 0, -96, 0.35, 2.0, '#B9BEC4', { seg: 6 }); if (x < 96) T.lo.box(x + 2, 1.7, -96, 3.8, 0.1, 0.1, '#B53A33'); }
  for (const z of [-92, -86, -80]) { solid(T.lo, 106.5, z - 1.4, 109.4, z + 1.4, 4.8, z === -86 ? '#2F6FD0' : '#C9473B'); T.lo.box(106.4, 1.4, z, 0.1, 2.6, 2.0, '#9CC8E8', { emi: 0.6 }); }
  for (const [x, z] of [[-35, -64], [35, -64], [-75, -64], [100, -72], [-40, -104], [0, -86]]) planter(T.lo, x, z);
  for (const [x, z] of [[-20, -70], [20, -70], [-80, -82], [80, -70], [55, -84], [-45, -92]]) bin(T.lo, x, z);
  for (const [x, z, c, r] of [[-8, -72, '#3E6FB8', 0.3], [-6.5, -73, '#2A2D33', 1.2], [52, -72, '#C9473B', 0.8], [70, -86, '#4C8A5A', 2], [-30, -96, '#E0B23A', 0.5], [86, -84, '#2A2D33', 1.6], [-84, -102, '#7C55C9', 0.2]]) bag(T.lo, x, z, c, r);
  // the gun store: Skyport Outfitters (west end): counter, gun racks on the back wall, a red neon sign
  solid(T.lo, -104, -96, -78, -93, 2.4, '#6B4A33'); T.lo.box(-91, 2.4, -94.5, 26.4, 0.3, 3.4, '#3A2A1E');
  for (let x = -102; x < -80; x += 4.4) { T.lo.box(x, 2.0, -108.6, 3.6, 5.2, 0.5, '#4A3A2E'); for (const y of [3, 4.6, 6.2]) T.lo.box(x, y, -108.2, 3.0, 0.3, 0.5, '#2B2B2E'); }
  T.lo.box(-91, 8.2, -109.1, 18, 1.6, 0.3, '#2A1414'); T.lo.box(-91, 8.45, -108.85, 16, 1.1, 0.12, '#FF3B2E', { emi: 1.6 });
  if (!SURV) M.stores.push({ id: 'skyport', name: 'Skyport Outfitters', x: -91, z: -88, r: 7, zone: 'terminal' });
  M.signs.push({ text: 'SKYPORT OUTFITTERS', x: -91, y: 0.6, z: -92.75, w: 16, h: 1.4, face: 1, bg: '#1A0D0D', fg: '#FF5A45' });
  T.lo.box(0, 0, -70.4, 0.3, 1.2, 0.3, '#8A8F96'); T.lo.box(-5, 0, -70.4, 0.3, 1.2, 0.3, '#8A8F96'); T.lo.box(5, 0, -70.4, 0.3, 1.2, 0.3, '#8A8F96');
  M.signs.push({ text: 'SECURITY CHECKPOINT', x: 0, y: 1.2, z: -70.2, w: 12, h: 1.6, face: 1, bg: '#203048', fg: '#FFFFFF' });

  // ---------------- Concourse A (west) x -110..-80, z -60..50   and Concourse B (east) x 80..110
  for (const [id, sx] of [['wcon', -1], ['econ', 1]]) {
    const xo = sx * 110, xi = sx * 80;
    const C = building(id, Math.min(xo, xi), -60, Math.max(xo, xi), 50, { roof: '#D8D2C6' });
    wall(C, 'z', xi, -60, 50, { gaps: [[-20, 8]], glass: true });       // apron side
    wall(C, 'z', xo, -60, 50, { gaps: [[0, 8]], glass: true });         // outside (hangars / tower)
    wall(C, 'x', 50, Math.min(xo, xi), Math.max(xo, xi), { glass: true });
    // gate podiums + seat rows
    for (const z of [-40, 10]) {
      solid(C.lo, sx * 88 - 2, z - 1.5, sx * 88 + 2, z + 1.5, 2.2, '#2F3B52'); C.lo.box(sx * 88, 2.2, z, 4.4, 0.6, 3.4, '#5A6C86', { emi: 0.3 });
      for (const dz of [8, 14]) { solid(C.lo, sx * 99 - 7, z + dz - 0.8, sx * 99 + 7, z + dz + 0.8, 1.3, '#3B4A5E'); C.lo.box(sx * 99, 1.3, z + dz + 0.7, 14, 1.2, 0.3, '#3B4A5E'); }
    }
    // MFZ build 1b: gate screens, a coffee kiosk, more seating, charging posts, carpet, plants, bins, luggage
    for (const z of [-40, 10]) { const gx = sx * 84.5; C.lo.box(gx, 0, z + 3, 0.3, 2.6, 0.3, '#3A3D42'); C.lo.box(gx, 2.6, z + 3, 0.4, 1.4, 2.6, '#1A1D22'); C.lo.box(gx + sx * 0.22, 2.75, z + 3, 0.04, 1.1, 2.3, '#3D8CD9', { emi: 1.0 }); }
    solid(C.lo, Math.min(sx * 92, sx * 100), 34, Math.max(sx * 92, sx * 100), 38, 2.3, '#6B4A33'); C.lo.box(sx * 96, 2.3, 36, 8.4, 0.2, 4.4, '#3A2A1E');
    C.lo.box(sx * 96, 2.5, 36, 1.0, 1.0, 0.8, '#B9BEC4'); C.lo.box(sx * 94, 2.5, 36, 0.6, 0.4, 0.6, '#F5F2EA'); C.lo.box(sx * 96, 0.6, 38.05, 7, 1.0, 0.06, '#2F5A3A', { emi: 0.3 });
    for (const z of [-50, -9]) { solid(C.lo, Math.min(sx * 92, sx * 106), z - 0.8, Math.max(sx * 92, sx * 106), z + 0.8, 1.3, '#3B4A5E'); C.lo.box(sx * 99, 1.3, z - 0.7, 14, 1.2, 0.3, '#3B4A5E'); }
    for (const z of [-14, 30]) { C.lo.box(sx * 100, 0, z, 0.8, 2.6, 0.8, '#8A9096'); for (let k = 0; k < 4; k++) C.lo.box(sx * 100 + (k % 2 - 0.5) * 0.84, 1.6 + Math.floor(k / 2) * 0.5, z, 0.02, 0.25, 0.4, '#2DE36A', { emi: 1 }); col(sx * 100 - 0.5, z - 0.5, sx * 100 + 0.5, z + 0.5, 2.6); }
    C.lo.flat([[sx * 81, -58], [sx * 109, -58], [sx * 109, 48], [sx * 81, 48]], 0.06, '#3B4A6A');
    for (let z = -55; z < 48; z += 9) C.lo.strip(sx * 81, z, sx * 109, z, 0.4, 0.065, '#4A5A7A');
    for (const z of [-56, 46]) { C.lo.cyl(sx * 84, 0, z, 2.0, 1.0, '#6E6A64', { seg: 10 }); C.lo.sph(sx * 84, 1.7, z, 2.2, 1.9, 2.2, '#4E7A34', { lo: true }); }
    for (const [z, c, r] of [[-30, '#C9473B', 0.4], [-5, '#2A2D33', 1.1], [20, '#3E6FB8', 2.2], [27, '#E0B23A', 0.1]]) bag(C.lo, sx * 92, z, c, r);
    C.lo.cyl(sx * 82, 0, -6, 0.9, 1.4, '#3A3F46', { seg: 8 }); C.lo.cyl(sx * 82, 0, 42, 0.9, 1.4, '#3A3F46', { seg: 8 });
    M.signs.push({ text: sx < 0 ? 'CONCOURSE A' : 'CONCOURSE B', x: (xo + xi) / 2, y: 1.0, z: 50.75, w: 14, h: 1.6, face: 1, bg: '#203048', fg: '#F2C230' });
    // jet bridges sticking out of the outside wall (decor, they sit above head height)
    for (const z of [-40, 10]) { const x0 = xo, x1 = xo + sx * 26; rbox(stat, Math.min(x0, x1), 5.2, z - 2.2, Math.max(x0, x1), 9, z + 2.2, '#B6C2CE'); rbox(stat, Math.min(x0, x1), 9, z - 2.4, Math.max(x0, x1), 9.4, z + 2.4, PAL.blue); stat.cyl(xo + sx * 24, 0, z, 1.0, 5.2, PAL.dark, { seg: 8 }); col(xo + sx * 23.4, z - 0.6, xo + sx * 24.6, z + 0.6, 5.2); }
  }

  // ---------------- doors (cost in points)
  door('d_term', 'Terminal Hall', 750, ['apron', 'terminal'], -4.5, -60.8, 4.5, -59.2, 'shutter');
  door('d_wcon', 'Concourse A', 1000, ['apron', 'wcon'], -80.8, -24, -79.2, -16, 'shutter');
  door('d_econ', 'Concourse B', 1000, ['apron', 'econ'], 79.2, -24, 80.8, -16, 'shutter');
  door('d_ramp', 'Taxiway & Runway', 1500, ['apron', 'field'], -9, 19.2, 9, 20.8, 'barrier');
  door('d_land', 'Landside & Parking', 1250, ['terminal', 'landside'], -5, -110.8, 5, -109.2, 'shutter');
  door('d_twc', 'Concourse A', 750, ['terminal', 'wcon'], -99, -60.8, -91, -59.2, 'shutter');
  door('d_tec', 'Concourse B', 750, ['terminal', 'econ'], 91, -60.8, 99, -59.2, 'shutter');
  door('d_whang', 'Hangar Row & FBO', 1500, ['wcon', 'hangars'], -110.8, -4, -109.2, 4, 'shutter');
  door('d_etow', 'Tower & Fuel Farm', 1500, ['econ', 'tower'], 109.2, -4, 110.8, 4, 'shutter');
  door('d_hfld', 'Taxiway & Runway', 1000, ['hangars', 'field'], -210, 69.4, -196, 70.6, 'gate');
  door('d_tfld', 'Taxiway & Runway', 1000, ['tower', 'field'], 196, 69.4, 210, 70.6, 'gate');
  door('d_hland', 'Landside & Parking', 1250, ['hangars', 'landside'], -110.6, -142, -109.4, -128, 'gate');
  door('d_tland', 'Landside & Parking', 1250, ['tower', 'landside'], 109.4, -142, 110.6, -128, 'gate');

  // ---------------- fences (chain link: stop walkers, not bullets)
  function fence(along, at, a0, a1, gaps = []) {
    const segs = []; let s = a0;
    for (const [gc, gw] of gaps.slice().sort((p, q) => p[0] - q[0])) { segs.push([s, gc - gw / 2]); s = gc + gw / 2; }
    segs.push([s, a1]);
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.1) continue;
      const L = s1 - s0, mid = (s0 + s1) / 2;
      for (let k = 0; k <= Math.ceil(L / 6); k++) { const a = s0 + Math.min(L, k * 6); if (along === 'x') stat.box(a, 0, at, 0.3, 5.6, 0.3, '#8A9096'); else stat.box(at, 0, a, 0.3, 5.6, 0.3, '#8A9096'); }
      for (const y of [0.3, 2.8, 5.3]) { if (along === 'x') stat.box(mid, y, at, L, 0.14, 0.14, '#9AA0A6'); else stat.box(at, y, mid, 0.14, 0.14, L, '#9AA0A6'); }
      for (let a = s0 + 0.6; a < s1; a += 1.2) { if (along === 'x') stat.box(a, 0.3, at, 0.05, 5, 0.05, '#6F767C'); else stat.box(at, 0.3, a, 0.05, 5, 0.05, '#6F767C'); }
      for (const y of [1.5, 4]) { if (along === 'x') stat.box(mid, y, at, L, 0.04, 0.04, '#6F767C'); else stat.box(at, y, mid, 0.04, 0.04, L, '#6F767C'); }
      if (along === 'x') col(s0, at - 0.4, s1, at + 0.4, 5.6, { shoot: false }); else col(at - 0.4, s0, at + 0.4, s1, 5.6, { shoot: false });
    }
  }
  const B = M.bounds;
  fence('x', B.z0, B.x0, B.x1); fence('x', B.z1, B.x0, B.x1); fence('z', B.x0, B.z0, B.z1); fence('z', B.x1, B.z0, B.z1);
  fence('x', 20, -80, 80, [[0, 18]]);                        // apron / field (the barrier door fills the gap)
  fence('x', 70, -300, -110, [[-203, 14]]); fence('x', 70, 110, 300, [[203, 14]]);
  fence('z', -110, 50, 70); fence('z', 110, 50, 70);        // hangar / tower ramps meet the field behind the concourse tails
  fence('x', -160, -300, -110); fence('x', -160, 110, 300);
  fence('z', -110, -260, -110, [[-135, 14]]); fence('z', 110, -260, -110, [[-135, 14]]);

  // ---------------- apron (start): two parked jets as cover, baggage train, ULD containers, wall-buys
  const prop = (fn, x, z, yaw, s, rects, o = {}) => { place(stat, fn, x, z, yaw, s); for (const r of rects) { const [a, b, c, d, h] = r; const R = rotRect(x, z, yaw, a * s, b * s, c * s, d * s); col(R[0], R[1], R[2], R[3], (h || 3) * s, { shoot: o.shoot !== undefined ? o.shoot : (h || 3) * s > 2.4 }); } };
  // build 3d: collision boxes fitted to the new plane models (fuselage, wing, tailplane, engines), in model units
  const jetRects = [[-1.5, -14.6, 1.5, 12.3, 4.4], [-12.9, -5.4, 12.9, 2.1, 2.4], [-4.6, -14.2, 4.6, -10.2, 3.5], [-5.4, -2.2, -3.8, 1.7, 1.6], [3.8, -2.2, 5.4, 1.7, 1.6]];
  const gaRects = [[-0.8, -4.6, 0.8, 3.5, 2.4], [-5.5, -0.3, 5.5, 1.3, 2.4], [-1.9, -4.6, 1.9, -3.5, 2]];
  const bizRects = [[-1.0, -7.6, 1.0, 6.6, 2.3], [-6.8, -2.0, 6.8, 0.9, 1.8], [-1.8, -4.6, 1.8, -2.1, 2.1], [-2.4, -7.6, 2.4, -6.4, 4.8]];
  const regRects = [[-1.0, -9.3, 1.0, 8.3, 3.0], [-9.0, -0.7, 9.0, 1.1, 3.4], [-2.5, -8.0, 2.5, -6.6, 4.9], [-3.95, -1.3, -1.35, 2.6, 3.6], [1.35, -1.3, 3.95, 2.6, 3.6]];
  prop(planeMesh('jet', '#C9473B'), -45, -22, Math.PI, 1.55, jetRects);
  // the story airliner (Meadowfield Air) parked at the east apron gate; drawn by the view, collides here
  M.myPlane = { x: 45, z: -22, yaw: Math.PI, state: { front: 0, rear: 0, slide: 0 } };
  for (const [a, b, c, d, h, sh] of AIR_COLLIDERS) { const R = rotRect(45, -22, Math.PI, a, b, c, d); col(R[0], R[1], R[2], R[3], h, { shoot: sh }); }
  prop(vehicleMesh('bag'), -8, -36, 0.0, 2, [[-0.95, -4.3, 0.95, 3.2, 1.9]]);
  prop(vehicleMesh('tug'), 8, -30, Math.PI / 2, 2, [[-1.3, -2.1, 1.3, 2.4, 1.6]]);
  prop(vehicleMesh('fuel'), 84, 10, Math.PI, 2, [[-1.2, -3.4, 1.2, 3.1, 2.5]]);
  for (const [x, z] of [[-4, -8], [-4, -13], [12, -12], [-66, -40], [70, -44]]) { const u = new MB(); u.box(0, 0.3, 0, 2.2, 0.35, 2.6, '#55595F'); u.box(0.25, 0.65, 0, 1.6, 1.7, 2.3, '#C8CDD2'); u.wedge(-0.75, 0.65, 0, 0.5, 1.2, 2.3, '#C8CDD2'); u.box(0.25, 1.2, 1.16, 1.4, 0.8, 0.04, '#E8731C'); prop(u, x, z, 0, 2.2, [[-1.1, -1.3, 1.1, 1.3, 2.35]]); }
  for (const [x, z] of [[-62, 8], [-22, 10], [26, 10], [62, -56]]) { stat.cone(x, 0, z, 1.6, 2.4, PAL.orange, { seg: 8 }); stat.cyl(x, 1.0, z, 1.25, 0.35, PAL.white, { seg: 8 }); }
  // ---------------- wall-buys (chalk outline + the gun on a board)
  const wallbuy = (wpn, x, z, face, zoneId) => { if (!SURV) M.wallbuys.push({ wpn, x, z, face, zone: zoneId }); };
  wallbuy('pistol', 25, -59.2, 1, 'apron');
  wallbuy('smg', -25, -59.2, 1, 'apron');
  wallbuy('shotgun', -109.2, -35, 0, 'wcon');      // inside Concourse A on its outer wall (faces +x)
  wallbuy('rifle', 109.2, 30, 2, 'econ');          // inside Concourse B (faces -x)
  wallbuy('shotgun', 40, -110.8, 3, 'landside');   // on the terminal's landside wall (faces -z)

  // ---------------- Hangar Row & FBO (west)
  function hangarBay(id, x0, z0, x1, z1, openSide) {   // a big hangar you can walk into: 3 walls + a roof, open toward the ramp
    const H = building(id, x0, z0, x1, z1, { h: 13, roof: '#8FA3B5', roof2: '#7F93A5' });
    const c = '#B7C4CF';
    wall(H, 'x', z0, x0, x1, { h: 13, col: c, glass: true }); wall(H, 'x', z1, x0, x1, { h: 13, col: c, glass: true });
    wall(H, 'z', openSide > 0 ? x0 : x1, z0, z1, { h: 13, col: c, glass: true });
    // the open front: door panels slid to the sides + a header
    const xf = openSide > 0 ? x1 : x0;
    rbox(H.hi, xf - 0.6, 10.5, z0, xf + 0.6, 13, z1, '#8FA3B5'); rbox(H.hi, xf - 0.7, 11, z0 + 6, xf + 0.7, 12.5, z1 - 6, PAL.blue);
    for (const z of [z0 + 1, z1 - 4]) solid(H.lo, xf - 2.2 * openSide - 0.6, z, xf - 2.2 * openSide + 0.6, z + 3, 10.5, '#CBD3DB');
    return H;
  }
  hangarBay('hangar1', -290, -150, -230, -100, 1);
  hangarBay('hangar2', -290, -80, -230, -30, 1);
  // planes and kit inside the hangars
  prop(planeMesh('ga', '#3E6FB8'), -258, -125, Math.PI / 2, 2.0, gaRects);
  prop(planeMesh('biz', '#2E4F86'), -260, -55, Math.PI / 2, 1.6, bizRects);
  for (const [x, z] of [[-284, -142], [-284, -108], [-284, -72], [-284, -38]]) solid(stat, x - 2, z - 3, x + 2, z + 3, 3.2, '#C9473B');   // tool chests
  wallbuy('dmr', -289.2, -55, 0, 'hangars');
  // the FBO with the Pilot Shop (second gun store), enterable
  const F = building('fbo', -205, -150, -160, -122, { roof: PAL.white, roof2: '#D9DDE2' });
  wall(F, 'x', -122, -205, -160, { gaps: [[-182.5, 8]], col: '#ECEFF2', glass: true });
  wall(F, 'x', -150, -205, -160, { col: '#ECEFF2', glass: true });
  wall(F, 'z', -205, -150, -122, { col: PAL.navy, glass: true }); wall(F, 'z', -160, -150, -122, { col: PAL.navy, glass: true });
  solid(F.lo, -200, -146, -180, -143, 2.4, '#C9A54A'); F.lo.box(-190, 2.4, -144.5, 20.4, 0.3, 3.4, '#2B2F36');
  for (let x = -198; x < -182; x += 4) { F.lo.box(x, 2, -149, 3.4, 5, 0.5, '#4A3A2E'); for (const y of [3, 4.6]) F.lo.box(x, y, -148.6, 2.8, 0.3, 0.5, '#2B2B2E'); }
  for (const x of [-172, -166]) { solid(F.lo, x - 2, -138, x + 2, -134, 1.4, '#7A5534'); }
  if (!SURV) M.stores.push({ id: 'pilotshop', name: 'Pilot Shop', x: -190, z: -139, r: 6, zone: 'hangars' });
  M.signs.push({ text: 'PILOT SHOP', x: -190, y: 0.6, z: -142.75, w: 12, h: 1.4, face: 1, bg: '#1E2B45', fg: '#E8D08A' });
  // fuel farm (solid), parked aircraft on the hangar ramp
  prop(buildingMesh('fuelfarm'), -262, 30, 0, 2.3, [[-8, -5, 8, 5, 3]]);
  prop(planeMesh('jet', '#4C8A5A'), -158, -40, Math.PI / 2, 1.55, jetRects);
  prop(planeMesh('regional', '#E0A030'), -158, 18, Math.PI / 2, 1.6, regRects);
  prop(planeMesh('ga', '#D2493F'), -200, -90, 0, 2.0, gaRects);
  prop(planeMesh('ga', '#7C55C9'), -175, -95, 0.0, 2.0, gaRects);
  prop(vehicleMesh('fuel'), -215, 0, 0, 2, [[-1.2, -3.4, 1.2, 3.1, 2.5]]);
  prop(vehicleMesh('ops'), -140, 52, Math.PI / 2, 2, [[-1.1, -2.5, 1.1, 2.5, 2]]);

  // ---------------- Tower & Fuel Farm (east)
  prop(buildingMesh('tower'), 205, -105, 0, 2.2, [[-4, -4, 4, 4, 12]]);
  prop(buildingMesh('firestation'), 262, -40, -Math.PI / 2, 2.3, [[-8, -6, 8, 5.5, 6]]);
  prop(buildingMesh('fuelfarm'), 155, -132, 0, 2.3, [[-8, -5, 8, 5, 3]]);
  prop(buildingMesh('cargo'), 232, 28, Math.PI, 1.5, [[-15, -10, 15, 10, 8]]);
  prop(vehicleMesh('fire'), 225, -50, 0, 2, [[-1.3, -3.5, 1.3, 3.6, 3]]);
  prop(vehicleMesh('fuel'), 150, -60, Math.PI / 2, 2, [[-1.2, -3.4, 1.2, 3.1, 2.5]]);
  prop(vehicleMesh('fuel'), 175, -20, 0.0, 2, [[-1.2, -3.4, 1.2, 3.1, 2.5]]);
  prop(planeMesh('cargoR', '#E8731C'), 160, 30, -Math.PI / 2, 1.6, [[-1.4, -10.3, 1.4, 8.5, 3.4], [-9.4, -0.4, 9.4, 2, 3.6], [-3.4, -9.8, 3.4, -8.2, 3.6], [-5.4, -0.4, -2.4, 4.3, 3.6], [2.4, -0.4, 5.4, 4.3, 3.6]]);
  // ops bunker with the LMG wall-buy
  solid(stat, 136, -88, 156, -76, 6, '#9AA3AD'); rbox(stat, 135.5, 6, -88.5, 156.5, 6.6, -75.5, '#7F8A95');
  wallbuy('lmg', 146, -75.8, 1, 'tower');
  M.signs.push({ text: 'ARFF / OPS', x: 146, y: 4.7, z: -75.85, w: 8, h: 1.1, face: 1, bg: '#B53A33', fg: '#FFFFFF' });

  // ---------------- Landside & Parking (north)
  prop(buildingMesh('garage'), 60, -215, 0, 2.0, [[-10, -11, 10, 11, 12]]);
  // a parked car: body, glasshouse, roof, wheels with hubs, bumpers, head- and taillights, mirrors, door seams
  const car = (x, z, yaw, c, kind = 0) => {
    const m = carMesh(c, kind);
    prop(m, x, z, yaw, 2.1, [[-1, -2.1, 1, 2.1, 1.9]]);
    if (SURV && (M._cars = (M._cars || 0) + 1) % 3 === 0) cont('car', x + Math.cos(yaw) * 2.6, z - Math.sin(yaw) * 2.6);
  };
  const paints = ['#C9473B', '#3E6FB8', '#E8E2D2', '#4C8A5A', '#E0B23A', '#59606B', '#F5F2EA', '#2F3B52'];
  let k = 0;
  for (let x = -96; x <= -24; x += 8) for (const z of [-170, -150, -230, -210]) { if ((x * 7 + z * 3 + k) % 5 === 0) { k++; continue; } car(x + 4, z, (k % 2) * Math.PI, paints[k % paints.length], [0, 1, 3, 0, 2, 1][k % 6]); k++; }
  car(-40, -125, Math.PI / 2, '#E0B23A'); car(30, -128, Math.PI / 2 + 0.1, '#F5F2EA'); car(70, -192, -Math.PI / 2, '#3E6FB8'); car(-80, -190, Math.PI / 2, '#C9473B');
  M.signs.push({ text: 'P  PARKING', x: 60, y: 6.4, z: -192.6, w: 12, h: 1.6, face: 1, bg: '#2F6FD0', fg: '#FFFFFF' });
  M.signs.push({ text: 'MEADOWFIELD TERMINAL', x: -55, y: 1.0, z: -59.25, w: 18, h: 1.8, face: 1, bg: '#2C5F9E', fg: '#FFFFFF' });

  // ---------------- Taxiway & Runway (south): a crashed airliner burning on the runway, debris, an ARFF shed
  const crash = new MB(); xformInto(crash, planeMesh('jet', '#B53A33'), trs(0, 0, 0, 0, 0.0, 0.16, 1, 1, 1));
  prop(crash, -150, 216, 0.35 + Math.PI / 2, 1.55, []);
  { const R = rotRect(-150, 216, Math.PI / 2, -1.9 * 1.55, -14 * 1.55, 1.9 * 1.55, 12 * 1.55); col(R[0] - 2, R[1] - 4, R[2] + 2, R[3] + 4, 6); }   // fuselage (rough), in the grass south of the runway
  col(-164, 204, -136, 228, 1.8, { shoot: false });   // wing debris you can't walk through
  M.fires.push([-168, 2, 218], [-134, 3, 210], [-150, 5, 224]);
  for (const [x, z, s] of [[-40, 132, 1], [64, 212, 1.3], [-70, 196, 0.8], [175, 140, 1], [-130, 120, 1.1], [150, 148, 0.9]]) solid(stat, x - 3 * s, z - 2 * s, x + 3 * s, z + 2 * s, 2.2 * s, '#6E6B68');
  solid(stat, -6, 74, 6, 84, 6, '#B9473C'); rbox(stat, -6.5, 6, 73.5, 6.5, 6.5, 84.5, PAL.cream);
  wallbuy('rifle', 0, 84.2, 1, 'field');
  // (build 3d: the first container used to sit inside the crashed jet's wing; it now lies clear of the wreck)
  for (const [x, z] of [[-122, 205], [150, 215], [-240, 130], [250, 120]]) { const u = new MB(); u.box(0, 0.3, 0, 2.2, 0.35, 2.6, '#55595F'); u.box(0.25, 0.65, 0, 1.6, 1.7, 2.3, '#C8CDD2'); prop(u, x, z, 0.4, 2.2, [[-1.1, -1.3, 1.1, 1.3, 2.35]]); }
  prop(vehicleMesh('plow'), -100, 140, Math.PI / 2, 2, [[-2.3, -2, 2.3, 3.9, 2.5]]);
  prop(vehicleMesh('follow'), -112, 96, 0.3, 2, [[-1, -2.2, 1, 2.2, 2]]);

  // ---------------- trees outside the fence (and the tree line south of the runway)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W2 = (B.x1 - B.x0) / 2 + 40, D2 = (B.z1 - B.z0) / 2 + 40, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
  for (let i = 0; i < (SURV ? 520 : 260); i++) {
    const side = i % 4; let x, z;
    if (side === 0) { x = cx - W2 + rnd() * W2 * 2; z = B.z1 + 8 + rnd() * 70; }
    else if (side === 1) { x = cx - W2 + rnd() * W2 * 2; z = B.z0 - 8 - rnd() * 70; }
    else if (side === 2) { x = B.x0 - 8 - rnd() * 70; z = cz - D2 + rnd() * D2 * 2; }
    else { x = B.x1 + 8 + rnd() * 70; z = cz - D2 + rnd() * D2 * 2; }
    tree(trees, x, z, 1.8 + rnd() * 1.4, rnd() < 0.45 ? 2 : 0, Math.floor(rnd() * 3));
  }
  if (!SURV) for (const [x, z] of [[-280, -240], [-240, -230], [-200, -250], [-270, -190], [270, -240], [230, -220], [200, -250], [260, -190], [-150, -200], [150, -210]]) tree(trees, x, z, 2.2, 2, 1);   // dead space corners

  // ---------------- zombie spawn points (windows, fence gaps, hangar doors, the tree line)
  const sp = (zoneId, kind, pts) => { for (const [x, z] of pts) M.spawns.push({ x, z, zone: zoneId, kind }); };
  sp('apron', 'window', [[-62, -56], [62, -56], [-74, -10], [74, -10]]);
  sp('apron', 'gap', [[-60, 15], [60, 15], [-30, 16], [30, 16]]);
  sp('terminal', 'window', [[-105, -104], [105, -104], [-105, -66], [105, -66], [-30, -105], [20, -105]]);
  sp('wcon', 'window', [[-105, 44], [-85, 44], [-105, -55], [-85, 30]]);
  sp('econ', 'window', [[105, 44], [85, 44], [105, -55], [85, 30]]);
  sp('landside', 'gap', [[-90, -255], [-30, -255], [30, -255], [90, -255], [-104, -230], [104, -230], [0, -150]]);
  sp('hangars', 'door', [[-286, -126], [-286, -46], [-250, -156], [-180, -156], [-296, 10], [-296, 55], [-140, -150], [-130, 30]]);
  sp('tower', 'gap', [[296, -120], [296, -60], [296, 20], [180, -156], [260, -156], [130, -20], [130, 60]]);
  sp('field', 'tree', [[-260, 246], [-180, 246], [-100, 246], [-20, 246], [60, 246], [140, 246], [220, 246], [-296, 120], [296, 120], [-296, 210], [296, 210], [-60, 40], [60, 40]]);

  if (SURV) {
    // ---------------- survival: searchable things on the original airport
    for (const x of [16, 23, 30]) cont('carousel', x, -94.6);
    for (const [x, z] of [[-8, -70.6], [52, -70.6], [70, -84.6], [-30, -94.6], [86, -82.6], [-84, -100.6]]) cont('suitcase', x, z);
    for (const z of [-92, -86, -80]) cont('vending', 104.6, z);
    for (const x0 of [-75, -62, -49]) cont('kitchen', x0, -104.2);
    cont('gun_shop', -91, -90.4); cont('shop', -84, -90.4);
    for (const x of [-36, 36]) cont('security', x, -84);
    for (const x of [55, 85]) cont('gate', x, -98.4);
    for (const sx of [-1, 1]) { for (const z of [-40, 10]) cont('gate', sx * 85.2, z); for (const z of [-30, 20]) cont('suitcase', sx * 90.4, z); cont('kitchen', sx * 96, 32.2); cont('seat', sx * 99, -11); }
    cont('cart', -10.6, -36); cont('vehicle', 10.6, -30); cont('vehicle', 69, 9);
    for (const [x, z] of [[-4, -8], [12, -12], [-66, -40], [70, -44]]) cont('cargo', x + 3.2, z);
    for (const z of [-142, -108, -72, -38]) cont('toolbox', -280.6, z);
    cont('shop', -190, -141.4); cont('vehicle', -212, 0); cont('vehicle', -140, 48);
    cont('tower', 205, -115.5); cont('medical', 246, -40); cont('vehicle', 221.6, -50); cont('locker', 146, -73.6); cont('cargo', 232, 10.5);
    cont('vehicle', 150, -56.4); cont('vehicle', 178.6, -20); cont('vehicle', -100, 135.6); cont('vehicle', 123, 100);
    for (const [x, z] of [[-150, 213], [150, 218], [-240, 133], [250, 123]]) cont('cargo', x + 3, z);
    for (const [x, z] of [[-178, 222], [-140, 232], [-160, 198]]) cont('suitcase', x, z);
    cont('wood', 230, -12); cont('locker', 262, -19.6);
    // where the survivors and their missions are on this part of the map
    Object.assign(M.places, {
      cook: [-68.5, -107.4], tsa: [6, -80], foodcourt: [-62, -88, 18], checkpoint: [0, -82, 26],
    });
    extendSurvival(M, { stat, ground, trees, col, wall, building, solid, prop, fence, rbox, place, pave, cont, car, bag, planter, bin, hangarBay, jetRects, gaRects, regRects, bizRects, rnd, xformInto, rotRect });
  }
  return M;
}

// the zone a point is in (first match), or null
export function zoneAt(M, x, z) {
  for (const Z of M.zones) for (const r of Z.rects) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return Z;
  return null;
}
export function buildingAt(M, x, z) {
  for (const B of M.buildings) if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1) return B;
  return null;
}
