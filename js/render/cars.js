// Low-poly shaped cars & airport service vehicles built on MeshBuilder (`MB`),
// matching the style and grounded-assembly discipline of `planes.js`.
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
};

// ------------------------------------------------------------------ surface & loft primitives
function triN(g, a, b, c, na, nb, nc, col, emi) {
  const ar = cross(sub(b, a), sub(c, a));
  if (vlen(ar) < 1e-12) return;
  g.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  g.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  for (let i = 0; i < 3; i++) { g.c.push(col[0], col[1], col[2]); g.e.push(emi); }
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
    triN(g, P[i][j], P[i + 1][j], P[i + 1][j + 1], n00, n10, n11, c, emi);
    triN(g, P[i][j], P[i + 1][j + 1], P[i][j + 1], n00, n11, n01, c, emi);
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
  const ths = o.ths || range(-0.1, PI + 0.1, o.seg || 12);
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
  // Tire profile from inner face to outer face with rounded shoulders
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
  // Outer hubcap / wheel face
  const side = x >= 0 ? 1 : -1;
  g.cyl(x + side * (w * 0.46), cy, z, r * 1.12, w * 0.08, rimCol, { axis: 'x', seg });
  g.cyl(x + side * (w * 0.50), cy, z, r * 0.42, w * 0.06, shade(rimCol, 0.72), { axis: 'x', seg: 8 });
}

// Raised wheel arch flare hugging the upper half of a wheel on the body flank
function wheelArch(g, sx, z, r, flareW, flareH, col, bodyEdgeX) {
  const seg = 8;
  const inX = bodyEdgeX * 0.86;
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
    const c = hex(col);
    // Top & outer flare faces
    const nTop = vnorm(cross(sub(Fp, E), sub(H, E)));
    triN(g, E, Fp, Gp, nTop, nTop, nTop, c, 0);
    triN(g, E, Gp, H, nTop, nTop, nTop, c, 0);
    const nOut = vnorm(cross(sub(C, B), sub(Fp, B)));
    triN(g, B, C, Gp, nOut, nOut, nOut, c, 0);
    triN(g, B, Gp, Fp, nOut, nOut, nOut, c, 0);
  }
}

// Side mirror stalk + housing attached to the body
function sideMirror(g, sx, y, z, col, dk) {
  const stalkEnd = [sx * 1.04, y - 0.02, z];
  const tip = [sx * 1.15, y + 0.03, z - 0.04];
  revolve(g, [sx * 0.88, y - 0.04, z], sub(stalkEnd, [sx * 0.88, y - 0.04, z]), [[0, 0.025], [0.14, 0.02]], () => dk, { seg: 6 });
  g.sph(tip[0], tip[1], tip[2], 0.16, 0.13, 0.24, col, { lo: true });
}

