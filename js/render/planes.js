// Build 3d: the aircraft. Low-poly but properly shaped planes, all built from a few smooth primitives instead of boxes:
//   surf      a parametric surface with smooth (numeric) normals
//   body      a fuselage: a lofted (super)ellipse section along z, with a rounded nose and an upswept tail cone
//   foil      a lofted airfoil surface (wings, tailplanes, fins, winglets, pylons) with a closed tip
//   revolve   a surface of revolution about any axis (nacelles, spinners, wheels, struts)
//   onBody    a thin patch that follows the fuselage skin (windows, windshields, door outlines, logos)
// Every part is built so it touches or overlaps the part it hangs from (tests/planeparts.mjs checks that nothing floats).
// Frame: nose toward +z, y up, the plane's left side is +x, origin on the ground (wheels stand on y = 0).
import { MB, hex, shade } from '../engine/mesh.js';
import { normalMat } from '../engine/math.js';

const TAU = Math.PI * 2, PI = Math.PI;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
const cosGrid = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos(i / n * PI)) / 2);
// a cell colour: '#hex', [r,g,b], or [[r,g,b], emissive]
const colOf = (c) => typeof c === 'string' ? [hex(c), 0] : Array.isArray(c[0]) ? [c[0], c[1] || 0] : [c, 0];

export const PAINT = {
  white: '#F5F5F1', belly: '#C8CCD2', wing: '#D5D9DE', wingLo: '#B9BFC7', edge: '#C0C5CB', glass: '#2E4562', cockpit: '#22303F',
  line: '#A9AEB5', nacelle: '#E7E8E4', lip: '#C6CBD1', fan: '#1C1E22', spinner: '#B9BEC4', nozzle: '#9AA0A7', plug: '#6B7076',
  strut: '#9AA0A6', tire: '#1A1B1E', hub: '#B5BAC0', prop: '#2B2F35', tipY: '#E8C43A', red: '#FF3B3B', green: '#2DE36A',
};

