// Low-poly shaped cars & airport service vehicles built on MeshBuilder (`MB`),
// matching the lofted/curved `planes.js` style and grounded physical connections.
import { MB, hex, shade, mix } from '../engine/mesh.js';
import { trs, mul, normalMat } from '../engine/math.js';
// merge that respects the target mesh's base transform (MB.merge ignores it)
function mergeB(m, g) {
  const M = m.base; if (!M) return m.merge(g);
  const nm = normalMat(M);
  for (let i = 0; i < g.p.length; i += 3) {
    const x = g.p[i], y = g.p[i + 1], z = g.p[i + 2];
    m.p.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
    const nx = g.n[i], ny = g.n[i + 1], nz = g.n[i + 2];
    const a = nm[0] * nx + nm[1] * ny + nm[2] * nz, b = nm[3] * nx + nm[4] * ny + nm[5] * nz, c = nm[6] * nx + nm[7] * ny + nm[8] * nz, l = Math.hypot(a, b, c) || 1;
    m.n.push(a / l, b / l, c / l); m.c.push(g.c[i], g.c[i + 1], g.c[i + 2]);
  }
  for (let i = 0; i < g.e.length; i++) m.e.push(g.e[i]);
  return m;
}

const TAU = Math.PI * 2;
const PI = Math.PI;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const smul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const vnorm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
const cosGrid = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos(i / n * PI)) / 2);
const colOf = (c) => typeof c === 'string' ? [hex(c), 0] : Array.isArray(c[0]) ? [c[0], c[1] || 0] : [c, 0];

const PAL = {
  white: '#F2F4F7',
  dark: '#252930',
  tire: '#191A1D',
  rim: '#B8BEC6',
  glass: '#334E6B',
  glassDark: '#233447',
  gold: '#E3B336',
  orange: '#EB781E',
  blue: '#2F68B8',
  headlight: '#FFF3CC',
  taillight: '#E6271C',
  amber: '#FF9A1F',
  strobe: '#4694FF',
  cargoA: '#C28B52',
  cargoB: '#B17B45',
  cargoC: '#D19D63',
  tank: '#F3CD3C',
  tankBand: '#D9A821',
  deiceTank: '#4FA3C9',
  steel: '#8C949E',
};

// ------------------------------------------------------------------ surface, loft & tri() helpers
function emitTri(g, a, b, c, na, nb, nc, col, emi) {
  const ar = cross(sub(b, a), sub(c, a));
  if (vlen(ar) < 1e-12) return;
  g.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  g.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  for (let i = 0; i < 3; i++) { g.c.push(col[0], col[1], col[2]); g.e.push(emi); }
}

// Flat-ish or smooth-shaded quad via g.tri() / outward normal
function faceQuad(g, a, b, c, d, col, emi = 0, refPt = null) {
  const [col3, e0] = colOf(col);
  const em = emi || e0;
  let n = vnorm(cross(sub(b, a), sub(c, a)));
  if (refPt) {
    const ctr = smul(add(add(a, b), add(c, d)), 0.25);
    if (dot(n, sub(ctr, refPt)) < 0) n = smul(n, -1);
  }
  const cArr = [col3, col3, col3];
  g.tri(a, b, c, ...cArr);
  g.tri(a, c, d, ...cArr);
  // Ensure emissive is set on the just-pushed 6 vertices
  const start = g.e.length - 6;
  for (let i = 0; i < 6; i++) g.e[start + i] = em;
}

// Closed hexahedron from 8 corners using g.tri()
function box8(g, P8, col, emi = 0) {
  const [col3, e0] = colOf(col);
  const em = emi || e0;
  const ctr = smul(P8.reduce((acc, p) => add(acc, p), [0, 0, 0]), 1 / 8);
  const faces = [
    [0, 1, 2, 3], [4, 5, 6, 7],
    [0, 1, 5, 4], [1, 2, 6, 5],
    [2, 3, 7, 6], [3, 0, 4, 7],
  ];
  for (const f of faces) {
    const [a, b, c, d] = f.map(i => P8[i]);
    const fc = smul(add(add(a, b), add(c, d)), 0.25);
    let n = vnorm(cross(sub(b, a), sub(d, a)));
    if (dot(n, sub(fc, ctr)) < 0) n = smul(n, -1);
    const nArr = [n, n, n];
    emitTri(g, a, b, c, ...nArr, col3, em);
    emitTri(g, a, c, d, ...nArr, col3, em);
  }
}

