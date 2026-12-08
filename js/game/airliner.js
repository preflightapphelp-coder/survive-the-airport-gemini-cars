// The story airliner ("Meadowfield Air"): one model used both in the opening cutscene and parked at the east apron gate.
// Built in its own frame at final size: origin on the ground under the wing box, nose toward +z, its right side is -x.
// Build 3b: a roomier twin-aisle cabin (2-2-2, taller ceiling, more legroom) and a real wing: a swept, tapered airfoil
// loft with thickness, panel lines and a bare-metal leading edge, a winglet, nacelle and pylon, nav and strobe lights,
// and separate leading-edge slats, Fowler flaps and spoilers that the cutscene extends on approach and touchdown.
// Parts: shell (fuselage skin, hidden while the camera is inside), rest (wings, engines, tail, gear), cabin (the
// interior), the two doors, the evacuation slide, the high-lift parts (flapL/R, slatL/R, spoilL/R) and the strobes.
import { MB, hex } from '../engine/mesh.js';
import { trs, mul } from '../engine/math.js';
import { surf, foil, revolve, rod, wheel, turbofan, angles, onBody, outline } from '../render/planes.js';

export const AIR = {
  R: 5.2, FY: 6.9, FLOOR: 5.0, CEIL: 10.7, WALL: 4.75,
  rows: Array.from({ length: 11 }, (_, i) => 12.6 - 2.6 * i),          // seat row z (row 0 at the front), roomier pitch
  seatX: [-3.9, -2.9, -0.5, 0.5, 2.9, 3.9],                            // right window, right aisle | centre pair | left aisle, left window
  aisles: [-1.7, 1.7],
  frontDoor: { side: 1, z0: 14.2, z1: 16.6 },                          // left side (+x), forward
  rearDoor: { side: -1, z0: -18.7, z1: -16.3 },                        // right side (-x), aft: the slide goes out here
  mySeat: { x: -3.9, row: 8 },
  slideEnd: [-22.8, 0, -17.5],                                        // where the slide meets the ramp (local)
  axeMount: [-1.2, 0, -19.5],                                          // fire axe on the rear galley bulkhead (x, y from FLOOR, z)
};
export const LIVERY = { body: '#F4F3EE', blue: '#2C5F9E', gold: '#E0B23A', glass: '#2E4562' };

// ---------------------------------------------------------------- the wing (shared numbers; sd = +1 left wing, -1 right wing)
// build 3d: a bigger wing (span 57 instead of 49, chord 12.4 at the root) so it looks right next to the wide body; the root
// starts just inside the skin and the sweep is unchanged
const WING = { x0: 3.9, x1: 28.4, y0: 4.0, y1: 5.95, le0: 4.6, le1: -9.95, c0: 12.4, c1: 3.3, t0: 1.32, t1: 0.36 };
const lerp = (a, b, k) => a + (b - a) * k;
function half(c, T) { const s = Math.sqrt(Math.max(0, c)); return (T / 0.2) * (0.2969 * s - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c); }
// a point on the wing surface: s spanwise 0..1, c chordwise 0..1 (leading edge 0), side +1 upper / -1 lower
function wingPt(sd, s, c, side, tScale = 1) {
  const x = sd * lerp(WING.x0, WING.x1, s), chord = lerp(WING.c0, WING.c1, s), T = lerp(WING.t0, WING.t1, s) * tScale;
  const camber = T * 0.16 * Math.sin(Math.PI * Math.min(1, c));
  const y = lerp(WING.y0, WING.y1, s) + camber + (side > 0 ? half(c, T) : -half(c, T) * 0.72);
  return [x, y, lerp(WING.le0, WING.le1, s) - c * chord];
}
// loft a patch of the wing surface between span s0..s1 and chord c0..c1 (one side); col(s, c) gives the colour
function loft(mb, sd, s0, s1, c0, c1, side, col, o = {}) {
  const ns = o.ns || Math.max(2, Math.ceil((s1 - s0) * 10)), nc = o.nc || 10, ts = o.tScale || 1, dy = o.dy || 0, dz = o.dz || 0, xf = o.xf;
  const cs = []; for (let j = 0; j <= nc; j++) { const u = j / nc; cs.push(c0 + (c1 - c0) * (o.cosine === false ? u : (1 - Math.cos(u * Math.PI)) / 2)); }
  const P = (s, c) => { let p = wingPt(sd, s, c, side, ts); p = [p[0], p[1] + dy, p[2] + dz]; return xf ? xf(p) : p; };
  for (let i = 0; i < ns; i++) {
    const sa = lerp(s0, s1, i / ns), sb = lerp(s0, s1, (i + 1) / ns);
    for (let j = 0; j < nc; j++) {
      const a = P(sa, cs[j]), b = P(sb, cs[j]), c = P(sb, cs[j + 1]), d = P(sa, cs[j + 1]);
      const k = col((sa + sb) / 2, (cs[j] + cs[j + 1]) / 2);
      quad(mb, a, b, c, d, k, side);
    }
  }
}
// two triangles with a normal that faces `up` (+1: +y side, -1: -y side; 0: as wound)
function quad(mb, a, b, c, d, col, up = 0) {
  col = Array.isArray(col) ? col : hex(col);
  const tri = (p, q, r) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if ((up > 0 && ny < 0) || (up < 0 && ny > 0)) { nx = -nx; ny = -ny; nz = -nz; }
    mb.p.push(...p, ...q, ...r); mb.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); mb.c.push(...col, ...col, ...col); mb.e.push(0, 0, 0);
  };
  tri(a, b, c); tri(a, c, d);
}
const shadeC = (h, f) => { const c = hex(h); return [c[0] * f, c[1] * f, c[2] * f]; };
// rotation about an arbitrary axis through point p (Rodrigues), as a column-major 4x4
function axisRot(p, ax, ang) {
  const l = Math.hypot(...ax), x = ax[0] / l, y = ax[1] / l, z = ax[2] / l, c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  const R = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1];
  return mul(mul(trs(p[0], p[1], p[2]), R), trs(-p[0], -p[1], -p[2]));
}
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
// deployment of a moving surface: hinge line through a..b, rotation sign chosen so `probe` moves the way it should
function hingeOf(a, b, probe, wantDown) {
  const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = apply(axisRot(a, ax, 0.3), probe);
  const sign = (t[1] < probe[1]) === wantDown ? 1 : -1;
  return { a, ax, sign };
}
export const HIGHLIFT = {};   // per part: { hinge, move: [dx,dy,dz] full travel, ang: full rotation }
// matrix for a part at deployment k (0 retracted .. 1 full)
export function deployM(key, k) {
  const H = HIGHLIFT[key]; if (!H || k <= 0) return null;
  const R = axisRot(H.hinge.a, H.hinge.ax, H.hinge.sign * H.ang * k);
  return mul(trs(H.move[0] * k, H.move[1] * k, H.move[2] * k), R);
}