// Sculpted bumper bar across front or rear
function bumper(g, z, y, w, h, d, col, trimCol = PAL.dark) {
  g.box(0, y - h * 0.45, z, w, h, d, trimCol);
  g.box(0, y - h * 0.15, z + Math.sign(z) * (d * 0.12), w * 0.98, h * 0.55, d * 0.85, col);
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

  // Lower chassis underbody & sills so no gap ever shows beneath doors/bed
  const sillY = wheelR * 0.62;
  const bodyBotY = wheelR * 0.78;
  const beltY = isTruck ? 1.12 : isSuv ? 1.06 : isHatch ? 0.98 : 0.94;

  // Main lower body loft along z (from rear bumper to front grille/hood)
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
  ] : isHatch ? [
    [-2.02, bodyBotY + 0.31, halfW * 0.95, 0.31],
    [-1.65, bodyBotY + 0.32, halfW, 0.32],
    [0.0, bodyBotY + 0.32, halfW, 0.32],
    [1.15, bodyBotY + 0.30, halfW * 0.98, 0.30],
    [1.78, bodyBotY + 0.25, halfW * 0.94, 0.25],
    [2.03, bodyBotY + 0.21, halfW * 0.85, 0.21],
  ] : [ // sedan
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

  // Rocker panel / undertray connecting body smoothly down toward wheels
  g.box(0, sillY * 0.65, (fWheelZ + rWheelZ) * 0.5, halfW * 1.82, sillY * 0.75, Math.abs(fWheelZ - rWheelZ) + wheelR * 1.4, dk);

  // Sculpted cabin / greenhouse lofted smoothly
  if (isTruck) {
    // Crew/extended cab forward + open cargo bed with inner floor & tailgate
    const cabStations = [
      { z: -0.65, y: beltY + 0.24, rx: halfW * 0.84, ry: 0.28 },
      { z: -0.10, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.32 },
      { z: 0.65, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.32 },
      { z: 1.28, y: beltY + 0.16, rx: halfW * 0.82, ry: 0.18 },
    ];
    cabinLoft(g, cabStations, (z, sinT) => sinT > 0.72 ? lt : c, { e: 2.8, seg: 12 });
    // Windshield, side windows, rear cab glass
    onSkin(g, F, 0.62, 1.22, Math.asin(0.56), PI - Math.asin(0.56), glass, { nz: 2, nt: 3, off: 0.015 });
    for (const sx of [1, -1]) {
      const t0 = sx > 0 ? Math.asin(0.28) : PI - Math.asin(0.62);
      const t1 = sx > 0 ? Math.asin(0.62) : PI - Math.asin(0.28);
      onSkin(g, F, -0.45, 0.58, t0, t1, glass, { nz: 2, nt: 2, off: 0.015 });
    }
    // Cargo bed walls & bed liner
    const bedZ0 = -2.46, bedZ1 = -0.68, bedFloorY = beltY - 0.14;
    g.box(0, bedFloorY, (bedZ0 + bedZ1) * 0.5, halfW * 1.62, 0.08, bedZ1 - bedZ0, PAL.dark);
    for (const sx of [1, -1]) {
      g.box(sx * (halfW * 0.86), (bedFloorY + beltY) * 0.5, (bedZ0 + bedZ1) * 0.5, 0.14, beltY - bedFloorY + 0.04, bedZ1 - bedZ0, c);
    }
    g.box(0, (bedFloorY + beltY) * 0.5, bedZ0 + 0.06, halfW * 1.78, beltY - bedFloorY + 0.04, 0.12, c);
  } else {
    // Sedan (0), SUV (1), Hatchback (3)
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
    ] : [ // sedan: notchback trunk + sloped rear glass + roof + sloped windshield
      { z: -1.45, y: beltY + 0.14, rx: halfW * 0.76, ry: 0.16 },
      { z: -0.82, y: beltY + 0.29, rx: halfW * 0.87, ry: 0.30 },
      { z: 0.25, y: beltY + 0.30, rx: halfW * 0.88, ry: 0.30 },
      { z: 0.92, y: beltY + 0.22, rx: halfW * 0.83, ry: 0.23 },
      { z: 1.44, y: beltY + 0.10, rx: halfW * 0.75, ry: 0.11 },
    ];

    cabinLoft(g, cabStations, (z, sinT) => sinT > 0.75 ? lt : c, { e: 2.75, seg: 12 });

    // Front windshield
    const wsZ0 = isSuv ? 0.92 : 0.88;
    const wsZ1 = isSuv ? 1.42 : 1.38;
    onSkin(g, F, wsZ0, wsZ1, Math.asin(0.55), PI - Math.asin(0.55), glass, { nz: 2, nt: 3, off: 0.015 });

    // Side windows (front + rear)
    const sideZ0 = isSuv ? -1.45 : isHatch ? -1.35 : -0.95;
    const sideZ1 = 0.78;
    for (const sx of [1, -1]) {
      const tA = sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.62);
      const tB = sx > 0 ? Math.asin(0.62) : PI - Math.asin(0.26);
      onSkin(g, F, sideZ0, sideZ1, tA, tB, glass, { nz: 3, nt: 2, off: 0.015 });
    }

    // Rear window
    const rwZ0 = isSuv ? -1.82 : isHatch ? -1.78 : -1.38;
    const rwZ1 = isSuv ? -1.25 : isHatch ? -1.15 : -0.88;
    onSkin(g, F, rwZ0, rwZ1, Math.asin(0.56), PI - Math.asin(0.56), glassRear, { nz: 2, nt: 3, off: 0.015 });
  }

  // Door seams & handles on left and right sides
  for (const sx of [1, -1]) {
    const tLow = sx > 0 ? Math.asin(-0.32) : PI - Math.asin(0.45);
    const tHigh = sx > 0 ? Math.asin(0.45) : PI - Math.asin(-0.32);
    seamRect(g, F, -0.58, 0.12, Math.min(tLow, tHigh), Math.max(tLow, tHigh), 0.022, dk, halfW);
    seamRect(g, F, 0.14, 0.86, Math.min(tLow, tHigh), Math.max(tLow, tHigh), 0.022, dk, halfW);
    onSkin(g, F, -0.04, 0.08, sx > 0 ? Math.asin(0.16) : PI - Math.asin(0.26), sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.16), dk, { nz: 1, nt: 1, off: 0.014 });
    onSkin(g, F, 0.68, 0.80, sx > 0 ? Math.asin(0.16) : PI - Math.asin(0.26), sx > 0 ? Math.asin(0.26) : PI - Math.asin(0.16), dk, { nz: 1, nt: 1, off: 0.014 });
    sideMirror(g, sx, beltY + 0.05, 0.72, c, dk);
  }

  // Front & rear bumpers
  bumper(g, zFront, wheelR * 0.72, halfW * 1.98, 0.24, 0.34, c, PAL.dark);
  bumper(g, zRear, wheelR * 0.72, halfW * 1.98, 0.24, 0.34, c, PAL.dark);

  // Grille, headlights, taillights
  g.box(0, wheelR * 1.18, zFront + 0.04, halfW * 1.05, 0.22, 0.06, PAL.dark);
  for (const sx of [1, -1]) {
    g.box(sx * (halfW * 0.72), wheelR * 1.24, zFront + 0.05, 0.38, 0.18, 0.07, PAL.headlight, { emi: 0.85 });
    g.box(sx * (halfW * 0.74), wheelR * 1.30, zRear - 0.05, 0.38, 0.16, 0.07, PAL.taillight, { emi: 0.75 });
  }

  // Wheel arches & wheels seated on y = 0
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