// ------------------------------------------------------------------ primitives
function triN(g, a, b, c, na, nb, nc, col, emi) {
  const ar = cross(sub(b, a), sub(c, a)); if (len(ar) < 1e-12) return;   // skip slivers at poles
  g.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); g.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  for (let i = 0; i < 3; i++) { g.c.push(col[0], col[1], col[2]); g.e.push(emi); }
}
// a parametric surface F(u, v) over the grids us x vs. Normals come from the surface itself; one global sign makes the
// probe cell's normal face o.ref(p, u, v). o.hardU / o.hardV keep creases at grid lines (profiles with corners).
export function surf(g, F, us, vs, col, o = {}) {
  const nu = us.length, nv = vs.length;
  const du = Math.abs(us[nu - 1] - us[0]) * 2e-4 || 1e-4, dv = Math.abs(vs[nv - 1] - vs[0]) * 2e-4 || 1e-4;
  const nAt = (u, v) => cross(sub(F(u + du, v), F(u - du, v)), sub(F(u, v + dv), F(u, v - dv)));
  const corner = (i, j, ci, cj) => {
    let u = us[i], v = vs[j];
    if (o.hardU) u = lerp(us[ci], us[ci + 1], i === ci ? 0.01 : 0.99);
    if (o.hardV) v = lerp(vs[cj], vs[cj + 1], j === cj ? 0.01 : 0.99);
    let n = nAt(u, v);
    if (len(n) < 1e-9) n = nAt(lerp(us[ci], us[ci + 1], i === ci ? 0.1 : 0.9), lerp(vs[cj], vs[cj + 1], 0.5));   // a pole
    return norm(n);
  };
  const pu = o.probe ? o.probe[0] : lerp(us[0], us[nu - 1], 0.5), pv = o.probe ? o.probe[1] : lerp(vs[0], vs[nv - 1], 0.37);
  const pn = nAt(pu, pv), sign = o.ref && dot(pn, o.ref(F(pu, pv), pu, pv)) < 0 ? -1 : 1;
  const P = us.map(u => vs.map(v => F(u, v)));
  // smooth surfaces share one normal per grid vertex (computed once); creased ones take each cell's own
  const smooth = !o.hardU && !o.hardV, NC = smooth ? us.map((_, i) => vs.map((_, j) => mul(corner(i, j, Math.min(i, nu - 2), Math.min(j, nv - 2)), sign))) : null;
  const cn = (i, j, ci, cj) => smooth && len(NC[i][j]) > 0.5 ? NC[i][j] : mul(corner(i, j, ci, cj), sign);
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const [c, emi] = colOf(col((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2, i, j));
    const n00 = cn(i, j, i, j), n10 = cn(i + 1, j, i, j), n11 = cn(i + 1, j + 1, i, j), n01 = cn(i, j + 1, i, j);
    triN(g, P[i][j], P[i + 1][j], P[i + 1][j + 1], n00, n10, n11, c, emi);
    triN(g, P[i][j], P[i + 1][j + 1], P[i][j + 1], n00, n11, n01, c, emi);
  }
  return F;
}
// angles around a section, uniform plus extra seams where a paint band starts or ends (given as sin(angle) values)
export function angles(seg, sinCuts = [], phase = 0) {
  const a = new Set(); for (let j = 0; j < seg; j++) a.add(+(phase + j / seg * TAU).toFixed(6));
  for (const s of sinCuts) { const t = Math.asin(clamp(s, -1, 1)); for (const x of [t, PI - t]) a.add(+(((x % TAU) + TAU) % TAU).toFixed(6)); }
  const out = [...a].map(x => ((x - phase) % TAU + TAU) % TAU + phase).sort((p, q) => p - q);
  const merged = []; for (const x of out) if (!merged.length || x - merged[merged.length - 1] > 0.004) merged.push(x);
  merged.push(merged[0] + TAU); return merged;
}
// a fuselage: prof(z) -> { y, rx, ry }, an optional superellipse exponent e (2 = ellipse, 4 = rounded square)
export function body(g, prof, zs, ths, col, o = {}) {
  const e = o.e || 2, cx = o.cx || 0;
  const se = (t) => { const c = Math.cos(t), s = Math.sin(t); return e === 2 ? [c, s] : [Math.sign(c) * Math.pow(Math.abs(c), 2 / e), Math.sign(s) * Math.pow(Math.abs(s), 2 / e)]; };
  const F = (z, t) => { const P = prof(z), q = se(t); return [cx + P.rx * q[0], P.y + P.ry * q[1], z]; };
  F.prof = prof; F.cx = cx;
  surf(g, F, zs, ths, (z, t) => col(z, Math.sin(t), Math.cos(t)), { ref: (p, z) => [p[0] - cx, p[1] - prof(z).y, 0], probe: [zs[Math.floor(zs.length / 2)], 0.3] });
  return F;
}
// the outward normal of a body surface at (z, t)
function bodyN(F, z, t) {
  const d = 1e-3, n = norm(cross(sub(F(z + d, t), F(z - d, t)), sub(F(z, t + d), F(z, t - d))));
  const p = F(z, t), r = [p[0] - F.cx, p[1] - F.prof(z).y, 0];
  return dot(n, r) < 0 ? mul(n, -1) : n;
}
// a patch that follows the body skin, lifted off it by `off` (windows, door outlines, windshields)
export function onBody(g, F, z0, z1, t0, t1, col, o = {}) {
  const off = o.off ?? 0.012, nz = o.nz || 2, nt = o.nt || 2;
  const G = (z, t) => add(F(z, t), mul(bodyN(F, z, t), off));
  surf(g, G, range(z0, z1, nz), range(t0, t1, nt), () => col, { ref: (p, z, t) => bodyN(F, z, t) });
}
// an outline (door, hatch) as four thin strips on the skin; t is the angle, w the strip width in units
export function outline(g, F, z0, z1, t0, t1, w, col, R) {
  const dt = w / R;
  onBody(g, F, z0, z1, t0 - dt / 2, t0 + dt / 2, col, { nt: 1 }); onBody(g, F, z0, z1, t1 - dt / 2, t1 + dt / 2, col, { nt: 1 });
  onBody(g, F, z0 - w / 2, z0 + w / 2, t0, t1, col, { nz: 1 }); onBody(g, F, z1 - w / 2, z1 + w / 2, t0, t1, col, { nz: 1 });
}
// NACA 4-digit half thickness
const half = (c, T) => { const s = Math.sqrt(Math.max(0, c)); return (T / 0.2) * (0.2969 * s - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c); };
// piecewise-linear lookup in [[s, value], ...]
export const pw = (keys) => (s) => { if (s <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); return keys[keys.length - 1][1]; };
// an airfoil surface between a root and a tip leading-edge point. chord(s), thick(s) (ratio), up = thickness direction.
// Returns P(s, c, side): a point on the surface (side +1 upper, -1 lower).
export function foil(g, w) {
  const up = norm(w.up || [0, 1, 0]), cd = norm(w.cdir || [0, 0, -1]), lower = w.lower ?? 0.72, cam = w.camber ?? 1;
  const chord = typeof w.chord === 'function' ? w.chord : pw(w.chord), thick = typeof w.thick === 'function' ? w.thick : () => w.thick;
  const P = (s, c, side) => {
    s = clamp(s, 0, 1); c = clamp(c, 0, 1);
    const L = mix3(w.root, w.tip, s), ch = chord(s), T = thick(s) * ch;
    const h = (side > 0 ? half(c, T) : -half(c, T) * lower) + T * 0.1 * cam * Math.sin(PI * c);
    return [L[0] + cd[0] * c * ch + up[0] * h, L[1] + cd[1] * c * ch + up[1] * h, L[2] + cd[2] * c * ch + up[2] * h];
  };
  const ks = Array.isArray(w.chord) ? w.chord.map(k => k[0]) : [];
  const ss = [...new Set([...range(0, 1, w.ns || 6), ...ks].map(x => +x.toFixed(5)))].sort((a, b) => a - b), cs = cosGrid(w.nc || 9);
  const col = (s, c, side) => w.col ? w.col(s, c, side) : side > 0 ? PAINT.wing : PAINT.wingLo;
  for (const side of [1, -1]) surf(g, (s, c) => P(s, c, side), ss, cs, (s, c) => col(s, c, side), { ref: () => mul(up, side), probe: [0.5, 0.3], hardU: true });
  const span = sub(w.tip, w.root);
  if (w.tipCap !== false) surf(g, (c, k) => mix3(P(1, c, -1), P(1, c, 1), k), cs, [0, 1], () => w.capCol || col(1, 0.5, 1), { ref: () => span, probe: [0.3, 0.5] });
  if (w.rootCap) surf(g, (c, k) => mix3(P(0, c, -1), P(0, c, 1), k), cs, [0, 1], () => w.capCol || col(0, 0.5, 1), { ref: () => mul(span, -1), probe: [0.3, 0.5] });
  return P;
}
// an orthonormal basis around a direction
function basis(dir) {
  const k = norm(dir), e1 = Math.abs(k[1]) > 0.95 ? [1, 0, 0] : norm(cross([0, 1, 0], k)), e2 = cross(k, e1);
  return [k, e1, e2];
}
// a surface of revolution: pts [[t, r], ...] along the axis through c in direction dir; col(i, th) per profile segment
export function revolve(g, c, dir, pts, col, o = {}) {
  const [k, e1, e2] = basis(dir), n = pts.length, seg = o.seg || 16, phase = o.phase || 0;
  const prof = (u) => { u = clamp(u, 0, n - 1); const i = Math.min(Math.floor(u), n - 2), f = u - i; return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)]; };
  const sy = o.sy || 1;   // squash across e2 (oval nacelles)
  const F = (u, th) => { const [t, r] = prof(u), a = r * Math.cos(th), b = r * Math.sin(th) * sy; return [c[0] + k[0] * t + e1[0] * a + e2[0] * b, c[1] + k[1] * t + e1[1] * a + e2[1] * b, c[2] + k[2] * t + e1[2] * a + e2[2] * b]; };
  // probe the most "cylindrical" segment next to the widest point; there the normal must point away from the axis
  let im = 0; for (let i = 0; i < n; i++) if (pts[i][1] > pts[im][1]) im = i;
  const cand = [im - 1, im].filter(i => i >= 0 && i < n - 1).sort((a, b) => Math.abs(pts[a + 1][1] - pts[a][1]) / (Math.abs(pts[a + 1][0] - pts[a][0]) + 1e-6) - Math.abs(pts[b + 1][1] - pts[b][1]) / (Math.abs(pts[b + 1][0] - pts[b][0]) + 1e-6));
  const pu = (cand[0] ?? 0) + 0.5;
  const ths = range(phase, phase + TAU, seg);
  surf(g, F, [...Array(n).keys()], ths, (u, th) => col(Math.floor(u), th), {
    hardU: !o.smooth, probe: [pu, phase + 0.4],
    ref: (p, u) => { const t = prof(u)[0], a = add(c, mul(k, t)); return sub(p, a); },
  });
  return F;
}
// a round rod (strut, axle, gear leg) between two points, capped
export function rod(g, a, b, r, col, o = {}) {
  const d = sub(b, a), L = len(d);
  revolve(g, a, d, [[0, 0], [0, r], [L, o.r2 ?? r], [L, 0]], () => col, { seg: o.seg || 6 });
}
// a six-sided block from eight corners (0-3 one end, 4-7 the other, same winding)
export function hexa(g, P8, col, emi = 0) {
  const C = hex(col), ctr = mul(P8.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / 8);
  for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    const [a, b, c, d] = f.map(i => P8[i]);
    let n = norm(cross(sub(b, a), sub(d, a))); const fc = mul(add(add(a, b), add(c, d)), 0.25);
    if (dot(n, sub(fc, ctr)) < 0) n = mul(n, -1);
    triN(g, a, b, c, n, n, n, C, emi); triN(g, a, c, d, n, n, n, C, emi);
  }
}
// propeller blades around an axis (hub at c, pointing along dir): n blades from r0 to r1
export function prop(g, c, dir, n, r0, r1, w, col, o = {}) {
  const [k, e1, e2] = basis(dir), pitch = o.pitch ?? 0.55, t = o.t || w * 0.18, tipCol = o.tipCol;
  for (let i = 0; i < n; i++) {
    const a = (o.phase || 0.3) + i / n * TAU, d = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))), q = cross(k, d);
    const cc = norm(add(mul(q, Math.cos(pitch)), mul(k, Math.sin(pitch)))), nn = norm(cross(d, cc));
    const end = (r, ww, tt) => { const p = add(c, mul(d, r)); return [add(add(p, mul(cc, -ww / 2)), mul(nn, -tt / 2)), add(add(p, mul(cc, ww / 2)), mul(nn, -tt / 2)), add(add(p, mul(cc, ww / 2)), mul(nn, tt / 2)), add(add(p, mul(cc, -ww / 2)), mul(nn, tt / 2))]; };
    const rm = tipCol ? lerp(r0, r1, 0.9) : r1;
    hexa(g, [...end(r0, w * 0.7, t), ...end(rm, w * (tipCol ? 0.68 : 0.6), t * 0.7)], col);
    if (tipCol) hexa(g, [...end(rm, w * 0.68, t * 0.7), ...end(r1, w * 0.55, t * 0.6)], tipCol);
  }
}
// a wheel on an axle along x: tire with a hub cap on each side
export function wheel(g, c, r, w, o = {}) {
  revolve(g, [c[0] - w / 2, c[1], c[2]], [1, 0, 0], [[0, 0], [0, r * 0.52], [0, r * 0.88], [w * 0.12, r], [w * 0.88, r], [w, r * 0.88], [w, r * 0.52], [w, 0]],
    (i) => (i === 0 || i === 6) ? (o.hub || PAINT.hub) : PAINT.tire, { seg: o.seg || 12 });
}
// a turbofan nacelle along z: front at zf, length L, radius r; returns the points for the pylon
export function turbofan(g, x, y, zf, L, r, o = {}) {
  const pts = [[-0.2 * L, 0.74 * r], [0, 0.84 * r], [0.025 * L, 0.92 * r], [0, 0.99 * r], [-0.12 * L, r], [-0.55 * L, 0.98 * r], [-0.86 * L, 0.82 * r],
    [-0.86 * L, 0.6 * r], [-0.98 * L, 0.52 * r], [-0.98 * L, 0.36 * r], [-1.18 * L, 0.02 * r]];
  const cols = [PAINT.fan, PAINT.lip, PAINT.lip, o.col || PAINT.nacelle, o.col2 || o.col || PAINT.nacelle, PAINT.nacelle, PAINT.nozzle, PAINT.nozzle, PAINT.nozzle, PAINT.plug];
  revolve(g, [x, y, zf], [0, 0, 1], pts, (i) => cols[i] || PAINT.nacelle, { seg: o.seg || 18, sy: o.sy });
  revolve(g, [x, y, zf - 0.2 * L], [0, 0, 1], [[0, 0.74 * r], [0, 0.2 * r], [0.04 * L, 0.16 * r], [0.12 * L, 0]], (i) => i < 1 ? PAINT.fan : PAINT.spinner, { seg: 12, sy: o.sy });
}
// add a builder's triangles to a target mesh, through its base matrix if it has one (buildings place planes that way)
export function appendInto(dst, src) {
  const B = dst.base;
  if (!B) { dst.merge(src); return dst; }
  const nm = normalMat(B), P = src.p, N = src.n;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    dst.p.push(B[0] * x + B[4] * y + B[8] * z + B[12], B[1] * x + B[5] * y + B[9] * z + B[13], B[2] * x + B[6] * y + B[10] * z + B[14]);
    const a = N[i], b = N[i + 1], c = N[i + 2], nx = nm[0] * a + nm[1] * b + nm[2] * c, ny = nm[3] * a + nm[4] * b + nm[5] * c, nz = nm[6] * a + nm[7] * b + nm[8] * c, l = Math.hypot(nx, ny, nz) || 1;
    dst.n.push(nx / l, ny / l, nz / l);
  }
  for (const v of src.c) dst.c.push(v); for (const v of src.e) dst.e.push(v);
  return dst;
}