function buildWing(rest, parts, sd) {
  const key = sd > 0 ? 'L' : 'R';
  const top = '#DADDE1', topB = '#D2D6DB', bot = '#B8BEC6', edge = '#C7CCD2', walk = '#C9CDD2';
  // upper surface: bare-metal leading edge, then alternating panels, a slightly darker walkway near the root
  loft(rest, sd, 0, 1, 0, 1, 1, (s, c) => c < 0.06 ? shadeC(edge, 1.02) : shadeC(((Math.floor(s * 8) + Math.floor(c * 4)) % 2) ? top : topB, s < 0.12 && c > 0.15 && c < 0.6 ? 0.95 : 1 - 0.05 * c), { ns: 16, nc: 16 });
  loft(rest, sd, 0, 1, 0, 1, -1, (s, c) => shadeC(bot, 0.95 + 0.06 * Math.sin(s * 30)), { ns: 12, nc: 12 });
  // tip cap and trailing edge strip
  const capN = 10; for (let j = 0; j < capN; j++) { const c0 = j / capN, c1 = (j + 1) / capN; quad(rest, wingPt(sd, 1, c0, 1), wingPt(sd, 1, c1, 1), wingPt(sd, 1, c1, -1), wingPt(sd, 1, c0, -1), top, 0); }
  // panel lines (thin dark strips just above the skin): spars, ribs and the flap/aileron/spoiler gaps
  const line = (s0, c0, s1, c1, w = 0.05) => { const n = 16; for (let i = 0; i < n; i++) { const sa = lerp(s0, s1, i / n), sb = lerp(s0, s1, (i + 1) / n), ca = lerp(c0, c1, i / n), cb = lerp(c0, c1, (i + 1) / n); const A = wingPt(sd, sa, ca, 1), B = wingPt(sd, sb, cb, 1); const dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz) || 1, px = -dz / L * w / 2, pz = dx / L * w / 2; quad(rest, [A[0] + px, A[1] + 0.025, A[2] + pz], [B[0] + px, B[1] + 0.025, B[2] + pz], [B[0] - px, B[1] + 0.025, B[2] - pz], [A[0] - px, A[1] + 0.025, A[2] - pz], '#8E949C', 1); } };
  line(0.02, 0.12, 0.98, 0.12); line(0.02, 0.66, 0.98, 0.7); line(0.05, 0.72, 0.75, 0.72); line(0.75, 0.7, 0.98, 0.7);
  for (const s of [0.2, 0.35, 0.5, 0.62, 0.75, 0.88]) line(s, 0.12, s, 0.66, 0.035);
  for (const s of [0.15, 0.28, 0.42, 0.55]) line(s, 0.55, s, 0.68, 0.04);
  line(0.15, 0.55, 0.55, 0.55, 0.04);
  // aileron: a darker panel outboard on the trailing edge (fixed)
  loft(rest, sd, 0.77, 0.97, 0.74, 1, 1, () => shadeC('#C8CCD2', 0.96), { ns: 4, nc: 4, dy: 0.012 });
  // flap track fairings ("canoes") under the wing
  for (const s of [0.22, 0.42, 0.6]) { const p = wingPt(sd, s, 0.78, -1); rest.box(p[0], p[1] - 0.55, p[2] - 0.4, 0.35, 0.55, 2.8, '#AEB4BC', { rx: -0.08 }); rest.cone(p[0], p[1] - 0.28, p[2] - 1.8, 0.4, 1.0, '#AEB4BC', { rx: -Math.PI / 2, seg: 8 }); }
  // winglet: a canted, swept fin
  { const r0 = wingPt(sd, 1, 0.02, 1), r1 = wingPt(sd, 1, 0.98, 1), th = 0.09;
    const tipLE = [r0[0] + sd * 0.7, r0[1] + 3.1, r0[2] - 2.0], tipTE = [r1[0] + sd * 0.7, r1[1] + 3.1, r1[2] - 0.5];
    for (const o of [-th, th]) quad(rest, [r0[0] + o, r0[1], r0[2]], [r1[0] + o, r1[1], r1[2]], [tipTE[0] + o, tipTE[1], tipTE[2]], [tipLE[0] + o, tipLE[1], tipLE[2]], LIVERY.blue, 0);
    quad(rest, [r0[0] - th, r0[1], r0[2]], [r0[0] + th, r0[1], r0[2]], [tipLE[0] + th, tipLE[1], tipLE[2]], [tipLE[0] - th, tipLE[1], tipLE[2]], '#24507F', 0);
    quad(rest, [tipLE[0] - th, tipLE[1], tipLE[2]], [tipLE[0] + th, tipLE[1], tipLE[2]], [tipTE[0] + th, tipTE[1], tipTE[2]], [tipTE[0] - th, tipTE[1], tipTE[2]], '#24507F', 0);
    const g0 = [lerp(r0[0], tipLE[0], 0.55), lerp(r0[1], tipLE[1], 0.55), lerp(r0[2], tipLE[2], 0.55)], g1 = [lerp(r1[0], tipTE[0], 0.55), lerp(r1[1], tipTE[1], 0.55), lerp(r1[2], tipTE[2], 0.55)];
    for (const o of [-th - 0.01, th + 0.01]) quad(rest, [g0[0] + o, g0[1], g0[2]], [g1[0] + o, g1[1], g1[2]], [g1[0] + o, g1[1] + 0.35, g1[2]], [g0[0] + o, g0[1] + 0.35, g0[2]], LIVERY.gold, 0);
    // nav light at the tip leading edge (left red, right green); the strobe sits at the tip trailing edge
    const nl = wingPt(sd, 1, 0.04, 1); rest.sph(nl[0] + sd * 0.05, nl[1] - 0.1, nl[2] + 0.1, 0.28, 0.22, 0.4, sd > 0 ? '#FF3B3B' : '#2DE36A', { emi: 2.2, lo: true });
    const sl = wingPt(sd, 1, 0.97, 1); parts.strobe.sph(sl[0] + sd * 0.05, sl[1] - 0.05, sl[2] - 0.1, 0.32, 0.26, 0.32, '#FFFFFF', { emi: 4, lo: true });
  }
  // ---- moving surfaces, built in place (retracted: tucked inside the wing) with their hinge and travel
  const slat = parts['slat' + key], flap = parts['flap' + key], spoil = parts['spoil' + key];
  // leading-edge slats: s 0.24..0.96, the nose of the airfoil
  const SB = -0.06, sp = (s, c, side) => { const p = wingPt(sd, s, c, side, 0.88); return [p[0], p[1], p[2] + SB]; };
  loft(slat, sd, 0.24, 0.96, 0, 0.11, 1, () => shadeC('#CDD1D6', 1.02), { ns: 8, nc: 5, tScale: 0.88, dz: SB });
  loft(slat, sd, 0.24, 0.96, 0, 0.11, -1, () => shadeC('#B8BEC6', 1), { ns: 8, nc: 4, tScale: 0.88, dz: SB });
  for (const s of [0.24, 0.96]) for (let j = 0; j < 4; j++) { const c0 = 0.11 * j / 4, c1 = 0.11 * (j + 1) / 4; quad(slat, sp(s, c0, 1), sp(s, c1, 1), sp(s, c1, -1), sp(s, c0, -1), '#B0B6BE', 0); }
  { const a = wingPt(sd, 0.24, 0.1, -1), b = wingPt(sd, 0.96, 0.1, -1), fwd = [0, 0, 1];
    const chordMid = lerp(WING.c0, WING.c1, 0.6);
    HIGHLIFT['slat' + key] = { hinge: hingeOf(a, b, wingPt(sd, 0.6, 0, 1), true), ang: 0.42, move: [fwd[0], -0.25, chordMid * 0.08] }; }
  // Fowler flaps: inboard s 0.05..0.72, the rear 27% of the chord, slightly thinner so they hide inside the wing
  const fc0 = 0.73, fc1 = 0.982;
  loft(flap, sd, 0.05, 0.72, fc0, fc1, 1, (s, c) => shadeC(((Math.floor(s * 6)) % 2) ? '#D3D7DC' : '#CBD0D6', 1), { ns: 8, nc: 5, tScale: 0.8 });
  loft(flap, sd, 0.05, 0.72, fc0, fc1, -1, () => shadeC('#B3B9C1', 1), { ns: 8, nc: 4, tScale: 0.8 });
  for (const s of [0.05, 0.72]) for (let j = 0; j < 4; j++) { const c0 = lerp(fc0, fc1, j / 4), c1 = lerp(fc0, fc1, (j + 1) / 4); quad(flap, wingPt(sd, s, c0, 1, 0.8), wingPt(sd, s, c1, 1, 0.8), wingPt(sd, s, c1, -1, 0.8), wingPt(sd, s, c0, -1, 0.8), '#A9AFB7', 0); }
  { const a = wingPt(sd, 0.05, fc0, -1), b = wingPt(sd, 0.72, fc0, -1), dir = [wingPt(sd, 0.4, 1, 1), wingPt(sd, 0.4, 0, 1)].reduce((p, q) => [p[0] - q[0], 0, p[2] - q[2]]);
    const L = Math.hypot(dir[0], dir[2]), travel = lerp(WING.c0, WING.c1, 0.4) * 0.24;
    HIGHLIFT['flap' + key] = { hinge: hingeOf(a, b, wingPt(sd, 0.4, 1, 1), true), ang: 0.55, move: [dir[0] / L * travel, -0.45, dir[2] / L * travel] }; }
  // spoilers: four panels on the upper surface in front of the flaps (just under the skin when stowed)
  for (const [s0, s1] of [[0.14, 0.26], [0.27, 0.39], [0.4, 0.52], [0.53, 0.65]]) {
    loft(spoil, sd, s0, s1, 0.56, 0.71, 1, () => shadeC('#D0D4D9', 0.97), { ns: 2, nc: 3, dy: -0.015 });
    // build 3d: a closed panel (its underside used to hang below the wing as a loose plate)
    loft(spoil, sd, s0, s1, 0.56, 0.71, 1, () => shadeC('#9EA4AC', 1), { ns: 2, nc: 3, dy: -0.13 });
    const sp = (s, c, dy) => { const q = wingPt(sd, s, c, 1); return [q[0], q[1] + dy, q[2]]; };
    for (const s of [s0, s1]) for (let j = 0; j < 3; j++) { const c0 = 0.56 + 0.05 * j, c1 = c0 + 0.05; quad(spoil, sp(s, c0, -0.015), sp(s, c1, -0.015), sp(s, c1, -0.13), sp(s, c0, -0.13), '#9EA4AC', 0); }
    for (const c of [0.56, 0.71]) for (let i = 0; i < 2; i++) { const a0 = s0 + (s1 - s0) * i / 2, a1 = s0 + (s1 - s0) * (i + 1) / 2; quad(spoil, sp(a0, c, -0.015), sp(a1, c, -0.015), sp(a1, c, -0.13), sp(a0, c, -0.13), '#9EA4AC', 0); }
  }
  { const a = wingPt(sd, 0.14, 0.56, 1), b = wingPt(sd, 0.65, 0.56, 1);
    HIGHLIFT['spoil' + key] = { hinge: hingeOf(a, b, wingPt(sd, 0.4, 0.71, 1), false), ang: 0.8, move: [0, 0.02, 0] }; }
}