// ------------------------------------------------------------------ airport service vehicles
// Grounded wheel helper using smooth revolved tires & hubs
function svcWheels(g, xs, zs, d = 1.1, groundY = 0, w = 0.42, rimCol = PAL.rim) {
  const r = d * 0.5;
  for (const x of xs) for (const z of zs) {
    carWheel(g, x, z, r, w, { groundY, seg: 10, rim: rimCol });
  }
}

// Smooth tapered/curved cab shell helper
function buildCab(g, z0, z1, y0, y1, w, col, glassCol = PAL.glassDark, o = {}) {
  const d = z1 - z0, h = y1 - y0;
  const hw = w * 0.5, nHw = hw * (o.noseScale ?? 0.92);
  const noseRake = o.noseRake ?? 0.22;
  // Lower body block
  g.box(0, y0 + h * 0.28, (z0 + z1) * 0.5, w, h * 0.56, d, col);
  // Sloped upper cab & windshield
  const cabTopY = y0 + h * 0.86;
  g.box(0, y0 + h * 0.56 + (cabTopY - (y0 + h * 0.56)) * 0.5, z0 + d * 0.14, nHw * 2, cabTopY - (y0 + h * 0.56), d * 0.76, col);
  // Roof cap
  g.box(0, cabTopY, z0 + d * 0.10, nHw * 1.94, 0.08, d * 0.68, o.roofCol || col);
  // Front windshield angled cleanly
  const wsZ = z1 - d * 0.05;
  g.box(0, y0 + h * 0.72, wsZ, nHw * 1.76, h * 0.34, 0.08, glassCol, { rx: noseRake, emi: o.glassEmi ?? 0.2 });
  // Side windows
  for (const sx of [1, -1]) {
    g.box(sx * (nHw + 0.015), y0 + h * 0.72, z0 + d * 0.42, 0.05, h * 0.30, d * 0.56, glassCol, { emi: o.glassEmi ?? 0.15 });
  }
}