// Oriented box along axis p0 -> p1 with width w and height h, using tri()
function beamBetween(g, p0, p1, w, h, col, emi = 0) {
  const axis = sub(p1, p0);
  const L = vlen(axis);
  if (L < 1e-5) return;
  const k = smul(axis, 1 / L);
  const refUp = Math.abs(k[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  const u = vnorm(cross(refUp, k));
  const v = vnorm(cross(k, u));
  const hw = w * 0.5, hh = h * 0.5;
  const pt = (base, a, b) => add(base, add(smul(u, a), smul(v, b)));
  box8(g, [
    pt(p0, -hw, -hh), pt(p0, hw, -hh), pt(p0, hw, hh), pt(p0, -hw, hh),
    pt(p1, -hw, -hh), pt(p1, hw, -hh), pt(p1, hw, hh), pt(p1, -hw, hh),
  ], col, emi);
}

function surf(g, F, us, vs, col, o = {}) {
  const nu = us.length, nv = vs.length;
  const du = Math.abs(us[nu - 1] - us[0]) * 2e-4 || 1e-4;
  const dv = Math.abs(vs[nv - 1] - vs[0]) * 2e-4 || 1e-4;
  const nAt = (u, v) => cross(sub(F(u + du, v), F(u - du, v)), sub(F(u, v + dv), F(u, v - dv)));
  const corner = (i, j, ci, cj) => {
    let u = us[i], v = vs[j];
    if (o.hardU) u = lerp(us[ci], us[ci + 1], i === ci ? 0.01 : 0.99);
    if (o.hardV) v = lerp(vs[cj], vs[cj + 1], j === cj ? 0.01 : 0.99);
    let n = nAt(u, v);
    if (vlen(n) < 1e-9) n = nAt(lerp(us[ci], us[ci + 1], i === ci ? 0.1 : 0.9), lerp(vs[cj], vs[cj + 1], 0.5));
    return vnorm(n);
  };
  const pu = o.probe ? o.probe[0] : lerp(us[0], us[nu - 1], 0.5);
  const pv = o.probe ? o.probe[1] : lerp(vs[0], vs[nv - 1], 0.37);
  const pn = nAt(pu, pv);
  const sign = o.ref && dot(pn, o.ref(F(pu, pv), pu, pv)) < 0 ? -1 : 1;
  const P = us.map(u => vs.map(v => F(u, v)));
  const smooth = !o.hardU && !o.hardV;
  const NC = smooth ? us.map((_, i) => vs.map((_, j) => smul(corner(i, j, Math.min(i, nu - 2), Math.min(j, nv - 2)), sign))) : null;
  const cn = (i, j, ci, cj) => smooth && vlen(NC[i][j]) > 0.5 ? NC[i][j] : smul(corner(i, j, ci, cj), sign);
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const [c, emi] = colOf(col((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2, i, j));
    const n00 = cn(i, j, i, j), n10 = cn(i + 1, j, i, j), n11 = cn(i + 1, j + 1, i, j), n01 = cn(i, j + 1, i, j);
    emitTri(g, P[i][j], P[i + 1][j], P[i + 1][j + 1], n00, n10, n11, c, emi);
    emitTri(g, P[i][j], P[i + 1][j + 1], P[i][j + 1], n00, n11, n01, c, emi);
  }
  return F;
}

function angles(seg, sinCuts = [], phase = 0) {
  const a = new Set();
  for (let j = 0; j < seg; j++) a.add(+(phase + j / seg * TAU).toFixed(6));
  for (const s of sinCuts) {
    const t = Math.asin(clamp(s, -1, 1));
    for (const x of [t, PI - t]) a.add(+(((x % TAU) + TAU) % TAU).toFixed(6));
  }
  const out = [...a].map(x => ((x - phase) % TAU + TAU) % TAU + phase).sort((p, q) => p - q);
  const merged = [];
  for (const x of out) if (!merged.length || x - merged[merged.length - 1] > 0.004) merged.push(x);
  merged.push(merged[0] + TAU);
  return merged;
}

// Lofted vehicle body along z: prof(z) -> { y, rx, ry }, superellipse exponent e
function loftBody(g, prof, zs, ths, col, o = {}) {
  const e = o.e || 2.6, cx = o.cx || 0;
  const se = (t) => {
    const c = Math.cos(t), s = Math.sin(t);
    if (e === 2) return [c, s];
    return [Math.sign(c) * Math.pow(Math.abs(c), 2 / e), Math.sign(s) * Math.pow(Math.abs(s), 2 / e)];
  };
  const F = (z, t) => {
    const p = prof(z), q = se(t);
    return [cx + p.rx * q[0], p.y + p.ry * q[1], z];
  };
  F.prof = prof; F.cx = cx;
  surf(g, F, zs, ths, (z, t) => col(z, Math.sin(t), Math.cos(t)), {
    hardU: !!o.hardU,
    ref: (p, z) => [p[0] - cx, p[1] - prof(z).y, 0],
    probe: [zs[Math.floor(zs.length / 2)], 0.35],
  });
  return F;
}

function capEnd(g, F, zEnd, ths, dirZ, col) {
  const p = F.prof(zEnd);
  const c = [F.cx, p.y, zEnd];
  surf(g, (k, t) => mix3(c, F(zEnd, t), k), [0, 1], ths, () => col, { ref: () => [0, 0, dirZ], probe: [0.5, 0.8] });
}

function bodyNormal(F, z, t) {
  const d = 1e-3;
  const n = vnorm(cross(sub(F(z + d, t), F(z - d, t)), sub(F(z, t + d), F(z, t - d))));
  const p = F(z, t), r = [p[0] - F.cx, p[1] - F.prof(z).y, 0];
  return dot(n, r) < 0 ? smul(n, -1) : n;
}

// Skin patch offset slightly outward along the body surface
function onSkin(g, F, z0, z1, t0, t1, col, o = {}) {
  const off = o.off ?? 0.012, nz = o.nz || 2, nt = o.nt || 2;
  const G = (z, t) => add(F(z, t), smul(bodyNormal(F, z, t), off));
  surf(g, G, range(z0, z1, nz), range(t0, t1, nt), () => col, { ref: (p, z, t) => bodyNormal(F, z, t) });
}

// Four thin strips forming a door/panel seam on the body
function seamRect(g, F, z0, z1, t0, t1, w, col, R) {
  const dt = w / Math.max(0.25, R);
  onSkin(g, F, z0, z1, t0 - dt / 2, t0 + dt / 2, col, { nt: 1, off: 0.008 });
  onSkin(g, F, z0, z1, t1 - dt / 2, t1 + dt / 2, col, { nt: 1, off: 0.008 });
  onSkin(g, F, z0 - w / 2, z0 + w / 2, t0, t1, col, { nz: 1, off: 0.008 });
  onSkin(g, F, z1 - w / 2, z1 + w / 2, t0, t1, col, { nz: 1, off: 0.008 });
}

// Smoothly shaped greenhouse/cabin cap using lofted stations along z
function cabinLoft(g, stations, col, o = {}) {
  const col0 = col; col = typeof col0 === 'function' ? col0 : () => col0;
  const e = o.e || 2.8, cx = o.cx || 0;
  const se = (t) => {
    const c = Math.cos(t), s = Math.sin(t);
    return [Math.sign(c) * Math.pow(Math.abs(c), 2 / e), Math.sign(s) * Math.pow(Math.abs(s), 2 / e)];
  };
  const n = stations.length;
  const prof = (u) => {
    u = clamp(u, 0, n - 1);
    const i = Math.min(Math.floor(u), n - 2), f = u - i;
    const a = stations[i], b = stations[i + 1];
    return {
      z: lerp(a.z, b.z, f),
      y: lerp(a.y, b.y, f),
      rx: lerp(a.rx, b.rx, f),
      ry: lerp(a.ry, b.ry, f),
    };
  };
  const F = (u, t) => {
    const p = prof(u), q = se(t);
    return [cx + p.rx * q[0], p.y + p.ry * q[1], p.z];
  };
  const ths = o.ths || range(-0.12, PI + 0.12, o.seg || 12);
  surf(g, F, range(0, n - 1, o.nu || (n - 1) * 2), ths, (u, t) => col(prof(u).z, Math.sin(t), Math.cos(t), u, t), {
    ref: (p, u) => { const pr = prof(u); return [p[0] - cx, p[1] - pr.y, 0]; },
    probe: [(n - 1) * 0.5, PI * 0.5],
  });
  return F;
}

function basisOf(dir) {
  const k = vnorm(dir);
  const e1 = Math.abs(k[1]) > 0.95 ? [1, 0, 0] : vnorm(cross([0, 1, 0], k));
  const e2 = cross(k, e1);
  return [k, e1, e2];
}

function revolve(g, c, dir, pts, col, o = {}) {
  const [k, e1, e2] = basisOf(dir), n = pts.length, seg = o.seg || 14, phase = o.phase || 0;
  const prof = (u) => {
    u = clamp(u, 0, n - 1);
    const i = Math.min(Math.floor(u), n - 2), f = u - i;
    return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
  };
  const sy = o.sy || 1;
  const F = (u, th) => {
    const [t, r] = prof(u), a = r * Math.cos(th), b = r * Math.sin(th) * sy;
    return [c[0] + k[0] * t + e1[0] * a + e2[0] * b, c[1] + k[1] * t + e1[1] * a + e2[1] * b, c[2] + k[2] * t + e1[2] * a + e2[2] * b];
  };
  let im = 0;
  for (let i = 0; i < n; i++) if (pts[i][1] > pts[im][1]) im = i;
  const cand = [im - 1, im].filter(i => i >= 0 && i < n - 1).sort((a, b) =>
    Math.abs(pts[a + 1][1] - pts[a][1]) / (Math.abs(pts[a + 1][0] - pts[a][0]) + 1e-6) -
    Math.abs(pts[b + 1][1] - pts[b][1]) / (Math.abs(pts[b + 1][0] - pts[b][0]) + 1e-6)
  );
  const pu = (cand[0] ?? 0) + 0.5;
  surf(g, F, [...Array(n).keys()], range(phase, phase + TAU, seg), (u, th) => col(Math.floor(u), th), {
    hardU: !o.smooth,
    probe: [pu, phase + 0.4],
    ref: (p, u) => sub(p, add(c, smul(k, prof(u)[0]))),
  });
  return F;
}

// Grounded wheel assembly with tire, recessed rim, and hubcap (bottom sits right on y = groundY)
function carWheel(g, x, z, r, w, o = {}) {
  const groundY = o.groundY ?? 0;
  const cy = groundY + r;
  const seg = o.seg || 12;
  const rimCol = o.rim || PAL.rim;
  const tireCol = o.tire || PAL.tire;
  const pts = [
    [0, 0],
    [0, r * 0.58],
    [w * 0.08, r * 0.92],
    [w * 0.22, r],
    [w * 0.78, r],
    [w * 0.92, r * 0.92],
    [w, r * 0.58],
    [w, 0],
  ];
  revolve(g, [x - w / 2, cy, z], [1, 0, 0], pts, (i) => (i === 0 || i === 6) ? rimCol : tireCol, { seg, smooth: true });
  const side = x >= 0 ? 1 : -1;
  g.cyl(x + side * (w * 0.46), cy, z, r * 1.12, w * 0.08, rimCol, { axis: 'x', seg });
  g.cyl(x + side * (w * 0.50), cy, z, r * 0.42, w * 0.06, shade(rimCol, 0.72), { axis: 'x', seg: 8 });
}

// Raised wheel arch flare hugging the upper half of a wheel on the body flank
function wheelArch(g, sx, z, r, flareW, flareH, col, bodyEdgeX) {
  const seg = 8;
  const inX = bodyEdgeX * 0.85;
  const outX = sx * (Math.abs(bodyEdgeX) + flareW);
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * PI;
    const pz = z + Math.cos(a) * (r + flareW * 0.65);
    const py = Math.max(0.06, r + Math.sin(a) * (r + flareH * 0.45));
    pts.push([pz, py]);
  }
  for (let i = 0; i < seg; i++) {
    const [z0, y0] = pts[i], [z1, y1] = pts[i + 1];
    const h0 = Math.max(0.08, y0 * 0.42), h1 = Math.max(0.08, y1 * 0.42);
    const A = [inX, y0 - h0 * 0.5, z0], B = [outX, y0 - h0 * 0.5, z0];
    const C = [outX, y1 - h1 * 0.5, z1], D = [inX, y1 - h1 * 0.5, z1];
    const E = [inX, y0 + h0 * 0.5, z0], Fp = [outX, y0 + h0 * 0.5, z0];
    const Gp = [outX, y1 + h1 * 0.5, z1], H = [inX, y1 + h1 * 0.5, z1];
    box8(g, [A, B, Fp, E, D, C, Gp, H], col);
  }
}

// Side mirror with stalk anchored directly into the body flank
function sideMirror(g, sx, y, z, col, dk, anchorX = 0.85) {
  const pRoot = [sx * anchorX, y - 0.03, z];
  const pElbow = [sx * (anchorX + 0.14), y - 0.01, z - 0.02];
  const pHead = [sx * (anchorX + 0.22), y + 0.03, z - 0.04];
  beamBetween(g, pRoot, pElbow, 0.04, 0.04, dk);
  g.sph(pHead[0], pHead[1], pHead[2], 0.16, 0.13, 0.24, col, { lo: true });
}

// Lightbar mounted on two stanchion brackets that meet the roof
function roofLightbar(g, yRoof, z, w, h, d, col, emi = 1.0, bracketCol = PAL.dark) {
  const cy = yRoof + 0.06 + h * 0.5;
  for (const sx of [-1, 1]) {
    beamBetween(g, [sx * (w * 0.34), yRoof - 0.02, z], [sx * (w * 0.34), cy, z], 0.07, 0.08, bracketCol);
  }
  g.box(0, cy, z, w, h, d, col, { emi });
}

// Bumper anchored into chassis/body ends
function bumper(g, z, y, w, h, d, col, trimCol = PAL.dark) {
  const signZ = Math.sign(z) || 1;
  g.box(0, y - h * 0.45, z - signZ * d * 0.15, w * 0.92, h * 0.85, d * 0.8, trimCol);
  g.box(0, y - h * 0.45, z, w, h, d, trimCol);
  g.box(0, y - h * 0.12, z + signZ * (d * 0.14), w * 0.98, h * 0.52, d * 0.82, col);
}

// ------------------------------------------------------------------ road cars (kind: 0 sedan, 1 SUV, 2 pickup, 3 hatchback)
function buildCar(color, kind = 0) {
  const g = new MB();
  const c = hex(color);
  const dk = shade(c, 0.68);
  const lt = shade(c, 1.12);
  const glass = [hex(PAL.glass), 0.28];
  const glassRear = [hex(PAL.glassDark), 0.22];

  const isTruck = kind === 2;
  const isSuv = kind === 1;
  const isHatch = kind === 3;

  const zFront = isTruck ? 2.55 : 2.04;
  const zRear = isTruck ? -2.55 : -2.04;
  const halfW = isTruck ? 0.98 : isSuv ? 0.96 : 0.93;
  const wheelR = isTruck ? 0.41 : isSuv ? 0.38 : isHatch ? 0.34 : 0.35;
  const wheelW = isTruck ? 0.28 : isSuv ? 0.26 : 0.22;
  const fWheelZ = isTruck ? 1.62 : 1.32;
  const rWheelZ = isTruck ? -1.55 : -1.32;

  const sillY = wheelR * 0.62;
  const bodyBotY = wheelR * 0.78;
  const beltY = isTruck ? 1.12 : isSuv ? 1.06 : isHatch ? 0.98 : 0.94;

  const bodyStations = isTruck ? [
    [-2.52, bodyBotY + 0.36, halfW * 0.97, 0.36],
    [-2.25, bodyBotY + 0.37, halfW, 0.37],
    [-0.45, bodyBotY + 0.37, halfW, 0.37],
    [0.35, bodyBotY + 0.36, halfW * 0.99, 0.36],
    [1.35, bodyBotY + 0.33, halfW * 0.97, 0.33],
    [2.25, bodyBotY + 0.28, halfW * 0.94, 0.28],
    [2.54, bodyBotY + 0.24, halfW * 0.86, 0.24],
  ] : isSuv ? [
    [-2.02, bodyBotY + 0.34, halfW * 0.96, 0.34],
    [-1.70, bodyBotY + 0.35, halfW, 0.35],
    [-0.20, bodyBotY + 0.35, halfW, 0.35],
    [1.05, bodyBotY + 0.33, halfW * 0.98, 0.33],
    [1.78, bodyBotY + 0.27, halfW * 0.95, 0.27],
    [2.03, bodyBotY + 0.23, halfW * 0.86, 0.23],
  ] : [
    [-2.03, bodyBotY + 0.31, halfW * 0.94, 0.31],
    [-1.65, bodyBotY + 0.32, halfW, 0.32],
    [0.0, bodyBotY + 0.32, halfW, 0.32],
    [1.15, bodyBotY + 0.30, halfW * 0.98, 0.30],
    [1.78, bodyBotY + 0.25, halfW * 0.94, 0.25],
    [2.03, bodyBotY + 0.21, halfW * 0.85, 0.21],
  ];

  const prof = (z) => {
    const n = bodyStations.length;
    if (z <= bodyStations[0][0]) { const s = bodyStations[0]; return { y: s[1], rx: s[2], ry: s[3] }; }
    if (z >= bodyStations[n - 1][0]) { const s = bodyStations[n - 1]; return { y: s[1], rx: s[2], ry: s[3] }; }
    let i = 0;
    while (i < n - 2 && bodyStations[i + 1][0] < z) i++;
    const a = bodyStations[i], b = bodyStations[i + 1];
    const t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    const sm = t * t * (3 - 2 * t);
    return { y: lerp(a[1], b[1], sm), rx: lerp(a[2], b[2], sm), ry: lerp(a[3], b[3], sm) };
  };

  const zs = [...new Set([
    ...range(bodyStations[0][0], bodyStations[bodyStations.length - 1][0], 14),
    fWheelZ - wheelR * 1.15, fWheelZ + wheelR * 1.15,
    rWheelZ - wheelR * 1.15, rWheelZ + wheelR * 1.15,
  ])].sort((a, b) => a - b);

  const ths = angles(18, [-0.35, 0.35], 0);
  const F = loftBody(g, prof, zs, ths, (z, sinT) => {
    if (sinT < -0.55) return dk;
    if (sinT > 0.45 && z > 0.95) return lt;
    return c;
  }, { e: 3.1 });

  capEnd(g, F, bodyStations[bodyStations.length - 1][0], ths, 1, dk);
  capEnd(g, F, bodyStations[0][0], ths, -1, dk);

  g.box(0, sillY * 0.65, (fWheelZ + rWheelZ) * 0.5, halfW * 1.82, sillY * 0.75, Math.abs(fWheelZ - rWheelZ) + wheelR * 1.4, dk);

  if (isTruck) {
    const cabStations = [
      { z: -0.65, y: beltY + 0.24, rx: halfW * 0.84, ry: 0.28 },
      { z: -0.10, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.32 },
      { z: 0.65, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.32 },
      { z: 1.28, y: beltY + 0.16, rx: halfW * 0.82, ry: 0.18 },
    ];
    cabinLoft(g, cabStations, (z, sinT) => sinT > 0.72 ? lt : c, { e: 2.8, seg: 12 });
    onSkin(g, F, 0.62, 1.22, Math.asin(0.56), PI - Math.asin(0.56), glass, { nz: 2, nt: 3, off: 0.015 });
    for (const sx of [1, -1]) {
      const t0 = sx > 0 ? Math.asin(0.28) : PI - Math.asin(0.62);
      const t1 = sx > 0 ? Math.asin(0.62) : PI - Math.asin(0.28);
      onSkin(g, F, -0.45, 0.58, t0, t1, glass, { nz: 2, nt: 2, off: 0.015 });
    }
    const bedZ0 = -2.46, bedZ1 = -0.68, bedFloorY = beltY - 0.14;
    g.box(0, bedFloorY, (bedZ0 + bedZ1) * 0.5, halfW * 1.62, 0.08, bedZ1 - bedZ0, PAL.dark);
    for (const sx of [1, -1]) {
      g.box(sx * (halfW * 0.86), (bedFloorY + beltY) * 0.5, (bedZ0 + bedZ1) * 0.5, 0.14, beltY - bedFloorY + 0.04, bedZ1 - bedZ0, c);
    }
    g.box(0, (bedFloorY + beltY) * 0.5, bedZ0 + 0.06, halfW * 1.78, beltY - bedFloorY + 0.04, 0.12, c);
  } else {
    const cabStations = isSuv ? [
      { z: -1.88, y: beltY + 0.24, rx: halfW * 0.82, ry: 0.27 },
      { z: -1.20, y: beltY + 0.33, rx: halfW * 0.89, ry: 0.34 },
      { z: 0.20, y: beltY + 0.34, rx: halfW * 0.90, ry: 0.34 },
      { z: 0.95, y: beltY + 0.26, rx: halfW * 0.86, ry: 0.27 },
      { z: 1.48, y: beltY + 0.12, rx: halfW * 0.78, ry: 0.13 },
    ] : isHatch ? [
      { z: -1.86, y: beltY + 0.20, rx: halfW * 0.80, ry: 0.23 },
      { z: -1.05, y: beltY + 0.31, rx: halfW * 0.88, ry: 0.32 },
      { z: 0.25, y: beltY + 0.32, rx: halfW * 0.89, ry: 0.32 },
      { z: 0.95, y: beltY + 0.23, rx: halfW * 0.84, ry: 0.24 },
      { z: 1.46, y: beltY + 0.10, rx: halfW * 0.76, ry: 0.11 },
    ] : [
      { z: -1.45, y: beltY + 0.14, rx: halfW * 0.76, ry: 0.16 },
      { z: -0.82, y: beltY + 0.29, rx: halfW * 0.87, ry: 0.30 },
      { z: 0.25, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.30 },
      { z: 0.92, y: beltY + 0.22, rx: halfW * 0.83, ry: 0.23 },
      { z: 1.44, y: 0.10, rx: halfW * 0.75, ry: 0.11 },
    ];

    cabinLoft(g, cabStations, (z, sinT) => sinT > 0.75 ? lt : c, { e: 2.75, seg: 12 });

    const wsZ0 = isSuv ? 0.92 : 0.88;
    const wsZ1 = isSuv ? 1.42 : 1.38;
    onSkin(g, F, wsZ0, wsZ1, Math.asin(0.55), PI - Math.asin(0.55), glass, { nz: 2, nt: 3, off: 0.015 });

    const sideZ0 = isSuv ? -1.45 : isHatch ? -1.35 : -0.95;
    const sideZ1 = 0.78;
    for (const sx of [1, -1]) {
      const tA = sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.62);
      const tB = sx > 0 ? Math.asin(0.62) : PI - Math.asin(0.26);
      onSkin(g, F, sideZ0, sideZ1, tA, tB, glass, { nz: 3, nt: 2, off: 0.015 });
    }

    const rwZ0 = isSuv ? -1.82 : isHatch ? -1.78 : -1.38;
    const rwZ1 = isSuv ? -1.25 : isHatch ? -1.15 : -0.88;
    onSkin(g, F, rwZ0, rwZ1, Math.asin(0.56), PI - Math.asin(0.56), glassRear, { nz: 2, nt: 3, off: 0.015 });
  }

  for (const sx of [1, -1]) {
    const tLow = sx > 0 ? Math.asin(-0.32) : PI - Math.asin(0.45);
    const tHigh = sx > 0 ? Math.asin(0.45) : PI - Math.asin(-0.32);
    seamRect(g, F, -0.58, 0.12, Math.min(tLow, tHigh), Math.max(tLow, tHigh), 0.022, dk, halfW);
    seamRect(g, F, 0.14, 0.86, Math.min(tLow, tHigh), Math.max(tLow, tHigh), 0.022, dk, halfW);
    onSkin(g, F, -0.04, 0.08, sx > 0 ? Math.asin(0.16) : PI - Math.asin(0.26), sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.16), dk, { nz: 1, nt: 1, off: 0.014 });
    onSkin(g, F, 0.68, 0.80, sx > 0 ? Math.asin(0.16) : PI - Math.asin(0.26), sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.16), dk, { nz: 1, nt: 1, off: 0.014 });
    sideMirror(g, sx, beltY + 0.05, 0.72, c, dk, halfW * 0.92);
  }

  bumper(g, zFront, wheelR * 0.72, halfW * 1.98, 0.24, 0.34, c, PAL.dark);
  bumper(g, zRear, wheelR * 0.72, halfW * 1.98, 0.24, 0.34, c, PAL.dark);

  g.box(0, wheelR * 1.18, zFront + 0.03, halfW * 1.05, 0.22, 0.08, PAL.dark);
  for (const sx of [1, -1]) {
    g.box(sx * (halfW * 0.72), wheelR * 1.24, zFront + 0.04, 0.38, 0.18, 0.08, PAL.headlight, { emi: 0.85 });
    g.box(sx * (halfW * 0.74), wheelR * 1.30, zRear - 0.04, 0.38, 0.16, 0.08, PAL.taillight, { emi: 0.75 });
  }

  const trackX = halfW * 0.90;
  for (const sx of [1, -1]) {
    for (const wz of [fWheelZ, rWheelZ]) {
      carWheel(g, sx * trackX, wz, wheelR, wheelW, { groundY: 0, seg: 12 });
      wheelArch(g, sx, wz, wheelR, 0.065, 0.08, isSuv || isTruck ? PAL.dark : c, sx * halfW);
    }
  }

  return g;
}