// ------------------------------------------------------------------ shared airliner parts
// a fuselage profile: nose (length nose, roundness np, droop), constant section, tail cone (length tail, tip radius
// tipR, upsweep so the top line stays nearly straight and the belly rises)
export function linerProf(S) {
  const { zN, zT, R, fy, nose, tail } = S, ry = R * (S.hr || 1), tipR = S.tipR ?? 0.12, np = S.np || 2, tp = S.tp || 2, droop = S.droop || 0, upk = S.up ?? 0.88;
  return (z) => {
    z = clamp(z, zT, zN);
    if (z > zN - nose) { const t = (zN - z) / nose, k = Math.pow(Math.max(0, 1 - Math.pow(1 - t, np)), 1 / np); return { y: fy - droop * (1 - t) * (1 - t), rx: R * k, ry: ry * k }; }
    if (z < zT + tail) { const t = (z - zT) / tail, k = tipR + (1 - tipR) * (1 - Math.pow(1 - t, tp)); return { y: fy + ry * (1 - k) * upk, rx: R * k, ry: ry * k }; }
    return { y: fy, rx: R, ry };
  };
}
// z samples: dense in the nose and tail cone, plus any extra seams (paint boundaries)
export function zSamples(S, extra = [], nN = 12, nT = 12, nB = 6) {
  const z = new Set();
  for (let i = 0; i <= nN; i++) z.add(S.zN - S.nose * Math.pow(i / nN, 1.7));
  for (let i = 0; i <= nT; i++) z.add(S.zT + S.tail * Math.pow(i / nT, 1.15));
  for (let i = 0; i <= nB; i++) z.add(lerp(S.zT + S.tail, S.zN - S.nose, i / nB));
  for (const e of extra) if (e > S.zT && e < S.zN) z.add(e);
  const out = [...z].map(v => +v.toFixed(5)).sort((a, b) => a - b), m = []; for (const v of out) if (!m.length || v - m[m.length - 1] > 0.02) m.push(v);
  return m;
}
// close an open tail end with a small cap (APU exhaust)
function tailCap(g, F, zT, ths, col) {
  const c = [F.cx, F.prof(zT).y, zT];
  surf(g, (k, t) => mix3(c, F(zT, t), k), [0, 1], ths, () => col, { ref: () => [0, 0, -1], probe: [0.5, 1] });
}
// cabin windows in a row on both sides; skip the z ranges in `gaps`
function windowRow(g, F, R, z0, z1, pitch, sinC, w, h, gaps = [], col = PAINT.glass, emi = 0.4) {
  const tc = Math.asin(sinC), dt = h / R / 2;
  for (let z = z1; z >= z0 - 1e-6; z -= pitch) {
    if (gaps.some(([a, b]) => z > a - w && z < b + w)) continue;
    for (const t of [tc, PI - tc]) onBody(g, F, z - w / 2, z + w / 2, t - dt, t + dt, [hex(col), emi], { nz: 1, nt: 1, off: 0.01 });
  }
}
// cockpit windshield and side windows on the nose
function windshield(g, F, S, o = {}) {
  const zN = S.zN, nl = S.nose, a = o.a ?? 0.32, b = o.b ?? 0.18, col = [hex(PAINT.cockpit), 0.22];
  const z0 = zN - nl * (o.z0 ?? 0.46), z1 = zN - nl * (o.z1 ?? 0.3);
  const top = PI / 2, sp = o.spread ?? 1;
  onBody(g, F, z0, z1, top - a * sp, top - 0.02, col, { nz: 2, nt: 2, off: 0.012 }); onBody(g, F, z0, z1, top + 0.02, top + a * sp, col, { nz: 2, nt: 2, off: 0.012 });
  if (o.side !== false) for (const s of [1, -1]) { const t0 = top - s * (a * sp + 0.06), t1 = top - s * (a * sp + 0.06 + b * sp); onBody(g, F, z0 - nl * 0.04, z1 - nl * 0.06, Math.min(t0, t1), Math.max(t0, t1), col, { nz: 2, nt: 1, off: 0.012 }); }
}