// build 3d: the fuselage skin as one smooth loft: a rounded nose, the cabin barrel and an upswept tail cone, with the
// livery painted into it (white top, blue cheatline and gold pinstripe, grey belly). 3c's doorway is cut out of the
// cutscene's copy; the parked plane's copy is whole.
const DOOR_H = 3.9;   // 3c: the doorway's clear height above the floor (the hull's curve allows no more at the cabin wall)
const NOSE_L = 7.1, BODY0 = -21, BODY1 = 19, TAIL_Z = -34, TAIL_L = 13;
function skinProf(z) {
  const { R, FY } = AIR;
  if (z > BODY1) { const u = Math.min(1, (z - BODY1) / NOSE_L), k = Math.sqrt(Math.max(0, 1 - u * u)); return { y: FY - 0.4 * u * u, rx: R * k, ry: R * k }; }
  if (z < BODY0) { const t = Math.max(0, (z - TAIL_Z) / TAIL_L), k = 0.09 + 0.91 * (1 - (1 - t) * (1 - t)); return { y: FY + R * (1 - k) * 0.88, rx: R * k, ry: R * k }; }
  return { y: FY, rx: R, ry: R };
}
const skinF = (z, t) => { const P = skinProf(z); return [P.rx * Math.cos(t), P.y + P.ry * Math.sin(t), z]; };
skinF.prof = skinProf; skinF.cx = 0;
const BAND = { belly: -0.6, blue: [-0.344, -0.252], gold: [-0.229, -0.202] };
function skinPaint(z, s) {
  if (s < BAND.belly) return '#C8CCD2';
  if (z > -25 && z < 21.5 && s > BAND.blue[0] && s < BAND.blue[1]) return LIVERY.blue;
  if (z > -24 && z < 21 && s > BAND.gold[0] && s < BAND.gold[1]) return LIVERY.gold;
  return LIVERY.body;
}
function skin(mb, cut) {
  const { R, FY, FLOOR } = AIR, D = AIR.rearDoor;
  const eT = (FLOOR + DOOR_H - FY) / R, eB = (FLOOR - FY) / R;
  const ths = angles(28, [BAND.belly, ...BAND.blue, ...BAND.gold, eT, eB], 0);
  const zs = new Set();
  for (let i = 0; i <= 14; i++) zs.add(BODY1 + NOSE_L * Math.pow(i / 14, 0.6));
  for (let i = 0; i <= 14; i++) zs.add(TAIL_Z + TAIL_L * Math.pow(i / 14, 1.1));
  for (const z of [-25, -24, -10, 0, 10, 21, 21.5, D.z0, D.z1]) zs.add(z);
  const Z = [...zs].map(v => +v.toFixed(4)).sort((a, b) => a - b);
  const opt = { ref: (p, z) => [p[0], p[1] - skinProf(z).y, 0], probe: [0, 0.3] };
  const run = (zl, tl) => { if (zl.length > 1 && tl.length > 1) surf(mb, skinF, zl, tl, (z, t) => skinPaint(z, Math.sin(t)), { ...opt, probe: [zl[0], tl[Math.floor(tl.length / 2)]] }); };
  run(Z.filter(z => z <= D.z0), ths); run(Z.filter(z => z >= D.z1), ths);
  // close the tail cone (the APU exhaust)
  const c = [0, skinProf(TAIL_Z).y, TAIL_Z];
  surf(mb, (k, t) => { const p = skinF(TAIL_Z, t); return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, TAIL_Z]; }, [0, 1], ths, () => '#6E7278', { ref: () => [0, 0, -1], probe: [0.5, 1] });
  const mid = [D.z0, D.z1];
  if (!cut) run(mid, ths);
  else {   // the doorway on the right side (angles around PI), from the sill up to DOOR_H
    const h0 = Math.PI - Math.asin(eT), h1 = Math.PI - Math.asin(eB);
    run(mid, ths.filter(t => t <= h0 + 1e-6)); run(mid, ths.filter(t => t >= h1 - 1e-6));
  }
}
// the angle range of a door on a side, from the sill up to DOOR_H
function doorAngles(side) {
  const { R, FY, FLOOR } = AIR, eT = Math.asin((FLOOR + DOOR_H - FY) / R), eB = Math.asin((FLOOR - FY) / R);
  return side > 0 ? [eB, eT] : [Math.PI - eT, Math.PI - eB];
}