export function carMesh(color, kind = 0) {
  return buildCar(color, kind);
}

export function carInto(m, x, y, z, yaw, color, kind = 0) {
  const prev = m.base;
  const local = buildCar(color, kind);
  const world = trs(x, y, z, yaw, 0, 0, 1, 1, 1);
  m.setBase(prev ? mul(prev, world) : world);
  mergeB(m, local);
  m.setBase(prev);
  return m;
}

// ------------------------------------------------------------------ airport service vehicles (lofted & physically joined)
function svcWheels(g, xs, zs, d = 1.1, groundY = 0, w = 0.42, rimCol = PAL.rim) {
  const r = d * 0.5;
  for (const x of xs) for (const z of zs) {
    carWheel(g, x, z, r, w, { groundY, seg: 10, rim: rimCol });
  }
}

// Lofted cab + hood + rounded roof built from smooth curved stations along z
function loftCab(g, stations, bodyCol, roofCol, glassCol, o = {}) {
  const e = o.e || 2.85;
  const ths = angles(14, [-0.35, 0.35], 0);
  const zs = stations.map(s => s.z);
  const prof = (z) => {
    if (z <= stations[0].z) return stations[0];
    if (z >= stations[stations.length - 1].z) return stations[stations.length - 1];
    let i = 0;
    while (i < stations.length - 2 && stations[i + 1].z < z) i++;
    const a = stations[i], b = stations[i + 1];
    const t = clamp((z - a.z) / (b.z - a.z), 0, 1);
    const sm = t * t * (3 - 2 * t);
    return {
      y: lerp(a.y, b.y, sm),
      rx: lerp(a.rx, b.rx, sm),
      ry: lerp(a.ry, b.ry, sm),
    };
  };
  const F = loftBody(g, prof, zs, ths, (z, sinT) => {
    if (sinT > 0.78) return roofCol || bodyCol;
    if (sinT < -0.65) return shade(bodyCol, 0.72);
    return bodyCol;
  }, { e });
  capEnd(g, F, stations[stations.length - 1].z, ths, 1, shade(bodyCol, 0.75));
  capEnd(g, F, stations[0].z, ths, -1, shade(bodyCol, 0.75));

  // Wrap-around windshield & side windows flush on the lofted cab skin
  const wsZ0 = o.wsZ0 ?? lerp(stations[stations.length - 2].z, stations[stations.length - 1].z, 0.25);
  const wsZ1 = o.wsZ1 ?? lerp(stations[stations.length - 2].z, stations[stations.length - 1].z, 0.85);
  onSkin(g, F, wsZ0, wsZ1, Math.asin(0.48), PI - Math.asin(0.48), [hex(glassCol), o.glassEmi ?? 0.22], { nz: 2, nt: 3, off: 0.014 });
  if (o.sideWin !== false) {
    const swZ0 = o.swZ0 ?? stations[1].z + 0.1;
    const swZ1 = o.swZ1 ?? stations[stations.length - 2].z - 0.1;
    for (const sx of [1, -1]) {
      const tA = sx > 0 ? Math.asin(0.22) : PI - Math.asin(0.64);
      const tB = sx > 0 ? Math.asin(0.64) : PI - Math.asin(0.22);
      onSkin(g, F, swZ0, swZ1, tA, tB, [hex(glassCol), o.glassEmi ?? 0.16], { nz: 2, nt: 2, off: 0.014 });
    }
  }
  return F;
}