// ------------------------------------------------------------------ jetliners (narrow-body, wide-body, freighter)
const JET = {
  zN: 12.3, zT: -14.6, R: 1.42, hr: 1.05, fy: 2.82, nose: 3.4, tail: 7.2, tipR: 0.1, droop: 0.18, np: 2.2,
  wing: { z: 2.3, span: 12.55, keys: [[0, 5.2], [0.33, 2.95], [1, 1.1]], sweep: 0.52, yr: -0.74, dih: 0.087, t: [0.15, 0.1] },
  winglet: { h: 1.2, c0: 0.95, c1: 0.36 }, eng: { x: 4.6, r: 0.74, L: 3.2, ahead: 1.7 },
  fin: { z: -8.6, c0: 4.2, c1: 1.5, h: 4.3, sweep: 0.8 }, stab: { z: -10.3, c0: 2.6, c1: 1.0, span: 4.5, sweep: 0.62, dih: 0.1 },
  gear: { x: 2.65, z: -1.75, r: 0.42, nz: 9.4, nr: 0.29, pair: 0.27 },
  win: { z0: -8.5, z1: 8.4, pitch: 0.62, s: 0.2, w: 0.24, h: 0.32 },
  doors: [[8.75, 9.85], [-9.55, -8.55]], exits: [[-1.15, -0.55], [-1.95, -1.35]], band: [-0.42, -0.27], belly: -0.62,
};
const HEAVY = {
  zN: 18, zT: -22, R: 2.05, hr: 1.04, fy: 4.0, nose: 4.9, tail: 10.4, tipR: 0.1, droop: 0.3, np: 2.2,
  wing: { z: 4.0, span: 19.2, keys: [[0, 8.4], [0.3, 4.6], [1, 1.35]], sweep: 0.64, yr: -0.72, dih: 0.1, t: [0.15, 0.1] },
  winglet: null, eng: { x: 6.7, r: 1.16, L: 4.6, ahead: 2.6 },
  fin: { z: -13.4, c0: 6.4, c1: 2.2, h: 6.1, sweep: 0.85 }, stab: { z: -15.8, c0: 4.0, c1: 1.4, span: 7.0, sweep: 0.68, dih: 0.12 },
  gear: { x: 3.4, z: -2.6, r: 0.55, nz: 14.4, nr: 0.38, pair: 0.36, bogie: 3 },
  win: { z0: -14.2, z1: 13.0, pitch: 0.78, s: 0.24, w: 0.32, h: 0.42 },
  doors: [[13.6, 15.0], [5.2, 6.6], [-5.6, -4.2], [-14.9, -13.5]], exits: [], band: [-0.42, -0.28], belly: -0.62,
};
function jetliner(g, S, accent, freighter = false) {
  const prof = linerProf(S), R = S.R, ry = R * S.hr;
  const zW = S.wing.z, tailStart = S.zT + S.tail;
  const zs = zSamples(S, [S.zN - S.nose * 0.62, tailStart + 1.5, -6, -2, 2, 6]);
  const cuts = [S.belly, ...S.band, ...(freighter ? [0.16, 0.3] : [])];
  const ths = angles(24, cuts, 0);
  const navy = '#2E3A5C';
  const liv = (z, s) => {
    if (s < S.belly) return PAINT.belly;
    if (!freighter && s > S.band[0] && s < S.band[1] && z > S.zT + S.tail * 0.55 && z < S.zN - S.nose * 0.6) return accent;
    if (freighter && s > 0.16 && s < 0.3 && z > S.zT + S.tail * 0.5 && z < S.zN - S.nose * 0.55) return navy;
    if (z < S.zT + S.tail * 0.42 && s > -0.1) return accent;   // the tail cone wears the tail colour
    return PAINT.white;
  };
  const F = body(g, prof, zs, ths, liv);
  tailCap(g, F, S.zT, ths, '#6E7278');
  windshield(g, F, S);
  if (!freighter) windowRow(g, F, R, S.win.z0, S.win.z1, S.win.pitch, S.win.s, S.win.w, S.win.h, [...S.doors, ...S.exits]);
  const tDoor0 = Math.asin(-0.5), tDoor1 = Math.asin(0.55);
  for (const [a, b] of S.doors) for (const sd of [1, -1]) { const t0 = sd > 0 ? tDoor0 : PI - tDoor1, t1 = sd > 0 ? tDoor1 : PI - tDoor0; outline(g, F, a, b, t0, t1, 0.05, PAINT.line, R); }
  for (const [a, b] of S.exits) for (const sd of [1, -1]) { const t0 = sd > 0 ? Math.asin(-0.05) : PI - Math.asin(0.45), t1 = sd > 0 ? Math.asin(0.45) : PI - Math.asin(-0.05); outline(g, F, a, b, t0, t1, 0.04, PAINT.line, R); }
  if (freighter) {   // the main-deck cargo door, forward on the left
    const a = S.zN - S.nose - 4.6, b = S.zN - S.nose - 0.6; outline(g, F, a, b, Math.asin(-0.35), Math.asin(0.72), 0.07, '#8E949C', R);
    onBody(g, F, a + 0.1, b - 0.1, Math.asin(-0.33), Math.asin(0.7), '#E9E6DE', { off: 0.006, nz: 3, nt: 3 });
  }
  // wings: straight leading edge, a kinked trailing edge, dihedral, root inside the body
  const W = S.wing, x0 = R * 0.35, y0 = S.fy + ry * W.yr;
  const Pw = {};
  for (const sd of [1, -1]) {
    const root = [sd * x0, y0, zW - x0 * W.sweep], tip = [sd * W.span, y0 + (W.span - x0) * W.dih, zW - W.span * W.sweep];
    Pw[sd] = foil(g, { root, tip, chord: W.keys, thick: (s) => lerp(W.t[0], W.t[1], s), ns: 8, nc: 10, col: (s, c, side) => side > 0 ? (c < 0.07 ? PAINT.edge : PAINT.wing) : PAINT.wingLo });
    const tipLE = Pw[sd](1, 0, 0), tipC = W.keys[W.keys.length - 1][1];
    if (S.winglet) {   // a blended winglet in the tail colour, its root buried in the wing tip
      const wl = S.winglet, r0 = [tipLE[0] - sd * 0.06, tipLE[1] - 0.03, tipLE[2] - tipC * 0.04];
      const P = foil(g, { root: r0, tip: [r0[0] + sd * 0.32, r0[1] + wl.h, r0[2] - wl.h * 0.85], chord: [[0, tipC * 0.92], [1, wl.c1]], thick: 0.09, up: [sd, -0.25, 0], ns: 3, nc: 6, col: () => accent });
      const n = P(0.02, 0.06, 1); g.sph(n[0] + 0.03 * sd, n[1] - 0.04, n[2] + 0.04, 0.16, 0.16, 0.16, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true });
    } else { const n = Pw[sd](1, 0.05, -1); g.sph(n[0], n[1], n[2], 0.22, 0.22, 0.22, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true }); }
  }
  // engines under the wing on pylons
  const E = S.eng;
  for (const sd of [1, -1]) {
    const s = (E.x - x0) / (W.span - x0), le = Pw[sd](s, 0, -1), lo = Pw[sd](s, 0.3, -1);
    const zf = le[2] + E.ahead, cy = lo[1] - E.r * 1.02;
    turbofan(g, sd * E.x, cy, zf, E.L, E.r, { col: PAINT.nacelle, col2: accent });
    foil(g, { root: [sd * E.x, cy + E.r * 0.7, zf - E.L * 0.2], tip: [sd * E.x, lo[1] + 0.35, le[2] + 0.2], chord: [[0, E.L * 0.95], [1, E.L * 0.55]], thick: 0.08, up: [1, 0, 0], ns: 2, nc: 5, col: () => PAINT.nacelle, tipCap: false });
  }
  // fin and tailplane
  const fin = S.fin, fp = prof(fin.z - fin.c0 * 0.4), finRootY = fp.y + fp.ry - 0.18;
  const Pf = foil(g, { root: [0, finRootY, fin.z], tip: [0, finRootY + fin.h, fin.z - fin.h * fin.sweep], chord: [[0, fin.c0], [1, fin.c1]], thick: 0.1, up: [1, 0, 0], ns: 4, nc: 8, col: () => accent });
  for (const sd of [1, -1]) {   // a white disc logo on each side of the fin
    const c = Pf(0.42, 0.42, sd); revolve(g, [c[0] + sd * 0.012, c[1], c[2]], [sd, 0, 0], [[0.004, 0], [0.004, fin.c0 * 0.2], [0, fin.c0 * 0.2]], () => PAINT.white, { seg: 14 });
  }
  const st = S.stab, sty = prof(st.z - st.c0 * 0.4).y;
  for (const sd of [1, -1]) foil(g, { root: [sd * 0.1, sty, st.z], tip: [sd * st.span, sty + st.span * st.dih, st.z - st.span * st.sweep], chord: [[0, st.c0], [1, st.c1]], thick: 0.1, ns: 3, nc: 7, col: (s, c, side) => side > 0 ? PAINT.wing : PAINT.wingLo });
  // landing gear: main legs to the wing, twin wheels (a bogie on the wide-body), nose leg to the belly
  const G = S.gear;
  for (const sd of [1, -1]) {
    const s = (G.x - x0) / (W.span - x0), top = Pw[sd](s, 0.62, -1), axles = G.bogie ? [G.z - G.r * 1.15, G.z, G.z + G.r * 1.15] : [G.z];
    rod(g, [sd * G.x, G.r, G.z], [top[0], top[1] + 0.3, top[2]], G.r * 0.22, PAINT.strut);
    if (G.bogie) rod(g, [sd * G.x, G.r, axles[0] - 0.2], [sd * G.x, G.r, axles[2] + 0.2], G.r * 0.16, PAINT.strut);
    for (const z of axles) { rod(g, [sd * G.x - G.pair - 0.1, G.r, z], [sd * G.x + G.pair + 0.1, G.r, z], G.r * 0.1, PAINT.strut); for (const dx of [-G.pair, G.pair]) wheel(g, [sd * G.x + dx, G.r, z], G.r, G.r * 0.55); }
  }
  const belly = prof(G.nz).y - prof(G.nz).ry;
  rod(g, [0, G.nr, G.nz], [0, belly + 0.4, G.nz - 0.15], G.nr * 0.3, PAINT.strut);
  rod(g, [-G.nr * 0.95, G.nr, G.nz], [G.nr * 0.95, G.nr, G.nz], G.nr * 0.14, PAINT.strut);
  for (const dx of [-G.nr * 0.6, G.nr * 0.6]) wheel(g, [dx, G.nr, G.nz], G.nr, G.nr * 0.5);
  // beacons
  g.sph(0, S.fy + ry - 0.02, zW - 2, 0.28, 0.18, 0.28, '#FF4A3A', { emi: 2, lo: true }); g.sph(0, S.fy - ry + 0.02, zW - 1, 0.28, 0.18, 0.28, '#FF4A3A', { emi: 2, lo: true });
}
// ------------------------------------------------------------------ the ATR-style regional turboprop: high wing, T-tail
function regional(g, accent) {
  const S = { zN: 8.3, zT: -9.3, R: 0.86, hr: 1.06, fy: 1.42, nose: 2.0, tail: 5.8, tipR: 0.14, droop: 0.2, np: 2.0, up: 0.95 };
  const prof = linerProf(S), ry = S.R * S.hr;
  const ths = angles(20, [-0.6, -0.4, -0.26], 0);
  const liv = (z, s) => s < -0.6 ? PAINT.belly : (s > -0.4 && s < -0.26 && z > -4.6 && z < 6.4) ? accent : (z < S.zT + S.tail * 0.45 && s > -0.2) ? accent : PAINT.white;
  const F = body(g, prof, zSamples(S, [-4.6, 6.4, -6]), ths, liv);
  tailCap(g, F, S.zT, ths, '#6E7278');
  windshield(g, F, S, { a: 0.36, b: 0.22, z0: 0.5, z1: 0.32 });
  windowRow(g, F, S.R, -3.9, 5.0, 0.52, 0.26, 0.2, 0.26, [[-5.1, -4.2], [4.6, 5.7]]);
  outline(g, F, -5.1, -4.2, Math.asin(-0.5), Math.asin(0.62), 0.04, PAINT.line, S.R);               // passenger door, rear left
  outline(g, F, 4.65, 5.75, Math.asin(-0.42), Math.asin(0.62), 0.05, PAINT.line, S.R);              // cargo door, front left
  // high wing on a fairing over the cabin
  const wy = S.fy + ry * 0.9, wz = 1.05;
  g.sph(0, S.fy + ry * 0.78, wz - 0.9, 1.55, 0.7, 3.4, PAINT.white);
  const Pw = {};
  for (const sd of [1, -1]) {
    Pw[sd] = foil(g, { root: [0, wy, wz], tip: [sd * 8.9, wy + 0.05, wz - 0.32], chord: [[0, 1.72], [0.42, 1.6], [1, 0.95]], thick: (s) => lerp(0.17, 0.13, s), ns: 8, nc: 9, col: (s, c, side) => side > 0 ? (c < 0.06 ? PAINT.edge : PAINT.wing) : PAINT.wingLo });
    const n = Pw[sd](1, 0.06, 1); g.sph(n[0], n[1], n[2], 0.14, 0.14, 0.14, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true });
    // engine nacelle slung under the wing, a six-blade propeller
    const x = sd * 2.65, s = 2.65 / 8.9, lo = Pw[sd](s, 0.35, -1), le = Pw[sd](s, 0, -1);
    const cy = lo[1] - 0.18, zf = le[2] + 1.35;
    revolve(g, [x, cy, zf], [0, 0, 1], [[0, 0.3], [-0.25, 0.43], [-1.2, 0.46], [-2.6, 0.4], [-3.4, 0.2], [-3.55, 0]], (i) => i === 0 ? PAINT.lip : PAINT.white, { seg: 14, smooth: true, sy: 1.15 });
    revolve(g, [x, cy, zf - 0.02], [0, 0, 1], [[0, 0.3], [0.08, 0.3], [0.45, 0.12], [0.58, 0]], () => PAINT.spinner, { seg: 12, smooth: true });
    prop(g, [x, cy, zf + 0.14], [0, 0, 1], 6, 0.16, 1.27, 0.2, PAINT.prop, { pitch: 0.5, tipCol: PAINT.tipY, phase: 0.2 + sd * 0.3 });
    foil(g, { root: [x, cy + 0.3, zf - 0.6], tip: [x, lo[1] + 0.25, le[2] + 0.1], chord: [[0, 2.0], [1, 1.5]], thick: 0.12, up: [1, 0, 0], ns: 2, nc: 5, col: () => PAINT.white, tipCap: false });
  }
  // T-tail
  const fz = -5.4, fy0 = prof(fz - 1).y + prof(fz - 1).ry - 0.12;
  const Pf = foil(g, { root: [0, fy0, fz], tip: [0, fy0 + 2.55, fz - 1.45], chord: [[0, 2.7], [1, 1.45]], thick: 0.12, up: [1, 0, 0], ns: 4, nc: 8, col: () => accent });
  const top = Pf(1, 0.1, 1);
  for (const sd of [1, -1]) foil(g, { root: [0, top[1] - 0.05, top[2] + 0.12], tip: [sd * 2.4, top[1] + 0.05, top[2] - 0.35], chord: [[0, 1.12], [1, 0.72]], thick: 0.11, ns: 3, nc: 7, col: (s, c, side) => side > 0 ? PAINT.wing : PAINT.wingLo });
  // gear: mains in blister sponsons on the lower fuselage, nose gear under the cockpit
  for (const sd of [1, -1]) {
    g.sph(sd * 0.72, S.fy - ry * 0.62, -0.55, 0.8, 0.85, 3.2, PAINT.white);
    rod(g, [sd * 1.08, 0.34, -0.55], [sd * 0.8, S.fy - ry * 0.55, -0.55], 0.07, PAINT.strut);
    rod(g, [sd * 0.95, 0.34, -0.55], [sd * 1.3, 0.34, -0.55], 0.04, PAINT.strut);
    wheel(g, [sd * 1.17, 0.34, -0.55], 0.34, 0.22);
  }
  rod(g, [0, 0.24, 6.6], [0, prof(6.6).y - prof(6.6).ry + 0.3, 6.5], 0.06, PAINT.strut);
  rod(g, [-0.2, 0.24, 6.6], [0.2, 0.24, 6.6], 0.035, PAINT.strut);
  for (const dx of [-0.14, 0.14]) wheel(g, [dx, 0.24, 6.6], 0.24, 0.12);
  g.sph(0, S.fy + ry * 1.0, -2.0, 0.2, 0.13, 0.2, '#FF4A3A', { emi: 2, lo: true });
}