export function buildAirliner() {
  const { R, FY, FLOOR, CEIL, WALL } = AIR, W = LIVERY.body;
  const shellPlain = new MB(), shellCut = new MB(), rest = new MB(), cabin = new MB(), doorF = new MB(), doorR = new MB(), slide = new MB();
  const parts = { flapL: new MB(), flapR: new MB(), slatL: new MB(), slatR: new MB(), spoilL: new MB(), spoilR: new MB(), strobe: new MB() };
  // ---------------- shell (build 3d: one smooth skin with painted livery, windows and door outlines that follow it)
  for (const [shell, cut] of [[shellPlain, false], [shellCut, true]]) {
    skin(shell, cut);
    // cockpit windscreen and side windows on the nose
    const ck = [hex(LIVERY.glass), 0.22], top = Math.PI / 2;
    onBody(shell, skinF, 22.3, 23.7, top - 0.42, top - 0.04, ck, { nz: 2, nt: 2 }); onBody(shell, skinF, 22.3, 23.7, top + 0.04, top + 0.42, ck, { nz: 2, nt: 2 });
    for (const s of [1, -1]) { const t0 = top - s * 0.5, t1 = top - s * 0.82; onBody(shell, skinF, 21.6, 23.1, Math.min(t0, t1), Math.max(t0, t1), ck, { nz: 2, nt: 1 }); }
    // cabin windows: one in front of each seat pair (they line up with the cabin's own window openings)
    const w0 = Math.asin(-0.3 / R), w1 = Math.asin(0.8 / R), gl = [hex(LIVERY.glass), 0.45];
    for (const z of AIR.rows) for (const dz of [0, 1.3]) for (const [a, b] of [[w0, w1], [Math.PI - w1, Math.PI - w0]]) onBody(shell, skinF, z + dz - 0.43, z + dz + 0.43, a, b, gl, { nz: 1, nt: 1, off: 0.015 });
    // door outlines, both sides, front and rear
    for (const d of [AIR.frontDoor, AIR.rearDoor]) for (const side of [1, -1]) {
      if (cut && d === AIR.rearDoor && side === d.side) continue;   // that one is open: the doorway itself
      const [a, b] = doorAngles(side); outline(shell, skinF, d.z0 - 0.04, d.z1 + 0.04, a - 0.01, b + 0.01, 0.1, '#A9AEB5', R);
    }
    // wing-to-body fairing: a smooth blister under the wing root that also houses the main gear
    shell.sph(0, FY - R * 0.75, -2.0, 11.6, 3.6, 19, '#D6D8DC');
  }
  // ---------------- rest: wings, engines, tail, gear, lights
  for (const sd of [-1, 1]) {
    buildWing(rest, parts, sd);
    // engine (build 3d: one revolved nacelle: inlet lip, fan and spinner, blue fan cowl, exhaust and core plug) on a pylon
    const ex = sd * 10.1, ey = 2.25, ez = 4.4, s = (10.1 - WING.x0) / (WING.x1 - WING.x0);
    turbofan(rest, ex, ey, ez + 3.7, 7.4, 1.88, { seg: 24, col: '#E8E8E4', col2: LIVERY.blue });
    const lo = wingPt(sd, s, 0.25, -1), le = wingPt(sd, s, 0, -1);
    foil(rest, { root: [ex, ey + 1.3, ez + 2.4], tip: [ex, lo[1] + 0.6, le[2] + 0.3], chord: [[0, 7.6], [1, 5.6]], thick: 0.08, up: [1, 0, 0], ns: 2, nc: 6, col: () => '#D9D9D4', tipCap: false });
    // main gear: a four-wheel bogie on a leg up into the fairing
    const gx = sd * 3.6, gz = -3.6;
    rod(rest, [gx, 0.8, gz], [gx, FY - R + 1.4, gz + 0.2], 0.24, '#9AA0A6', { seg: 8 });
    rod(rest, [gx, 0.8, gz - 1.1], [gx, 0.8, gz + 1.1], 0.17, '#7C8288', { seg: 8 });
    for (const dz of [-0.75, 0.75]) { rod(rest, [gx - 0.85, 0.8, gz + dz], [gx + 0.85, 0.8, gz + dz], 0.1, '#7C8288', { seg: 6 }); for (const dx of [-0.55, 0.55]) wheel(rest, [gx + dx, 0.8, gz + dz], 0.8, 0.5, { seg: 14 }); }
    // tailplane: a swept, tapered airfoil with blue tips, root inside the tail cone
    foil(rest, { root: [sd * 0.4, FY + 0.7, -24.4], tip: [sd * 17.6, FY + 0.7 + 17.2 * 0.08, -30.6], chord: [[0, 6.1], [1, 2.0]], thick: 0.1, ns: 6, nc: 8,
      col: (s, c, side) => s > 0.9 ? LIVERY.blue : side > 0 ? '#E4E6E9' : '#C3C8CF' });
  }
  // nose gear
  rod(rest, [0, 0.62, 18.5], [0, FY - R + 0.9, 18.3], 0.18, '#9AA0A6', { seg: 8 });
  rod(rest, [-0.75, 0.62, 18.5], [0.75, 0.62, 18.5], 0.09, '#7C8288', { seg: 6 });
  for (const dx of [-0.42, 0.42]) wheel(rest, [dx, 0.62, 18.5], 0.62, 0.4, { seg: 12 });
  // fin: a tall swept airfoil in the airline blue with a gold cap and the Meadowfield roundel on both sides
  const Pf = foil(rest, { root: [0, 11.3, -21.4], tip: [0, 20.6, -28.4], chord: [[0, 9.6], [1, 3.6]], thick: 0.1, up: [1, 0, 0], ns: 6, nc: 9,
    col: (s) => s > 0.9 ? LIVERY.gold : LIVERY.blue });
  for (const sd of [1, -1]) {
    const c = Pf(0.42, 0.4, sd);
    revolve(rest, [c[0] + sd * 0.03, c[1], c[2]], [sd, 0, 0], [[0.01, 0], [0.01, 1.4], [0, 1.4]], () => W, { seg: 20 });
    revolve(rest, [c[0] + sd * 0.045, c[1], c[2]], [sd, 0, 0], [[0.01, 0], [0.01, 0.8], [0, 0.8]], () => LIVERY.gold, { seg: 16 });
  }
  rest.sph(0, FY + R, -2, 0.5, 0.32, 0.5, '#FF4A3A', { emi: 2, lo: true }); rest.sph(0, FY - R * 0.75 - 1.84, -2, 0.5, 0.32, 0.5, '#FF4A3A', { emi: 2, lo: true });

  // ---------------- cabin (twin aisle, 2-2-2)
  const carpet = '#36405A', wallC = '#E6E2D8', binC = '#ECEAE4', seatC = '#2B3A5C', seatHi = '#E8E6DE', dark = '#30333A';
  const e = (k = 0.32) => ({ emi: k });
  const zF = 17.4, zB = -19.9, zM = (zF + zB) / 2, LEN = zF - zB;
  cabin.box(0, FLOOR - 0.3, zM, WALL * 2 + 0.3, 0.3, LEN, carpet);
  for (const ax of AIR.aisles) cabin.box(ax, FLOOR + 0.012, zM, 1.3, 0.03, LEN - 0.6, '#46526E');   // 3c: a clear 1 cm above the carpet
  for (let z = zB + 0.8; z < zF - 0.5; z += 1.5) for (const ax of AIR.aisles) for (const dx of [-0.66, 0.66]) cabin.box(ax + dx, FLOOR, z, 0.12, 0.06, 0.3, '#C8FFD8', { emi: 1.3 });   // floor path lights
  // ceiling and coves: flat centre, sloped sides meeting the walls (all inside the skin)
  const yWallTop = FY + 2.0, ceilHalf = 3.4;
  cabin.box(0, CEIL, zM, ceilHalf * 2 + 0.2, 0.2, LEN, wallC, e(0.2));
  for (const sx of [-1, 1]) {
    const ax = sx * WALL, ay = yWallTop, bx = sx * ceilHalf, by = CEIL, L = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, Math.abs(bx - ax));
    cabin.box((ax + bx) / 2, (ay + by) / 2 - 0.1, zM, L, 0.2, LEN, wallC, { rz: sx * -ang, emi: 0.22 });
    for (const lx of [1.1, 2.4]) cabin.box(sx * lx, CEIL - 0.06, zM, 0.25, 0.06, LEN - 2, '#FFE2B0', { emi: 1.3 });   // light strips
  }
  // side walls with window openings (two per row) and door openings
  const winHalf = 0.43, wy0 = FY - 0.3, wy1 = FY + 0.8;
  const wins = []; for (const z of AIR.rows) for (const dz of [0, 1.3]) wins.push(z + dz);
  for (const sx of [-1, 1]) {
    const x = sx * (WALL + 0.08), door = sx === AIR.frontDoor.side ? AIR.frontDoor : AIR.rearDoor;
    const pieces = [[zB, door.z0], [door.z1, zF]];
    for (const [a, b] of pieces) {
      cabin.box(x, FLOOR, (a + b) / 2, 0.16, wy0 - FLOOR, b - a, wallC, e());
      cabin.box(x, wy1, (a + b) / 2, 0.16, yWallTop - wy1, b - a, wallC, e());
      const ws = wins.filter(z => z - winHalf > a && z + winHalf < b).sort((p, q) => p - q);
      let s = a;
      for (const z of ws) {
        cabin.box(x, wy0, (s + z - winHalf) / 2, 0.16, wy1 - wy0, z - winHalf - s, wallC, e());
        cabin.box(x - sx * 0.07, wy0 - 0.06, z, 0.1, 0.08, winHalf * 2 + 0.1, '#BDB8AC');   // bezel
        cabin.box(x - sx * 0.07, wy1 - 0.02, z, 0.1, 0.08, winHalf * 2 + 0.1, '#BDB8AC');
        if ((Math.round(z * 10) % 3) === 0) cabin.box(x - sx * 0.05, wy1 - 0.42, z, 0.04, 0.4, winHalf * 2, '#D8D4CA');   // half-pulled shade
        s = z + winHalf;
      }
      cabin.box(x, wy0, (s + b) / 2, 0.16, wy1 - wy0, b - s, wallC, e());
    }
    // 3c: the door frame stands just inboard of the wall and is only as tall as the hull allows (DOOR_H), so it no longer
    // pokes out through the skin; the old wall-above-the-door box had a negative height and fought with the lintel
    const fx = sx * (WALL - 0.1);
    cabin.box(fx, FLOOR, door.z0 - 0.1, 0.2, DOOR_H, 0.2, '#9AA0A6'); cabin.box(fx, FLOOR, door.z1 + 0.1, 0.2, DOOR_H, 0.2, '#9AA0A6');
    cabin.box(fx, FLOOR + DOOR_H, (door.z0 + door.z1) / 2, 0.2, 0.12, door.z1 - door.z0 + 0.4, '#9AA0A6');
    // overhead bins over the window pairs
    cabin.box(sx * 3.55, CEIL - 1.35, zM - 0.6, 2.0, 1.15, LEN - 6, binC, e(0.16));
    cabin.box(sx * 2.52, CEIL - 1.4, zM - 0.6, 0.08, 1.1, LEN - 6, '#D8D5CD');
    for (let z = zB + 3.4; z < zF - 3.4; z += 2.6) cabin.box(sx * 2.49, CEIL - 1.4, z, 0.06, 1.1, 0.05, '#A9A69E');
    for (const z of AIR.rows) for (const dx of [0.4, 0.9]) cabin.box(sx * (2.6 + dx), CEIL - 1.42, z, 0.14, 0.06, 0.14, '#FFF2C8', { emi: 1.1 });   // reading lights
  }
  // centre bins
  cabin.box(0, CEIL - 1.25, zM - 0.6, 2.4, 1.05, LEN - 8, binC, e(0.16));
  for (const sx of [-1, 1]) cabin.box(sx * 1.22, CEIL - 1.3, zM - 0.6, 0.06, 1.0, LEN - 8, '#D8D5CD');
  // bulkheads: front galley with the cockpit door, rear galley with carts, lavatories and the fire axe
  cabin.box(0, FLOOR, zF, WALL * 2 + 0.3, CEIL - FLOOR, 0.25, '#D8D4CA', e());
  cabin.box(0, FLOOR, zF - 0.15, 1.6, 4.6, 0.1, '#5A6068'); cabin.box(0.5, FLOOR + 2.2, zF - 0.22, 0.2, 0.2, 0.06, '#C9A54A');
  cabin.box(-3.0, FLOOR, zF - 0.5, 2.2, 2.4, 0.8, '#B9BEC4'); cabin.box(-3.0, FLOOR + 2.4, zF - 0.5, 2.3, 0.08, 0.9, '#8A8F96');
  cabin.box(0, FLOOR, zB, WALL * 2 + 0.3, CEIL - FLOOR, 0.25, '#D8D4CA', e());
  for (const x of [0.6, 1.5, 2.4]) { cabin.box(x, FLOOR, zB + 0.55, 0.85, 2.5, 0.9, '#9AA0A6'); cabin.box(x, FLOOR + 2.0, zB + 1.02, 0.6, 0.12, 0.05, '#C9A54A'); }
  cabin.box(0.6 + 0.9, FLOOR + 2.5, zB + 0.45, 2.8, 0.08, 0.8, '#8A8F96');   // galley counter
  cabin.box(3.6, FLOOR, -18.0, 2.0, CEIL - FLOOR - 0.4, 3.2, '#D8D4CA', e()); cabin.box(2.58, FLOOR, -18.0, 0.04, 4.3, 1.3, '#B9BEC4');
  cabin.box(2.54, FLOOR + 3.6, -18.0, 0.04, 0.3, 0.6, '#3A8C4A', { emi: 0.9 });   // "vacant"
  cabin.box(-2.6, CEIL - 1.0, zB + 0.14, 1.3, 0.42, 0.06, '#2DE36A', { emi: 1.3 });   // EXIT sign over the rear right door
  cabin.box(2.6, CEIL - 1.0, zF - 0.14, 1.3, 0.42, 0.06, '#2DE36A', { emi: 1.3 });
  // the fire-axe mount: a red-framed panel with a "FIRE AXE" placard and clips (the axe itself is drawn by the cutscene)
  { const [mx, my, mz] = AIR.axeMount, y0 = FLOOR + 2.2 + my, zf = zB + 0.13;
    // 3c: layers stepped 2.5 cm apart (wall, panel, frame, placard) and no shared top/bottom faces
    cabin.box(mx, y0, zf + 0.02, 1.0, 2.2, 0.05, '#E9E4DA'); cabin.box(mx, y0 - 0.02, zf + 0.045, 1.1, 0.1, 0.1, '#C23B2E'); cabin.box(mx, y0 + 2.12, zf + 0.045, 1.1, 0.12, 0.1, '#C23B2E');
    cabin.box(mx - 0.52, y0 + 0.06, zf + 0.045, 0.08, 2.08, 0.1, '#C23B2E'); cabin.box(mx + 0.52, y0 + 0.06, zf + 0.045, 0.08, 2.08, 0.1, '#C23B2E');
    cabin.box(mx, y0 + 2.3, zf + 0.04, 0.9, 0.26, 0.06, '#C23B2E', { emi: 0.5 });
    for (const dy of [0.45, 1.55]) cabin.box(mx, y0 + dy, zf + 0.1, 0.28, 0.1, 0.14, '#5A5E66'); }
  // seats (2-2-2), roomier pitch
  for (const z of AIR.rows) for (const x of AIR.seatX) {
    cabin.box(x, FLOOR, z, 0.9, 0.85, 0.85, dark);
    cabin.box(x, FLOOR + 0.85, z, 0.98, 0.38, 1.05, seatC, { emi: 0.12 });
    // 3c: the backrest, headrest, screen and tray share one tilted frame, so their faces stay parallel and a fixed gap apart
    cabin.setBase(trs(x, FLOOR + 1.05, z - 0.58, 0, -0.12));
    cabin.box(0, 0, 0, 0.98, 1.6, 0.3, seatC, { emi: 0.12 });
    cabin.box(0, 1.3, 0.06, 0.94, 0.42, 0.36, seatHi);                       // headrest: proud of the backrest on every side
    cabin.box(0, 0.7, -0.17, 0.5, 0.32, 0.06, '#1E2A40', { emi: 0.6 });     // seatback screen, 5 cm proud
    cabin.box(0, 0.12, -0.165, 0.76, 0.5, 0.06, '#26324A');                  // tray table, 4.5 cm proud
    cabin.setBase(null);
    for (const ax of [-0.52, 0.52]) cabin.box(x + ax, FLOOR + 1.2, z + 0.05, 0.08, 0.12, 0.9, '#5A6068');
  }
  // ---------------- doors (build 3d: a curved panel that follows the skin, with a window, handles and the arm it swings
  // out and forward on; the arm reaches back to the hull when the door is open)
  for (const [mb, d] of [[doorF, AIR.frontDoor], [doorR, AIR.rearDoor]]) {
    const [a, b] = doorAngles(d.side), z0 = d.z0 + 0.03, z1 = d.z1 - 0.03, zc = (d.z0 + d.z1) / 2, tm = (a + b) / 2;
    const out = (z, t, k) => { const p = skinF(z, t), r = Math.hypot(p[0], p[1] - skinProf(z).y); const f = (r + k) / r; return [p[0] * f, skinProf(z).y + (p[1] - skinProf(z).y) * f, z]; };
    const O = (z, t) => out(z, t, 0.04), I = (z, t) => out(z, t, -0.14); O.prof = I.prof = skinProf; O.cx = I.cx = 0;
    const lerp3 = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    const radial = (p, z) => [p[0], p[1] - skinProf(z).y, 0];
    const TS = Array.from({ length: 9 }, (_, i) => a + (b - a) * i / 8);
    surf(mb, O, [z0, zc, z1], TS, () => W, { ref: radial, probe: [zc, tm] });
    surf(mb, I, [z0, zc, z1], TS, () => '#DCDAD4', { ref: (p, z) => radial(p, z).map(v => -v), probe: [zc, tm] });
    for (const t of [a, b]) surf(mb, (z, k) => lerp3(I(z, t), O(z, t), k), [z0, z1], [0, 1], () => '#B5B8BE', { ref: () => [0, t === a ? -d.side : d.side, 0] });
    for (const z of [z0, z1]) surf(mb, (t, k) => lerp3(I(z, t), O(z, t), k), TS, [0, 1], () => '#B5B8BE', { ref: () => [0, 0, z === z0 ? -1 : 1] });
    const ta = Math.asin((FLOOR + 1.35 - FY) / R), tb = Math.asin((FLOOR + 1.95 - FY) / R), wa = d.side > 0 ? ta : Math.PI - tb, wb = d.side > 0 ? tb : Math.PI - ta;
    onBody(mb, O, zc - 0.28, zc + 0.28, wa, wb, [hex(LIVERY.glass), 0.3], { off: 0.01, nz: 1, nt: 1 });
    const ha = Math.asin((FLOOR + 2.55 - FY) / R), hb = Math.asin((FLOOR + 2.8 - FY) / R);
    onBody(mb, O, zc - 0.85, zc - 0.55, d.side > 0 ? ha : Math.PI - hb, d.side > 0 ? hb : Math.PI - ha, '#8E949C', { off: 0.012, nz: 1, nt: 1 });
    onBody(mb, I, zc - 0.45, zc + 0.45, d.side > 0 ? ha : Math.PI - hb, d.side > 0 ? hb : Math.PI - ha, '#B53A33', { off: -0.012, nz: 1, nt: 1 });
    const pa = I(z0 + 0.35, tm); rod(mb, pa, [pa[0] - d.side * 0.82, pa[1], pa[2]], 0.13, '#9AA0A6', { seg: 6 });
  }
  // ---------------- evacuation slide (local: starts at the rear door sill, runs out along -x to the ramp)
  const [ex, , ez] = AIR.slideEnd, sx0 = -(R - 0.1), L = Math.hypot(ex - sx0, FLOOR), ang = Math.atan2(FLOOR, sx0 - ex);
  slide.box(0, -0.35, 0, L, 0.35, 2.7, '#F2C230');
  for (const s of [-1, 1]) slide.cyl(0, 0.2, s * 1.45, 0.9, L, '#F5B81E', { axis: 'x', seg: 10 });
  for (let k = 1; k < 7; k++) slide.box(-L / 2 + k * L / 7, 0.0, 0, 0.12, 0.05, 2.7, '#D9A21C');
  slide.cyl(-L / 2 - 0.2, 0.0, 0, 1.15, 3.0, '#F5B81E', { axis: 'z', seg: 10 });
  AIR.slide = { L, ang, x0: sx0, z: ez, cx: (sx0 + ex) / 2, cy: FLOOR / 2 };
  return { shell: shellPlain, shellCut, rest, cabin, doorF, doorR, slide, ...parts };
}

// world AABBs for the parked airliner (yaw a multiple of 90°): [x0,z0,x1,z1,h,shoot]
// build 3d: the fuselage now ends at z -34 and the bigger wing reaches x 29.4 (winglet included), z -14 .. 4.8
export const AIR_COLLIDERS = [[-5.2, -34, 5.2, 26.2, 12, true], [-29.4, -14, 29.4, 4.8, 5.2, false], [-12.1, -0.8, -8.1, 8.6, 4.2, true], [8.1, -0.8, 12.1, 8.6, 4.2, true]];