// Curved tank with hemispherical/domed endcaps and cradle straps anchored to chassis
function loftTank(g, zStart, zEnd, cy, r, col, bandCol, cradleY, wChassis, seg = 16) {
  const L = zEnd - zStart;
  const pts = [
    [0, 0],
    [0, r * 0.65],
    [L * 0.04, r * 0.94],
    [L * 0.10, r],
    [L * 0.90, r],
    [L * 0.96, r * 0.94],
    [L, r * 0.65],
    [L, 0],
  ];
  revolve(g, [0, cy, zStart], [0, 0, 1], pts, (i) => {
    if (i === 3 || i === 4) return bandCol;
    if (i === 0 || i === 6) return shade(col, 0.78);
    return col;
  }, { seg, smooth: true });

  // Saddles / cradles & tie-down straps joining tank bottom to chassis
  for (const frac of [0.22, 0.78]) {
    const zc = zStart + L * frac;
    for (const sx of [-1, 1]) {
      beamBetween(g, [sx * (wChassis * 0.36), cradleY, zc], [sx * (r * 0.68), cy - r * 0.72, zc], 0.14, 0.16, PAL.steel);
      beamBetween(g, [sx * (r * 0.68), cy - r * 0.72, zc], [sx * (r * 0.95), cy, zc], 0.10, 0.12, bandCol);
    }
  }
}

