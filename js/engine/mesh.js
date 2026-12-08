// MeshBuilder: merges simple primitives (with per-vertex color + emissive) into one buffer.
import { trs, mul, normalMat } from './math.js';

export function hex(h) {
  if (Array.isArray(h)) return h;
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function shade(c, f) { c = hex(c); return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)]; }
export function mix(a, b, t) { a = hex(a); b = hex(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---------- unit primitives (non-indexed triangles) ----------
function quad(P, N, a, b, c, d, n) { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) N.push(...n); }

function makeBox() {
  const P = [], N = [];
  const x0 = -0.5, x1 = 0.5, y0 = 0, y1 = 1, z0 = -0.5, z1 = 0.5;
  quad(P, N, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]); // top
  quad(P, N, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]); // bottom
  quad(P, N, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); // front +z
  quad(P, N, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); // back
  quad(P, N, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); // right
  quad(P, N, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); // left
  return { P, N };
}

function makeCyl(seg, top = 1, caps = true) {
  const P = [], N = [];
  const r0 = 0.5, r1 = 0.5 * top;
  const slope = (r0 - r1); // normal y component
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const n0 = norm([c0, slope, s0]), n1 = norm([c1, slope, s1]);
    const A = [c0 * r0, 0, s0 * r0], B = [c1 * r0, 0, s1 * r0], C = [c1 * r1, 1, s1 * r1], D = [c0 * r1, 1, s0 * r1];
    P.push(...A, ...C, ...B, ...A, ...D, ...C);
    N.push(...n0, ...n1, ...n1, ...n0, ...n0, ...n1);
    if (caps) {
      if (r1 > 0) { P.push(0, 1, 0, ...C, ...D); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
      P.push(0, 0, 0, ...A, ...B); N.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
    }
  }
  return { P, N };
}

function makeSphere(lon = 10, lat = 7) {
  const P = [], N = [];
  const pt = (i, j) => {
    const th = (j / lat) * Math.PI, ph = (i / lon) * Math.PI * 2;
    const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    return { p: [n[0] * 0.5, n[1] * 0.5, n[2] * 0.5], n };
  };
  for (let j = 0; j < lat; j++) for (let i = 0; i < lon; i++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    P.push(...a.p, ...b.p, ...c.p, ...a.p, ...c.p, ...d.p);
    N.push(...a.n, ...b.n, ...c.n, ...a.n, ...c.n, ...d.n);
  }
  return { P, N };
}

function makeWedge() {
  // ridge along x at top, z in [-.5,.5], y in [0,1]
  const P = [], N = [];
  const nL = norm([0, 0.5, -1]), nR = norm([0, 0.5, 1]);
  quad(P, N, [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0], nL);
  quad(P, N, [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0], [-0.5, 1, 0], nR);
  P.push(-0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0); N.push(-1, 0, 0, -1, 0, 0, -1, 0, 0);
  P.push(0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0); N.push(1, 0, 0, 1, 0, 0, 1, 0, 0);
  quad(P, N, [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [0, -1, 0]);
  return { P, N };
}

function makeHalfCyl(seg = 12) {
  // axis along x, semicircle in yz (radius .5, y up to .5)
  const P = [], N = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI, a1 = ((i + 1) / seg) * Math.PI;
    const p0 = [Math.cos(a0) * 0.5, Math.sin(a0) * 0.5], p1 = [Math.cos(a1) * 0.5, Math.sin(a1) * 0.5];
    const n0 = [0, Math.sin(a0), Math.cos(a0)], n1 = [0, Math.sin(a1), Math.cos(a1)];
    const A = [-0.5, p0[1], p0[0]], B = [0.5, p0[1], p0[0]], C = [0.5, p1[1], p1[0]], D = [-0.5, p1[1], p1[0]];
    P.push(...A, ...B, ...C, ...A, ...C, ...D);
    N.push(...n0, ...n0, ...n1, ...n0, ...n1, ...n1);
    P.push(0.5, 0, 0, 0.5, p1[1], p1[0], 0.5, p0[1], p0[0]); N.push(1, 0, 0, 1, 0, 0, 1, 0, 0);
    P.push(-0.5, 0, 0, -0.5, p0[1], p0[0], -0.5, p1[1], p1[0]); N.push(-1, 0, 0, -1, 0, 0, -1, 0, 0);
  }
  return { P, N };
}