// ------------------------------------------------------------------ the light business jet: low swept wing, winglets, rear engines, T-tail
function bizjet(g, accent) {
  const S = { zN: 6.6, zT: -7.6, R: 0.8, hr: 1.04, fy: 1.32, nose: 2.6, tail: 4.6, tipR: 0.09, droop: 0.12, np: 1.7 };
  const prof = linerProf(S), ry = S.R * S.hr;
  const ths = angles(20, [-0.62, -0.34, -0.2, -0.14], 0);
  const gold = '#C9A54A';
  const liv = (z, s) => s < -0.62 ? PAINT.belly : (s > -0.34 && s < -0.2 && z > -6 && z < 4.6) ? accent : (s > -0.2 && s < -0.14 && z > -5.5 && z < 4.3) ? gold : PAINT.white;
  const F = body(g, prof, zSamples(S, [-6, -5.5, 4.3, 4.6]), ths, liv);
  tailCap(g, F, S.zT, ths, '#6E7278');
  windshield(g, F, S, { a: 0.4, b: 0.25, z0: 0.42, z1: 0.24 });
  windowRow(g, F, S.R, -1.5, 3.1, 0.66, 0.3, 0.28, 0.32, [], PAINT.glass);
  outline(g, F, 3.9, 4.6, Math.asin(-0.55), Math.asin(0.62), 0.035, PAINT.line, S.R);   // airstair door, front left
  const y0 = S.fy - ry * 0.55, wz = 0.95, x0 = 0.25;
  for (const sd of [1, -1]) {
    const P = foil(g, { root: [sd * x0, y0, wz], tip: [sd * 6.5, y0 + 6.25 * 0.055, wz - 6.25 * 0.33], chord: [[0, 2.5], [1, 0.8]], thick: (s) => lerp(0.13, 0.1, s), ns: 6, nc: 9, col: (s, c, side) => side > 0 ? (c < 0.07 ? PAINT.edge : PAINT.wing) : PAINT.wingLo });
    const t = P(1, 0, 0), r0 = [t[0] - sd * 0.05, t[1] - 0.02, t[2] - 0.03];
    const Wl = foil(g, { root: r0, tip: [r0[0] + sd * 0.22, r0[1] + 0.8, r0[2] - 0.72], chord: [[0, 0.74], [1, 0.32]], thick: 0.09, up: [sd, -0.25, 0], ns: 2, nc: 5, col: () => accent });
    const n = Wl(0.03, 0.05, 1); g.sph(n[0] + sd * 0.03, n[1], n[2], 0.11, 0.11, 0.11, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true });
    // gear under the wing root
    const top = P(0.12, 0.6, -1);
    rod(g, [sd * 1.15, 0.27, -0.75], [top[0], top[1] + 0.2, top[2]], 0.06, PAINT.strut);
    wheel(g, [sd * 1.15, 0.27, -0.75], 0.27, 0.2);
    // a rear engine on a stub pylon from the fuselage
    const ex = sd * (S.R + 0.55), ey = S.fy + 0.3, zf = -2.15;
    turbofan(g, ex, ey, zf, 2.1, 0.38, { seg: 14, col: PAINT.nacelle, col2: PAINT.nacelle });
    foil(g, { root: [sd * 0.3, ey, zf - 0.55], tip: [ex, ey, zf - 0.7], chord: [[0, 1.3], [1, 1.0]], thick: 0.14, up: [0, 1, 0], ns: 2, nc: 5, col: () => PAINT.white, tipCap: false });
  }
  rod(g, [0, 0.2, 5.0], [0, prof(5).y - prof(5).ry + 0.25, 4.95], 0.05, PAINT.strut); wheel(g, [0, 0.2, 5.0], 0.2, 0.14);
  // T-tail
  const fz = -4.75, fy0 = prof(fz - 0.8).y + prof(fz - 0.8).ry - 0.1;
  const Pf = foil(g, { root: [0, fy0, fz], tip: [0, fy0 + 2.0, fz - 1.75], chord: [[0, 2.3], [1, 1.2]], thick: 0.1, up: [1, 0, 0], ns: 4, nc: 8, col: () => accent });
  const top = Pf(1, 0.08, 1);
  for (const sd of [1, -1]) foil(g, { root: [0, top[1] - 0.04, top[2] + 0.05], tip: [sd * 2.25, top[1] + 0.12, top[2] - 0.6], chord: [[0, 1.12], [1, 0.55]], thick: 0.1, ns: 3, nc: 6, col: (s, c, side) => side > 0 ? PAINT.wing : PAINT.wingLo });
  g.sph(0, S.fy + ry, -1.0, 0.16, 0.1, 0.16, '#FF4A3A', { emi: 2, lo: true });
}

