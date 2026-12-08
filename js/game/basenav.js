// Base navigation (Base life update): a fine 0.5-unit grid over the player's base only (around the bed and the
// structures near it), fine enough that a 2-unit doorway is a real opening. The blocked map is rebuilt only when
// structures change (building, breaking, doors, carts); flows over it are small breadth-first searches.
//  - zombies: one multi-source flow toward the targets inside the base (players, base survivors), so they walk in
//    through open doorways and only attack walls when there is no way in (or they get stuck)
//  - survivors: short paths between spots in the base (around walls, through doorways)
const CELL = 0.5, INF = 0x3fffffff, INFLATE = 0.6;

export class BaseNav {
  constructor(cx, cz, half) {
    this.x0 = cx - half; this.z0 = cz - half; this.W = this.H = Math.ceil(half * 2 / CELL);
    const n = this.W * this.H;
    this.blocked = new Uint8Array(n); this.dist = new Int32Array(n).fill(INF); this.tmp = new Int32Array(n);
    this.queue = new Int32Array(n); this.cx = cx; this.cz = cz; this.half = half;
  }
  contains(x, z, m = 0) { return x > this.x0 + m && z > this.z0 + m && x < this.x0 + this.W * CELL - m && z < this.z0 + this.H * CELL - m; }
  cell(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.W || j >= this.H ? -1 : j * this.W + i; }
  center(c) { return [this.x0 + (c % this.W + 0.5) * CELL, this.z0 + (Math.floor(c / this.W) + 0.5) * CELL]; }
  // ground-level colliders only (upper-floor pieces and decks above head height don't block the ground)
  build(colliders) {
    const b = this.blocked; b.fill(0);
    const X1 = this.x0 + this.W * CELL, Z1 = this.z0 + this.H * CELL;
    for (const c of colliders) {
      if (c.off || (c.y0 || 0) > 0.5) continue;
      if (c.x1 < this.x0 - 1 || c.x0 > X1 + 1 || c.z1 < this.z0 - 1 || c.z0 > Z1 + 1) continue;
      const i0 = Math.max(0, Math.floor((c.x0 - INFLATE - this.x0) / CELL)), i1 = Math.min(this.W - 1, Math.floor((c.x1 + INFLATE - this.x0) / CELL));
      const j0 = Math.max(0, Math.floor((c.z0 - INFLATE - this.z0) / CELL)), j1 = Math.min(this.H - 1, Math.floor((c.z1 + INFLATE - this.z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = this.x0 + (i + 0.5) * CELL, z = this.z0 + (j + 0.5) * CELL;
        if (x > c.x0 - INFLATE && x < c.x1 + INFLATE && z > c.z0 - INFLATE && z < c.z1 + INFLATE) b[j * this.W + i] = 1;
      }
    }
    this.dist.fill(INF); this.flowAt = -1;
  }
  bfs(d, seeds) {
    const q = this.queue, b = this.blocked, W = this.W, H = this.H;
    d.fill(INF);
    let head = 0, tail = 0;
    for (const c of seeds) if (c >= 0 && d[c] !== 0) { d[c] = 0; q[tail++] = c; }
    while (head < tail) {
      const c = q[head++], i = c % W, j = (c - i) / W, nd = d[c] + 1;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni; if (b[n] || d[n] <= nd) continue;
        if (di && dj && (b[j * W + ni] || b[nj * W + i])) continue;
        d[n] = nd; q[tail++] = n;
      }
    }
  }
  // zombies: flow toward these points
  flow(points) { this.bfs(this.dist, points.map(([x, z]) => this.cell(x, z))); }
  reachable(x, z) { const c = this.cell(x, z); return c >= 0 && (this.dist[c] < INF || this.nearOpen(c, this.dist) >= 0); }
  nearOpen(c, d) { const W = this.W; let best = -1, bd = INF; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const n = c + dj * W + di; if (n >= 0 && n < d.length && !this.blocked[n] && d[n] < bd) { bd = d[n]; best = n; } } return best; }
  // a point a few cells down the field (straight-line visible), or null when there is no open route from here
  next(x, z, d = this.dist) {
    const W = this.W, b = this.blocked;
    let c = this.cell(x, z); if (c < 0) return null;
    if (d[c] >= INF || b[c]) { c = this.nearOpen(c, d); if (c < 0) return null; }
    let cur = c;
    for (let step = 0; step < 8; step++) {
      const i = cur % W, j = (cur - i) / W; let best = -1, bd = d[cur];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= this.H) continue;
        const n = nj * W + ni; if (b[n]) continue;
        if (di && dj && (b[j * W + ni] || b[nj * W + i])) continue;
        if (d[n] < bd) { bd = d[n]; best = n; }
      }
      if (best < 0) break;
      const [bx, bz] = this.center(best);
      if (step > 1 && !this.los(x, z, bx, bz)) break;
      cur = best; if (d[cur] === 0) break;
    }
    return this.center(cur);
  }
  los(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / (CELL * 0.5));
    for (let k = 1; k < n; k++) { const t = k / n, c = this.cell(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (c < 0 || this.blocked[c]) return false; }
    return true;
  }
  // survivors: waypoints from (x,z) to (tx,tz) around walls; null if there is no way (they then just walk / hop)
  path(x, z, tx, tz) {
    const goal = this.cell(tx, tz), d = this.tmp; if (goal < 0 || this.cell(x, z) < 0) return null;
    this.bfs(d, [goal]);
    const pts = []; let px = x, pz = z;
    for (let k = 0; k < 40; k++) {
      const n = this.next(px, pz, d); if (!n) return pts.length ? pts : null;
      if (Math.hypot(n[0] - px, n[1] - pz) < 0.05) break;
      pts.push(n); px = n[0]; pz = n[1];
      if (Math.hypot(tx - px, tz - pz) < 0.8) break;
    }
    return pts;
  }
}
export const BASE_INF = INF;