function norm(v) { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

export const UNIT = {
  box: makeBox(),
  cyl6: makeCyl(6), cyl8: makeCyl(8), cyl12: makeCyl(12), cyl16: makeCyl(16),
  cone8: makeCyl(8, 0), cone12: makeCyl(12, 0),
  sph: makeSphere(10, 7), sphLo: makeSphere(7, 5), sphTiny: makeSphere(6, 4), cyl5: makeCyl(5, 1, false),
  wedge: makeWedge(), half: makeHalfCyl(12),
};
const frustCache = new Map();
function frustum(seg, top) {
  const k = seg + ':' + top.toFixed(2);
  if (!frustCache.has(k)) frustCache.set(k, makeCyl(seg, top));
  return frustCache.get(k);
}

export class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; this.base = null; }
  get count() { return this.p.length / 3; }
  setBase(m) { this.base = m; return this; }
  add(unit, m, col, emi = 0) {
    const M = this.base ? mul(this.base, m) : m;
    const nm = normalMat(M);
    const P = unit.P, Nn = unit.N; col = hex(col);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      this.p.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
      const nx = Nn[i], ny = Nn[i + 1], nz = Nn[i + 2];
      let a = nm[0] * nx + nm[1] * ny + nm[2] * nz, b = nm[3] * nx + nm[4] * ny + nm[5] * nz, c = nm[6] * nx + nm[7] * ny + nm[8] * nz;
      const l = Math.hypot(a, b, c) || 1;
      this.n.push(a / l, b / l, c / l);
      this.c.push(col[0], col[1], col[2]);
      this.e.push(emi);
    }
    return this;
  }
  // box with bottom-center at (x,y,z)
  box(x, y, z, sx, sy, sz, col, o = {}) {
    return this.add(UNIT.box, trs(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, sx, sy, sz), col, o.emi || 0);
  }
  // cylinder: bottom-center at (x,y,z), diameter d, height h; o.axis 'x'|'z' => centered on point, lying along axis
  cyl(x, y, z, d, h, col, o = {}) {
    const seg = o.seg || 12;
    const unit = o.top !== undefined ? frustum(seg, o.top) : UNIT['cyl' + seg] || UNIT.cyl12;
    const d2 = o.d2 || d;
    let m;
    if (o.axis === 'z') m = mul(trs(x, y, z, o.ry || 0, 0, 0), trs(0, 0, -h / 2, 0, Math.PI / 2, 0, d, h, d2));
    else if (o.axis === 'x') m = mul(trs(x, y, z, o.ry || 0, 0, 0), trs(-h / 2, 0, 0, 0, 0, -Math.PI / 2, d, h, d2));
    else m = trs(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, d, h, d2);
    return this.add(unit, m, col, o.emi || 0);
  }
  cone(x, y, z, d, h, col, o = {}) { return this.cyl(x, y, z, d, h, col, { ...o, top: o.top || 0, seg: o.seg || 12 }); }
  sph(x, y, z, sx, sy, sz, col, o = {}) {
    return this.add(o.tiny ? UNIT.sphTiny : o.lo ? UNIT.sphLo : UNIT.sph, trs(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, sx, sy, sz), col, o.emi || 0);
  }
  wedge(x, y, z, sx, sy, sz, col, o = {}) {
    return this.add(UNIT.wedge, trs(x, y, z, o.ry || 0, 0, 0, sx, sy, sz), col, o.emi || 0);
  }
  // half-cylinder roof along local x: width sx, height sy, depth sz
  arch(x, y, z, sx, sy, sz, col, o = {}) {
    return this.add(UNIT.half, trs(x, y, z, o.ry || 0, 0, 0, sx, sy * 2, sz), col, o.emi || 0);
  }
  // flat quad on ground (y), corners a,b,c,d (xz pairs) counter-clockwise seen from above
  flat(pts, y, col, emi = 0) {
    col = hex(col);
    const tri = (a, b, c) => {
      this.p.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1]);
      for (let i = 0; i < 3; i++) { this.n.push(0, 1, 0); this.c.push(col[0], col[1], col[2]); this.e.push(emi); }
    };
    // ensure upward winding: compute signed area
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const P = area > 0 ? pts : pts.slice().reverse();
    for (let i = 1; i < P.length - 1; i++) tri(P[0], P[i], P[i + 1]);
    return this;
  }
  // thick strip between two points on the ground
  strip(ax, az, bx, bz, w, y, col, emi = 0) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l * w / 2, nz = dx / l * w / 2;
    return this.flat([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], y, col, emi);
  }
  disc(x, z, r, y, col, seg = 14, emi = 0) {
    const pts = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
    return this.flat(pts, y, col, emi);
  }
  // raw triangle with explicit vertex colors
  tri(a, b, c, ca, cb, cc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    this.p.push(...a, ...b, ...c); this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(...ca, ...cb, ...cc); this.e.push(0, 0, 0);
  }
  merge(o) {
    for (let i = 0; i < o.p.length; i++) { this.p.push(o.p[i]); this.n.push(o.n[i]); this.c.push(o.c[i]); }
    for (let i = 0; i < o.e.length; i++) this.e.push(o.e[i]);
    return this;
  }
}