// ------------------------------------------------------------------ the GA trainer (Cessna 172 style): high strut-braced wing
const GA_KEYS = [[-4.45, 1.5, 0.07, 0.15], [-3.6, 1.45, 0.15, 0.26], [-2.4, 1.38, 0.28, 0.4], [-1.3, 1.31, 0.45, 0.58], [-0.4, 1.26, 0.55, 0.69],
  [0.6, 1.25, 0.57, 0.71], [1.5, 1.22, 0.56, 0.67], [2.2, 1.16, 0.53, 0.55], [2.75, 1.13, 0.44, 0.44], [3.05, 1.12, 0.31, 0.31]];
function catmull(keys, z, k) {   // smooth interpolation of column k of a keyed table (sorted by z)
  if (z <= keys[0][0]) return keys[0][k]; if (z >= keys[keys.length - 1][0]) return keys[keys.length - 1][k];
  let i = 0; while (keys[i + 1][0] < z) i++;
  const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)], u = (z - p1[0]) / (p2[0] - p1[0]);
  const m1 = (p2[k] - p0[k]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[k] - p1[k]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
  return (2 * u ** 3 - 3 * u * u + 1) * p1[k] + (u ** 3 - 2 * u * u + u) * m1 + (-2 * u ** 3 + 3 * u * u) * p2[k] + (u ** 3 - u * u) * m2;
}
export function gaPlane(g, accent) {
  const prof = (z) => ({ y: catmull(GA_KEYS, z, 1), rx: catmull(GA_KEYS, z, 2), ry: catmull(GA_KEYS, z, 3) });
  const ths = angles(18, [-0.12, 0.04, 0.2, 0.62], 0);
  const zs = [...range(-4.45, 3.05, 22), -0.95, 0.3, 1.15, 1.6, 2.2].sort((a, b) => a - b);
  const liv = (z, s) => (s > -0.12 && s < 0.04 && z < 2.5) ? accent : (z < -3.2 && s > 0.2) ? accent : PAINT.white;
  const F = body(g, prof, zs, ths, liv, { e: 2.8 });
  // close the tail and the cowl front
  surf(g, (k, t) => mix3([0, prof(-4.45).y, -4.45], F(-4.45, t), k), [0, 1], ths, () => PAINT.white, { ref: () => [0, 0, -1], probe: [0.5, 1] });
  surf(g, (k, t) => mix3([0, prof(3.05).y, 3.05], F(3.05, t), k), [0, 1], ths, () => '#3A3F46', { ref: () => [0, 0, 1], probe: [0.5, 1] });
  // windshield, side windows, rear window, door outline
  const glass = [hex(PAINT.cockpit), 0.22], side = [hex(PAINT.glass), 0.3];
  onBody(g, F, 1.0, 1.72, Math.asin(0.6), PI - Math.asin(0.6), glass, { nz: 3, nt: 4 });
  for (const [a, b] of [[0.32, 1.1], [-0.92, 0.22]]) for (const [t0, t1] of [[Math.asin(0.18), Math.asin(0.62)], [PI - Math.asin(0.62), PI - Math.asin(0.18)]]) onBody(g, F, a, b, t0, t1, side, { nz: 2, nt: 2 });
  onBody(g, F, -1.6, -0.98, Math.asin(0.66), PI - Math.asin(0.66), side, { nz: 2, nt: 3 });
  for (const t of [[Math.asin(-0.5), Math.asin(0.68)], [PI - Math.asin(0.68), PI - Math.asin(-0.5)]]) outline(g, F, 0.25, 1.18, t[0], t[1], 0.03, PAINT.line, 0.6);
  // the wing on top of the cabin
  const wy = 1.94, wz = 1.15;
  for (const sd of [1, -1]) {
    const P = foil(g, { root: [0, wy, wz], tip: [sd * 5.5, wy + 0.16, wz - 0.12], chord: [[0, 1.58], [0.45, 1.58], [1, 1.08]], thick: 0.13, ns: 6, nc: 8, col: (s, c, side) => s > 0.9 ? accent : side > 0 ? PAINT.white : '#E2E4E6' });
    const n = P(1, 0.1, 1); g.sph(n[0], n[1] - 0.03, n[2], 0.1, 0.1, 0.1, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true });
    const under = P(0.47, 0.3, -1);
    rod(g, [sd * 0.5, 0.82, 0.55], [under[0], under[1] + 0.04, under[2]], 0.045, '#D2D5D9', { r2: 0.035 });   // strut
    // main gear: spring-steel leg, wheel, wheel pant
    rod(g, [sd * 0.3, 0.66, -0.12], [sd * 1.2, 0.27, -0.12], 0.04, '#B9BEC4');
    wheel(g, [sd * 1.24, 0.27, -0.12], 0.27, 0.14, { seg: 10 });
    g.sph(sd * 1.24, 0.33, -0.08, 0.3, 0.42, 0.86, accent);
  }
  // nose gear and the propeller
  rod(g, [0, 0.22, 2.55], [0, 0.85, 2.35], 0.045, '#B9BEC4'); wheel(g, [0, 0.22, 2.55], 0.22, 0.12, { seg: 10 }); g.sph(0, 0.27, 2.58, 0.24, 0.36, 0.7, accent);
  revolve(g, [0, 1.12, 3.03], [0, 0, 1], [[0, 0.24], [0.18, 0.2], [0.38, 0.08], [0.46, 0]], () => accent, { seg: 12, smooth: true });
  prop(g, [0, 1.12, 3.12], [0, 0, 1], 2, 0.12, 0.95, 0.15, PAINT.prop, { pitch: 0.45, phase: 0.7, tipCol: PAINT.tipY });
  // tail: tailplane and fin
  const tz = -3.2;
  for (const sd of [1, -1]) foil(g, { root: [0, 1.42, tz], tip: [sd * 1.72, 1.44, tz - 0.15], chord: [[0, 0.95], [1, 0.62]], thick: 0.1, ns: 3, nc: 6, col: (s, c, side) => side > 0 ? PAINT.white : '#E2E4E6' });
  foil(g, { root: [0, 1.6, -2.8], tip: [0, 2.72, -3.95], chord: [[0, 1.4], [1, 0.62]], thick: 0.1, up: [1, 0, 0], ns: 3, nc: 7, col: () => accent });
  g.sph(0, 2.68, -4.1, 0.08, 0.08, 0.08, '#FFFFFF', { emi: 1.8, lo: true });
}