export function vehicleMesh(type, into = null) {
  const g = new MB();
  switch (type) {
    case 'ops': {
      // Airport Operations pickup/SUV-style truck (~2.2 wide x 5.0 long)
      const c = PAL.white, dk = shade(c, 0.72);
      g.box(0, 0.46, -0.35, 2.16, 0.56, 4.35, c);
      bumper(g, 2.42, 0.44, 2.22, 0.24, 0.32, c, PAL.dark);
      bumper(g, -2.42, 0.44, 2.22, 0.24, 0.32, c, PAL.dark);
      buildCab(g, -0.35, 1.85, 0.72, 2.25, 2.08, c, PAL.glassDark, { noseRake: 0.25, glassEmi: 0.2 });
      // Cargo bed walls & amber lightbar
      g.box(0, 0.78, -1.42, 2.04, 0.52, 2.1, c);
      g.box(0, 2.34, 0.55, 1.56, 0.22, 0.36, PAL.orange, { emi: 1.0 });
      for (const sx of [1, -1]) {
        g.box(sx * 0.72, 1.18, 2.45, 0.36, 0.16, 0.07, PAL.headlight, { emi: 0.8 });
        g.box(sx * 0.74, 1.20, -2.45, 0.36, 0.15, 0.07, PAL.taillight, { emi: 0.75 });
        sideMirror(g, sx, 1.65, 1.55, c, dk);
      }
      svcWheels(g, [-1.02, 1.02], [-1.6, 1.6], 1.0, 0, 0.42);
      break;
    }
    case 'fuel': {
      // Fuel bowser truck (~2.3 wide x ~6.2 long)
      const cabCol = PAL.gold, dk = shade(cabCol, 0.72);
      buildCab(g, 1.15, 3.05, 0.52, 2.25, 2.26, cabCol, PAL.glassDark, { noseRake: 0.22, glassEmi: 0.2 });
      bumper(g, 3.12, 0.42, 2.30, 0.26, 0.32, cabCol, PAL.dark);
      g.box(0, 0.44, -0.75, 2.04, 0.34, 5.4, PAL.dark);
      // Cylindrical fuel tank with end caps & bands
      revolve(g, [0, 1.78, -3.2], [0, 0, 1], [
        [0, 0], [0, 0.95], [0.22, 1.15], [4.18, 1.15], [4.40, 0.95], [4.40, 0],
      ], (i) => (i === 2 || i === 3) ? PAL.tankBand : PAL.tank, { seg: 16, smooth: true });
      g.box(0, 2.96, -1.0, 0.82, 0.22, 2.5, PAL.rim);
      g.box(0, 2.34, 2.10, 1.42, 0.20, 0.36, PAL.orange, { emi: 1.0 });
      for (const sx of [1, -1]) {
        g.box(sx * 0.78, 1.05, 3.15, 0.38, 0.18, 0.07, PAL.headlight, { emi: 0.8 });
        sideMirror(g, sx, 1.68, 2.75, cabCol, dk);
      }
      svcWheels(g, [-1.08, 1.08], [-2.4, -1.2, 2.1], 1.05, 0, 0.45);
      break;
    }
    case 'plow': {
      // Runway snowplow with angled V/wedge blade (~2.3 wide, blade ~4.6 wide)
      const cabCol = PAL.orange, dk = shade(cabCol, 0.72);
      buildCab(g, 0.35, 2.45, 0.56, 2.28, 2.28, cabCol, PAL.glassDark, { noseRake: 0.24, glassEmi: 0.2 });
      g.box(0, 0.56, -1.15, 2.36, 1.25, 3.1, '#E07A1F');
      // Molded plow blade across front
      g.wedge(0, 0.22, 3.35, 4.6, 1.28, 0.95, PAL.rim, { ry: 0 });
      g.box(0, 0.22, 3.82, 4.62, 0.18, 0.12, PAL.orange);
      g.box(0, 2.36, 1.40, 1.42, 0.20, 0.36, PAL.orange, { emi: 1.0 });
      for (const sx of [1, -1]) {
        g.box(sx * 0.78, 1.12, 2.50, 0.36, 0.16, 0.07, PAL.headlight, { emi: 0.8 });
        sideMirror(g, sx, 1.72, 2.15, cabCol, dk);
      }
      svcWheels(g, [-1.12, 1.12], [-1.6, 1.4], 1.15, 0, 0.48);
      break;
    }
    case 'bag': {
      // Baggage tractor + two cargo trailers
      const towCol = PAL.blue;
      g.box(0, 0.42, 2.15, 1.78, 0.52, 2.1, towCol);
      g.box(0, 1.18, 1.95, 1.56, 0.82, 1.05, PAL.white);
      g.box(0, 1.32, 2.48, 1.42, 0.42, 0.06, PAL.glassDark, { rx: -0.18, emi: 0.2 });
      for (const z of [-0.2, -3.0]) {
        g.box(0, 0.48, z, 1.78, 0.24, 2.35, '#7E8790');
        // Rounded cargo parcels / bags
        g.sph(-0.34, 0.86, z - 0.38, 0.88, 0.56, 0.78, PAL.cargoA, { lo: true });
        g.sph(0.38, 0.84, z + 0.36, 0.82, 0.52, 0.86, PAL.cargoB, { lo: true });
        g.sph(0.02, 1.32, z, 0.78, 0.46, 0.72, PAL.cargoC, { lo: true });
        svcWheels(g, [-0.84, 0.84], [z - 0.8, z + 0.8], 0.6, 0, 0.26);
      }
      svcWheels(g, [-0.84, 0.84], [1.6, 2.8], 0.75, 0, 0.32);
      break;
    }
    case 'tug': {
      // Low-profile aircraft pushback tug (~2.6 wide x 4.2 long)
      const tugCol = PAL.gold;
      g.box(0, 0.38, 0.0, 2.56, 0.62, 4.15, tugCol);
      g.box(0, 1.08, -0.85, 1.62, 0.76, 1.35, PAL.white);
      g.box(0, 1.18, -0.16, 1.44, 0.38, 0.06, PAL.glassDark, { rx: 0.16, emi: 0.2 });
      g.box(0, 0.36, 2.18, 1.06, 0.38, 0.55, PAL.dark);
      g.box(0, 0.36, -2.18, 1.06, 0.38, 0.55, PAL.dark);
      for (const sx of [1, -1]) {
        g.box(sx * 0.95, 0.52, 2.10, 0.34, 0.14, 0.06, PAL.headlight, { emi: 0.8 });
        g.box(sx * 0.95, 0.52, -2.10, 0.34, 0.14, 0.06, PAL.taillight, { emi: 0.75 });
      }
      svcWheels(g, [-1.18, 1.18], [-1.3, 1.3], 0.9, 0, 0.44);
      break;
    }
    case 'deice': {
      // De-icing truck with blue tank & articulated boom (~2.3 wide)
      const cabCol = PAL.white, dk = shade(cabCol, 0.72);
      buildCab(g, 1.05, 2.95, 0.52, 2.25, 2.26, cabCol, PAL.glassDark, { noseRake: 0.22, glassEmi: 0.15 });
      g.box(0, 0.44, -1.15, 2.15, 0.36, 4.4, PAL.dark);
      // Cylindrical de-ice fluid tank
      revolve(g, [0, 1.25, -2.85], [0, 0, 1], [
        [0, 0], [0, 0.68], [0.18, 0.82], [3.22, 0.82], [3.40, 0.68], [3.40, 0],
      ], () => PAL.deiceTank, { seg: 14, smooth: true });
      // Boom arm & basket
      g.box(0, 2.15, -1.25, 0.42, 0.42, 4.2, PAL.rim, { rx: -0.45 });
      g.box(0, 3.85, -3.15, 1.26, 0.92, 1.26, PAL.orange);
      for (const sx of [1, -1]) sideMirror(g, sx, 1.68, 2.65, cabCol, dk);
      svcWheels(g, [-1.08, 1.08], [-2.0, 2.0], 1.05, 0, 0.44);
      break;
    }
    case 'follow': {
      // Follow-me marshal car (~2.0 wide x 4.4 long) with checkered panel & lightbar
      const fmCol = PAL.gold;
      g.box(0, 0.42, 0.0, 1.96, 0.62, 4.35, fmCol);
      bumper(g, 2.20, 0.38, 2.0, 0.22, 0.30, fmCol, PAL.dark);
      bumper(g, -2.20, 0.38, 2.0, 0.22, 0.30, fmCol, PAL.dark);
      cabinLoft(g, [
        { z: -1.45, y: 0.96, rx: 0.74, ry: 0.18 },
        { z: -0.85, y: 1.18, rx: 0.84, ry: 0.32 },
        { z: 0.15, y: 1.20, rx: 0.85, ry: 0.32 },
        { z: 0.85, y: 1.04, rx: 0.78, ry: 0.22 },
      ], () => fmCol, { e: 2.7, seg: 10 });
      g.box(0, 1.24, 0.88, 1.56, 0.42, 0.07, PAL.glassDark, { rx: -0.25, emi: 0.2 });
      // Checkered "FOLLOW ME" board on rear/roof
      g.box(0, 1.85, -0.55, 1.58, 0.72, 0.12, PAL.dark);
      for (let i = 0; i < 4; i++) {
        g.box(-0.56 + i * 0.38, 1.88 + (i % 2) * 0.30, -0.48, 0.36, 0.30, 0.05, fmCol, { emi: 0.6 });
      }
      g.box(0, 1.56, 0.15, 1.18, 0.18, 0.32, PAL.orange, { emi: 1.0 });
      for (const sx of [1, -1]) {
        g.box(sx * 0.68, 0.66, 2.22, 0.36, 0.16, 0.07, PAL.headlight, { emi: 0.85 });
        g.box(sx * 0.68, 0.68, -2.22, 0.36, 0.16, 0.07, PAL.taillight, { emi: 0.75 });
        sideMirror(g, sx, 1.02, 0.68, fmCol, shade(fmCol, 0.7));
      }
      svcWheels(g, [-0.92, 0.92], [-1.4, 1.4], 0.9, 0, 0.38);
      break;
    }
    case 'fire': {
      // ARFF crash-fire-rescue truck (~2.5 wide x 7.0 long)
      const fireCol = '#D33A30', dk = shade(fireCol, 0.72);
      buildCab(g, 1.35, 3.45, 0.56, 2.45, 2.48, fireCol, PAL.glassDark, { noseRake: 0.18, glassEmi: 0.2 });
      bumper(g, 3.52, 0.44, 2.52, 0.28, 0.34, fireCol, PAL.dark);
      g.box(0, 1.25, -1.05, 2.46, 1.75, 4.6, fireCol);
      g.box(0, 1.18, 0.0, 2.54, 0.24, 6.7, PAL.white);
      // Roof monitor / turret cannon & blue/amber strobe bar
      g.box(0, 2.82, -0.55, 0.86, 0.28, 5.2, PAL.rim);
      revolve(g, [0, 2.42, 2.85], [0, 0, 1], [[0, 0.18], [0.55, 0.12], [0.65, 0.08]], () => PAL.rim, { seg: 10 });
      g.box(0, 2.88, 2.55, 1.56, 0.26, 0.38, PAL.strobe, { emi: 1.0 });
      for (const sx of [1, -1]) {
        g.box(sx * 0.86, 1.08, 3.55, 0.42, 0.18, 0.07, PAL.headlight, { emi: 0.85 });
        sideMirror(g, sx, 1.85, 3.05, fireCol, dk);
      }
      svcWheels(g, [-1.18, 1.18], [-2.4, -1.0, 2.4], 1.2, 0, 0.52);
      break;
    }
    default: {
      // Generic utility van/truck fallback
      g.box(0, 0.45, 0.0, 1.96, 0.55, 4.4, PAL.white);
      buildCab(g, -1.8, 2.0, 0.72, 1.98, 1.96, PAL.white, PAL.glassDark, { noseRake: 0.2, glassEmi: 0.15 });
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