export function vehicleMesh(type, into = null) {
  const g = new MB();
  switch (type) {
    case 'ops': {
      // Airport Operations truck (~2.2 wide x 5.0 long): lofted body, bed, lightbar, mirrors, bumpers
      const c = PAL.white, dk = shade(c, 0.72);
      const prof = (z) => {
        if (z < -2.35) return { y: 0.72, rx: 1.04, ry: 0.32 };
        if (z < 0.2) return { y: 0.74, rx: 1.08, ry: 0.34 };
        if (z < 1.85) return { y: 0.74, rx: 1.06, ry: 0.34 };
        const t = clamp((z - 1.85) / 0.62, 0, 1);
        return { y: lerp(0.74, 0.66, t * t), rx: lerp(1.06, 0.94, t), ry: lerp(0.34, 0.25, t) };
      };
      const F = loftBody(g, prof, range(-2.42, 2.45, 14), angles(16, [-0.35, 0.35], 0), (z, sinT) => sinT < -0.5 ? dk : c, { e: 3.1 });
      capEnd(g, F, 2.45, angles(16), 1, dk);
      capEnd(g, F, -2.42, angles(16), -1, dk);

      loftCab(g, [
        { z: -0.45, y: 1.24, rx: 0.88, ry: 0.26 },
        { z: 0.15, y: 1.34, rx: 0.95, ry: 0.34 },
        { z: 0.95, y: 1.34, rx: 0.95, ry: 0.34 },
        { z: 1.72, y: 1.14, rx: 0.86, ry: 0.18 },
      ], c, c, PAL.glassDark, { wsZ0: 1.12, wsZ1: 1.66, swZ0: 0.15, swZ1: 0.92, glassEmi: 0.22 });

      // Cargo bed inner liner & side rails seated on body
      g.box(0, 1.04, -1.35, 1.88, 0.12, 2.0, PAL.dark);
      for (const sx of [-1, 1]) {
        g.box(sx * 0.96, 1.14, -1.35, 0.14, 0.28, 2.05, c);
        sideMirror(g, sx, 1.56, 1.25, c, dk, 0.94);
        g.box(sx * 0.72, 0.84, 2.46, 0.36, 0.16, 0.08, PAL.headlight, { emi: 0.85 });
        g.box(sx * 0.74, 0.86, -2.44, 0.36, 0.15, 0.08, PAL.taillight, { emi: 0.75 });
      }
      g.box(0, 1.14, -2.35, 1.98, 0.28, 0.14, c);
      bumper(g, 2.44, 0.44, 2.18, 0.24, 0.32, c, PAL.dark);
      bumper(g, -2.42, 0.44, 2.18, 0.24, 0.32, c, PAL.dark);
      roofLightbar(g, 1.67, 0.55, 1.54, 0.20, 0.34, PAL.orange, 1.0);
      svcWheels(g, [-1.02, 1.02], [-1.6, 1.6], 1.0, 0, 0.42);
      break;
    }
    case 'fuel': {
      // Fuel bowser truck (~2.3 wide x ~6.2 long): lofted cab, chassis frame, cradled tank, hoses/pipes
      const cabCol = PAL.gold, dk = shade(cabCol, 0.72);
      g.box(0, 0.52, -0.65, 1.96, 0.36, 5.5, PAL.dark);
      loftCab(g, [
        { z: 1.05, y: 1.38, rx: 1.08, ry: 0.86 },
        { z: 1.85, y: 1.44, rx: 1.12, ry: 0.90 },
        { z: 2.75, y: 1.36, rx: 1.08, ry: 0.82 },
        { z: 3.12, y: 1.08, rx: 0.98, ry: 0.54 },
      ], cabCol, cabCol, PAL.glassDark, { wsZ0: 2.76, wsZ1: 3.06, swZ0: 1.55, swZ1: 2.55 });

      loftTank(g, -3.25, 1.15, 1.78, 1.12, PAL.tank, PAL.tankBand, 0.70, 1.96, 16);
      // Top catwalk & rear dispensing reel/pipe connected to tank & chassis
      g.box(0, 2.91, -1.05, 0.82, 0.14, 2.5, PAL.rim);
      for (const zc of [-2.1, 0.0]) {
        beamBetween(g, [-0.36, 2.86, zc], [-0.36, 2.35, zc], 0.08, 0.08, PAL.steel);
        beamBetween(g, [0.36, 2.86, zc], [0.36, 2.35, zc], 0.08, 0.08, PAL.steel);
      }
      // Side delivery hose draped between tank side and lower manifold
      beamBetween(g, [1.06, 1.65, -0.6], [1.08, 0.85, -1.2], 0.12, 0.12, PAL.dark);
      beamBetween(g, [1.08, 0.85, -1.2], [1.02, 0.62, -1.8], 0.12, 0.12, PAL.dark);

      bumper(g, 3.14, 0.44, 2.26, 0.26, 0.32, cabCol, PAL.dark);
      roofLightbar(g, 2.33, 2.10, 1.42, 0.20, 0.34, PAL.orange, 1.0);
      for (const sx of [-1, 1]) {
        sideMirror(g, sx, 1.78, 2.65, cabCol, dk, 1.04);
        g.box(sx * 0.78, 0.92, 3.16, 0.38, 0.18, 0.08, PAL.headlight, { emi: 0.85 });
      }
      svcWheels(g, [-1.08, 1.08], [-2.4, -1.2, 2.1], 1.05, 0, 0.45);
      break;
    }
    case 'plow': {
      // Snowplow (~2.3 wide, blade ~4.6 wide): heavy push-frame & hydraulic lift arms joining blade to truck
      const cabCol = PAL.orange, dk = shade(cabCol, 0.72);
      g.box(0, 0.56, -0.95, 2.24, 0.44, 3.6, '#E07A1F');
      g.box(0, 1.02, -1.15, 2.28, 0.68, 3.1, '#E07A1F');

      loftCab(g, [
        { z: 0.25, y: 1.42, rx: 1.12, ry: 0.86 },
        { z: 1.15, y: 1.46, rx: 1.14, ry: 0.88 },
        { z: 2.05, y: 1.38, rx: 1.10, ry: 0.80 },
        { z: 2.45, y: 1.12, rx: 1.00, ry: 0.54 },
      ], cabCol, cabCol, PAL.glassDark, { wsZ0: 2.08, wsZ1: 2.38, swZ0: 0.85, swZ1: 1.85 });

      // Curved moldboard plow face built with smooth stations across x (-2.3 .. +2.3)
      const bladeX = range(-2.3, 2.3, 12);
      const bladeY = range(0.14, 1.38, 5);
      const bladeF = (x, y) => {
        const u = x / 2.3; // -1..1
        const sweepZ = 3.55 - u * u * 0.42;
        const hFrac = (y - 0.14) / (1.38 - 0.14);
        const rollForward = Math.sin(hFrac * PI * 0.65) * 0.26;
        return [x, y, sweepZ + rollForward];
      };
      surf(g, bladeF, bladeX, bladeY, (x, y) => y < 0.26 ? PAL.dark : PAL.rim, {
        ref: (p) => [0, 0.25, 1],
        probe: [0, 0.75],
      });
      // Rib stiffeners on back of blade + heavy push arms & A-frame connecting blade to front chassis
      for (const sx of [-1.45, 0, 1.45]) {
        const zRib = 3.55 - (sx / 2.3) ** 2 * 0.42;
        beamBetween(g, [sx, 0.18, zRib - 0.08], [sx, 1.34, zRib + 0.06], 0.12, 0.14, PAL.steel);
      }
      for (const sx of [-1, 1]) {
        const zBlade = 3.55 - (1.15 / 2.3) ** 2 * 0.42 - 0.08;
        // Lower heavy push beam from chassis front (z=2.35, y=0.56) to blade back (zBlade, y=0.45)
        beamBetween(g, [sx * 0.85, 0.56, 2.35], [sx * 1.15, 0.45, zBlade], 0.18, 0.18, PAL.steel);
        // Upper angled lift strut from chassis/bumper mount (z=2.45, y=0.78) to blade upper rib
        beamBetween(g, [sx * 0.72, 0.78, 2.45], [sx * 1.15, 0.95, zBlade], 0.12, 0.12, PAL.steel);
      }
      // Center cross-brace joining left and right push arms
      beamBetween(g, [-1.0, 0.50, 2.85], [1.0, 0.50, 2.85], 0.16, 0.16, PAL.steel);

      roofLightbar(g, 2.34, 1.40, 1.42, 0.20, 0.34, PAL.orange, 1.0);
      for (const sx of [-1, 1]) {
        sideMirror(g, sx, 1.76, 1.95, cabCol, dk, 1.06);
        g.box(sx * 0.78, 0.96, 2.46, 0.36, 0.16, 0.08, PAL.headlight, { emi: 0.85 });
      }
      svcWheels(g, [-1.12, 1.12], [-1.6, 1.4], 1.15, 0, 0.48);
      break;
    }
    case 'bag': {
      // Baggage tractor + two trailers with tow bars & hitches physically linking them
      const towCol = PAL.blue;
      const tractorProf = (z) => {
        if (z > 2.75) return { y: 0.54, rx: 0.78, ry: 0.26 };
        if (z > 1.35) return { y: 0.62, rx: 0.88, ry: 0.32 };
        return { y: 0.62, rx: 0.88, ry: 0.32 };
      };
      const Ft = loftBody(g, tractorProf, range(1.1, 3.15, 10), angles(14, [], 0), () => towCol, { e: 2.9 });
      capEnd(g, Ft, 3.15, angles(14), 1, shade(towCol, 0.75));
      capEnd(g, Ft, 1.1, angles(14), -1, shade(towCol, 0.75));

      loftCab(g, [
        { z: 1.35, y: 1.18, rx: 0.76, ry: 0.36 },
        { z: 2.15, y: 1.20, rx: 0.78, ry: 0.36 },
        { z: 2.55, y: 1.02, rx: 0.72, ry: 0.22 },
      ], PAL.white, PAL.white, PAL.glassDark, { wsZ0: 2.22, wsZ1: 2.48, swZ0: 1.48, swZ1: 2.08 });

      // Tow hitch connecting tractor rear (z=1.1) to first trailer (z=0.95)
      beamBetween(g, [0, 0.46, 1.25], [0, 0.48, 0.92], 0.14, 0.14, PAL.steel);

      for (const [idx, z] of [-0.2, -3.0].entries()) {
        // Drawbar tongue connecting trailer to vehicle ahead
        const zFrontTongue = z + 1.18;
        const zBackTongue = z + 1.55;
        beamBetween(g, [0, 0.48, zFrontTongue], [0, 0.48, zBackTongue], 0.12, 0.12, PAL.steel);
        // Trailer bed & side rails
        g.box(0, 0.48, z, 1.78, 0.22, 2.35, '#7E8790');
        for (const sx of [-1, 1]) {
          g.box(sx * 0.86, 0.64, z, 0.08, 0.14, 2.35, PAL.steel);
        }
        // Rounded luggage bags/parcels resting on bed top (y = 0.59)
        const bagCols = [PAL.cargoA, PAL.cargoB, PAL.cargoC];
        g.sph(-0.34, 0.80, z - 0.38, 0.86, 0.44, 0.76, bagCols[idx % 3], { lo: true });
        g.sph(0.38, 0.78, z + 0.36, 0.82, 0.42, 0.84, bagCols[(idx + 1) % 3], { lo: true });
        g.sph(0.02, 1.16, z, 0.76, 0.38, 0.70, bagCols[(idx + 2) % 3], { lo: true });
        svcWheels(g, [-0.84, 0.84], [z - 0.8, z + 0.8], 0.6, 0, 0.26);
      }
      svcWheels(g, [-0.84, 0.84], [1.6, 2.8], 0.75, 0, 0.32);
      break;
    }
    case 'tug': {
      // Low-slung pushback tug (~2.6 wide x 4.2 long): lofted chassis, canopy, front & rear tow jaws
      const tugCol = PAL.gold;
      const tugProf = (z) => {
        const taper = 1 - Math.pow(clamp(Math.abs(z) / 2.15, 0, 1), 3.2) * 0.14;
        return { y: 0.56, rx: 1.28 * taper, ry: 0.24 };
      };
      const Ft = loftBody(g, tugProf, range(-2.1, 2.1, 12), angles(16, [], 0), (z, sinT) => sinT < -0.5 ? shade(tugCol, 0.7) : tugCol, { e: 3.2 });
      capEnd(g, Ft, 2.1, angles(16), 1, shade(tugCol, 0.75));
      capEnd(g, Ft, -2.1, angles(16), -1, shade(tugCol, 0.75));

      loftCab(g, [
        { z: -1.55, y: 1.04, rx: 0.78, ry: 0.32 },
        { z: -0.85, y: 1.12, rx: 0.82, ry: 0.36 },
        { z: -0.18, y: 0.96, rx: 0.74, ry: 0.20 },
      ], PAL.white, PAL.white, PAL.glassDark, { wsZ0: -0.45, wsZ1: -0.22, swZ0: -1.35, swZ1: -0.55 });

      // Front & rear heavy ballast/tow plates joined directly to chassis ends
      for (const sz of [1, -1]) {
        g.box(0, 0.44, sz * 2.12, 1.04, 0.34, 0.44, PAL.dark);
        g.box(0, 0.44, sz * 2.34, 0.42, 0.18, 0.14, PAL.steel);
        for (const sx of [-1, 1]) {
          g.box(sx * 0.96, 0.56, sz * 2.08, 0.34, 0.14, 0.08, sz > 0 ? PAL.headlight : PAL.taillight, { emi: 0.85 });
        }
      }
      svcWheels(g, [-1.18, 1.18], [-1.3, 1.3], 0.9, 0, 0.44);
      break;
    }
    case 'deice': {
      // De-icing truck (~2.3 wide): lofted cab, cradled blue tank, turret pedestal + articulated boom + basket
      const cabCol = PAL.white, dk = shade(cabCol, 0.72);
      g.box(0, 0.52, -1.05, 2.04, 0.36, 4.4, PAL.dark);
      loftCab(g, [
        { z: 1.0, y: 1.38, rx: 1.08, ry: 0.86 },
        { z: 1.85, y: 1.44, rx: 1.12, ry: 0.90 },
        { z: 2.68, y: 1.36, rx: 1.08, ry: 0.82 },
        { z: 3.02, y: 1.08, rx: 0.98, ry: 0.54 },
      ], cabCol, cabCol, PAL.glassDark, { wsZ0: 2.68, wsZ1: 2.96, swZ0: 1.45, swZ1: 2.45 });

      loftTank(g, -3.15, 0.35, 1.36, 0.82, PAL.deiceTank, shade(PAL.deiceTank, 0.78), 0.68, 2.04, 14);

      // Pedestal column rising from deck/tank saddle (z = -0.35, y = 0.70 -> 2.05)
      const pBase = [0, 0.68, -0.35];
      const pTop = [0, 2.05, -0.35];
      const pElbow = [0, 3.05, -1.75];
      const pBasket = [0, 3.75, -3.15];
      beamBetween(g, pBase, pTop, 0.34, 0.34, PAL.steel);
      beamBetween(g, pTop, pElbow, 0.28, 0.28, PAL.rim);
      beamBetween(g, pElbow, pBasket, 0.22, 0.22, PAL.rim);
      // Hydraulic piston connecting lower frame to mid-boom
      beamBetween(g, [0, 1.15, 0.25], [0, 2.55, -1.05], 0.11, 0.11, PAL.steel);
      // Basket mounted on top of boom tip with guardrail posts
      g.box(0, 3.85, -3.15, 1.24, 0.78, 1.24, PAL.orange);
      for (const sx of [-0.56, 0.56]) for (const sz of [-3.72, -2.58]) {
        beamBetween(g, [sx, 4.22, sz], [sx, 4.58, sz], 0.05, 0.05, PAL.steel);
      }

      for (const sx of [-1, 1]) sideMirror(g, sx, 1.76, 2.55, cabCol, dk, 1.04);
      svcWheels(g, [-1.08, 1.08], [-2.0, 2.0], 1.05, 0, 0.44);
      break;
    }
    case 'follow': {
      // Follow-me marshal car (~2.0 wide x 4.4 long): lofted body & cabin, mounted sign & lightbar
      const fmCol = PAL.gold, dk = shade(fmCol, 0.72);
      const prof = (z) => {
        if (z < -2.05) return { y: 0.64, rx: 0.92, ry: 0.28 };
        if (z < 1.35) return { y: 0.68, rx: 0.97, ry: 0.32 };
        const t = clamp((z - 1.35) / 0.85, 0, 1);
        return { y: lerp(0.68, 0.58, t * t), rx: lerp(0.97, 0.84, t), ry: lerp(0.32, 0.22, t) };
      };
      const F = loftBody(g, prof, range(-2.15, 2.2, 12), angles(14, [], 0), (z, sinT) => sinT < -0.5 ? dk : fmCol, { e: 3.0 });
      capEnd(g, F, 2.2, angles(14), 1, dk);
      capEnd(g, F, -2.15, angles(14), -1, dk);

      loftCab(g, [
        { z: -1.45, y: 1.02, rx: 0.76, ry: 0.20 },
        { z: -0.85, y: 1.22, rx: 0.85, ry: 0.32 },
        { z: 0.15, y: 1.24, rx: 0.86, ry: 0.32 },
        { z: 0.85, y: 1.06, rx: 0.78, ry: 0.22 },
      ], fmCol, fmCol, PAL.glassDark, { wsZ0: 0.42, wsZ1: 0.82, swZ0: -1.15, swZ1: 0.38 });

      // Struts anchoring checkered sign & lightbar onto roof (y ~ 1.54)
      for (const sx of [-0.52, 0.52]) {
        beamBetween(g, [sx, 1.48, -0.55], [sx, 1.92, -0.55], 0.06, 0.06, PAL.dark);
      }
      g.box(0, 1.92, -0.55, 1.56, 0.70, 0.12, PAL.dark);
      for (let i = 0; i < 4; i++) {
        g.box(-0.56 + i * 0.38, 1.95 + (i % 2) * 0.28, -0.48, 0.36, 0.28, 0.05, fmCol, { emi: 0.6 });
      }
      roofLightbar(g, 1.54, 0.15, 1.18, 0.18, 0.32, PAL.orange, 1.0);

      bumper(g, 2.20, 0.38, 1.96, 0.22, 0.30, fmCol, PAL.dark);
      bumper(g, -2.16, 0.38, 1.96, 0.22, 0.30, fmCol, PAL.dark);
      for (const sx of [-1, 1]) {
        sideMirror(g, sx, 1.04, 0.68, fmCol, dk, 0.86);
        g.box(sx * 0.68, 0.66, 2.22, 0.36, 0.16, 0.08, PAL.headlight, { emi: 0.85 });
        g.box(sx * 0.68, 0.68, -2.18, 0.36, 0.16, 0.08, PAL.taillight, { emi: 0.75 });
      }
      svcWheels(g, [-0.92, 0.92], [-1.4, 1.4], 0.9, 0, 0.38);
      break;
    }
    case 'fire': {
      // ARFF crash-fire-rescue truck (~2.5 wide x 7.0 long): lofted cab, equipment body, stripe, turret, lightbar
      const fireCol = '#D33A30', dk = shade(fireCol, 0.72);
      loftCab(g, [
        { z: 1.25, y: 1.52, rx: 1.22, ry: 0.96 },
        { z: 2.25, y: 1.58, rx: 1.24, ry: 1.00 },
        { z: 3.15, y: 1.48, rx: 1.18, ry: 0.90 },
        { z: 3.50, y: 1.14, rx: 1.06, ry: 0.56 },
      ], fireCol, fireCol, PAL.glassDark, { wsZ0: 3.14, wsZ1: 3.44, swZ0: 1.75, swZ1: 2.95 });

      const bodyProf = () => ({ y: 1.32, rx: 1.22, ry: 0.76 });
      const Fb = loftBody(g, bodyProf, range(-3.45, 1.30, 10), angles(14, [], 0), (z, sinT) => sinT < -0.5 ? dk : fireCol, { e: 3.3 });
      capEnd(g, Fb, -3.45, angles(14), -1, dk);
      capEnd(g, Fb, 1.30, angles(14), 1, dk);

      // White reflective stripe band & roof hose/equipment rack anchored on body top (y = 2.08)
      g.box(0, 1.18, 0.0, 2.50, 0.24, 6.7, PAL.white);
      for (const zc of [-2.4, -0.5, 1.1]) {
        for (const sx of [-0.36, 0.36]) {
          beamBetween(g, [sx, 2.04, zc], [sx, 2.74, zc], 0.08, 0.08, PAL.steel);
        }
      }
      g.box(0, 2.78, -0.65, 0.86, 0.24, 5.2, PAL.rim);
      // Roof water/foam turret cannon mounted on bracket at front of body/cab seam
      beamBetween(g, [0, 2.06, 2.85], [0, 2.42, 2.85], 0.22, 0.22, PAL.steel);
      revolve(g, [0, 2.46, 2.85], [0, 0, 1], [[0, 0.16], [0.58, 0.11], [0.68, 0.07]], () => PAL.rim, { seg: 10 });
      roofLightbar(g, 2.52, 2.55, 1.56, 0.24, 0.36, PAL.strobe, 1.0);
      bumper(g, 3.52, 0.44, 2.48, 0.28, 0.34, fireCol, PAL.dark);
      for (const sx of [-1, 1]) {
        sideMirror(g, sx, 1.92, 2.95, fireCol, dk, 1.14);
        g.box(sx * 0.86, 1.04, 3.54, 0.42, 0.18, 0.08, PAL.headlight, { emi: 0.85 });
      }
      svcWheels(g, [-1.18, 1.18], [-2.4, -1.0, 2.4], 1.2, 0, 0.52);
      break;
    }
    default: {
      const prof = (z) => ({ y: 0.72, rx: 0.96, ry: 0.32 });
      const F = loftBody(g, prof, range(-2.2, 2.2, 10), angles(14, [], 0), () => PAL.white, { e: 3.0 });
      capEnd(g, F, 2.2, angles(14), 1, shade(PAL.white, 0.75));
      capEnd(g, F, -2.2, angles(14), -1, shade(PAL.white, 0.75));
      cabinLoft(g, [
        { z: -1.6, y: 1.24, rx: 0.88, ry: 0.26 },
        { z: 0.2, y: 1.32, rx: 0.92, ry: 0.30 },
        { z: 1.85, y: 1.18, rx: 0.86, ry: 0.20 },
      ], PAL.white, PAL.white, PAL.glassDark);
      svcWheels(g, [-0.96, 0.96], [-1.4, 1.4], 0.9, 0, 0.4);
      break;
    }
  }

  if (into) {
    mergeB(into, g);
    return into;
  }
  return g;
}