// ------------------------------------------------------------------ the FreightLine feeder freighter (Sherpa style): square-ish body, strut-braced high wing, twin fins
function sherpa(g, accent) {
  const navy = '#2E3A5C';
  const prof = (z) => {
    if (z > 5.9) { const t = (8.45 - z) / 2.55, k = Math.pow(Math.max(0, 1 - Math.pow(1 - t, 2.4)), 1 / 2.4); return { y: 2.0 - 0.38 * (1 - t) * (1 - t), rx: 1.2 * Math.max(0.0, k), ry: 1.25 * Math.max(0, k) }; }
    if (z < -4.6) { const t = (z + 10.2) / 5.6, k = 0.3 + 0.7 * (1 - Math.pow(1 - t, 2)); return { y: 2.0 + 1.25 * (1 - k) * 0.95, rx: 1.2 * lerp(0.55, 1, k), ry: 1.25 * k }; }
    return { y: 2.0, rx: 1.2, ry: 1.25 };
  };
  const ths = angles(20, [-0.62, -0.25, 0.3, 0.4], PI / 20);
  const liv = (z, s) => (s > -0.62 && s < -0.25 && z > -8 && z < 6.2) ? accent : (s > 0.3 && s < 0.4 && z > -7.5 && z < 6.0) ? navy : (s < -0.62) ? PAINT.belly : PAINT.white;
  const zs = [...range(-10.2, -4.6, 10), ...range(-4.6, 5.9, 5), ...range(5.9, 8.45, 10), -8, -7.5, 6.0, 6.2].sort((a, b) => a - b);
  const F = body(g, prof, [...new Set(zs.map(v => +v.toFixed(4)))], ths, liv, { e: 3.4 });
  surf(g, (k, t) => mix3([0, prof(-10.2).y, -10.2], F(-10.2, t), k), [0, 1], ths, () => '#D9D5CC', { ref: () => [0, 0, -1], probe: [0.5, 1] });
  const S = { zN: 8.45, nose: 2.55 };
  windshield(g, F, S, { a: 0.42, b: 0.3, z0: 0.62, z1: 0.38 });
  outline(g, F, -3.4, -0.6, Math.asin(-0.6), Math.asin(0.55), 0.07, '#8E949C', 1.2);   // big cargo door, rear left
  outline(g, F, 4.3, 5.2, PI - Math.asin(0.55), PI - Math.asin(-0.55), 0.05, PAINT.line, 1.2);   // crew door, front right
  // high wing on top, strut-braced, constant chord
  const wy = 3.22, wz = 1.95;
  for (const sd of [1, -1]) {
    const P = foil(g, { root: [0, wy, wz], tip: [sd * 9.4, wy + 0.12, wz], chord: [[0, 2.15], [1, 2.15]], thick: 0.15, ns: 7, nc: 8, col: (s, c, side) => side > 0 ? (c < 0.06 ? PAINT.edge : PAINT.wing) : PAINT.wingLo });
    const n = P(1, 0.08, 1); g.sph(n[0], n[1], n[2], 0.15, 0.15, 0.15, sd > 0 ? PAINT.red : PAINT.green, { emi: 1.8, lo: true });
    // engine nacelle on the leading edge, five-blade propeller
    const x = sd * 3.9, s = 3.9 / 9.4, lo = P(s, 0.3, -1), cy = lo[1] + 0.05, zf = wz + 1.9;
    revolve(g, [x, cy, zf], [0, 0, 1], [[0, 0.28], [-0.2, 0.4], [-1.6, 0.42], [-2.9, 0.32], [-3.8, 0.12], [-3.9, 0]], (i) => i === 0 ? PAINT.lip : PAINT.white, { seg: 14, smooth: true });
    revolve(g, [x, cy, zf - 0.02], [0, 0, 1], [[0, 0.28], [0.08, 0.28], [0.4, 0.1], [0.5, 0]], () => accent, { seg: 12, smooth: true });
    prop(g, [x, cy, zf + 0.12], [0, 0, 1], 5, 0.14, 1.38, 0.22, PAINT.prop, { pitch: 0.5, tipCol: PAINT.tipY });
    // struts from the gear sponson to the wing, the sponson, the main wheel
    const under = P(0.33, 0.35, -1);
    g.sph(sd * 1.18, 0.95, 0.7, 0.9, 0.95, 2.8, PAINT.white);
    rod(g, [sd * 1.45, 1.05, 0.75], [under[0], under[1] + 0.05, under[2]], 0.07, '#C9CDD2');
    rod(g, [sd * 1.2, 0.42, 0.7], [sd * 1.75, 0.42, 0.7], 0.05, PAINT.strut);
    wheel(g, [sd * 1.62, 0.42, 0.7], 0.42, 0.26);
  }
  // nose gear
  rod(g, [0, 0.3, 6.5], [0, prof(6.5).y - prof(6.5).ry + 0.3, 6.4], 0.07, PAINT.strut); wheel(g, [0, 0.3, 6.5], 0.3, 0.18);
  // tail: tailplane across the top of the tail with a fin at each tip
  const ty = prof(-8.6).y + prof(-8.6).ry * 0.6, tz = -7.95;
  foil(g, { root: [-3.5, ty, tz], tip: [3.5, ty, tz], chord: [[0, 1.65], [1, 1.65]], thick: 0.12, ns: 8, nc: 7, col: (s, c, side) => side > 0 ? PAINT.wing : PAINT.wingLo, rootCap: true });
  for (const sd of [1, -1]) {
    foil(g, { root: [sd * 3.3, ty - 0.85, tz + 0.1], tip: [sd * 3.3, ty + 1.75, tz - 0.25], chord: [[0, 1.85], [1, 1.35]], thick: 0.1, up: [1, 0, 0], ns: 3, nc: 7, col: () => navy, rootCap: true });
  }
  g.sph(0, 3.25, -1.0, 0.2, 0.14, 0.2, '#FF4A3A', { emi: 2, lo: true });
}

// ------------------------------------------------------------------ entry point
export function planeInto(m, cls, accent) {
  const g = new MB();
  if (cls === 'ga') gaPlane(g, accent);
  else if (cls === 'biz') bizjet(g, accent);
  else if (cls === 'cargoR') sherpa(g, accent);
  else if (cls === 'regional') regional(g, accent);
  else if (cls === 'heavy') jetliner(g, HEAVY, accent);
  else if (cls === 'cargoJ') jetliner(g, JET, accent, true);
  else jetliner(g, JET, accent);
  return appendInto(m, g);
}
