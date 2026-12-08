// Zombie navigation: a 2-unit grid over the map. Colliders (inflated by a zombie's radius) and closed doors are blocked.
// A flow field (8-way breadth-first search from every standing player) is rebuilt a few times a second; a zombie walks
// down it toward the nearest player, around planes, counters and walls. Also: grid line-of-sight and a static
// collider grid for fast circle-vs-box pushes.

const CELL = 2, INF = 0x3fffffff;
export class Nav {
  constructor(M) {
    this.M = M;
    const BOUNDS = this.B = M.bounds;
    this.x0 = BOUNDS.x0; this.z0 = BOUNDS.z0;
    this.W = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL); this.H = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL);
    const n = this.W * this.H;
    this.blocked = new Uint8Array(n); this.dist = new Int32Array(n).fill(INF); this.queue = new Int32Array(n);
    // collider buckets (8x8 unit cells) for collision queries
    this.BS = 8; this.BW = Math.ceil((BOUNDS.x1 - BOUNDS.x0 + 40) / this.BS); this.BH = Math.ceil((BOUNDS.z1 - BOUNDS.z0 + 40) / this.BS);
    this.rebuild();
  }
  cell(x, z) {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL);
    if (i < 0 || j < 0 || i >= this.W || j >= this.H) return -1;
    return j * this.W + i;
  }
  center(c) { return [this.x0 + (c % this.W + 0.5) * CELL, this.z0 + (Math.floor(c / this.W) + 0.5) * CELL]; }
  activeColliders() { return this.M.colliders.filter(c => !c.door || !c.off); }
  rebuild() {
    const b = this.blocked; b.fill(0);
    const R = 0.9;
    this.buckets = new Map();
    for (const c of this.M.colliders) {
      if (c.off) continue;
      const raised = (c.y0 || 0) > 0.5;   // survival upper-floor pieces: in the collision buckets, not in the ground grid
      if (!raised) {
      const i0 = Math.max(0, Math.floor((c.x0 - R - this.x0) / CELL)), i1 = Math.min(this.W - 1, Math.floor((c.x1 + R - this.x0) / CELL));
      const j0 = Math.max(0, Math.floor((c.z0 - R - this.z0) / CELL)), j1 = Math.min(this.H - 1, Math.floor((c.z1 + R - this.z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = this.x0 + (i + 0.5) * CELL, cz = this.z0 + (j + 0.5) * CELL;
        if (cx > c.x0 - R && cx < c.x1 + R && cz > c.z0 - R && cz < c.z1 + R) b[j * this.W + i] = 1;
      }
      }
      const bi0 = Math.floor((c.x0 - this.x0 + 20) / this.BS), bi1 = Math.floor((c.x1 - this.x0 + 20) / this.BS);
      const bj0 = Math.floor((c.z0 - this.z0 + 20) / this.BS), bj1 = Math.floor((c.z1 - this.z0 + 20) / this.BS);
      for (let j = bj0; j <= bj1; j++) for (let i = bi0; i <= bi1; i++) { const k = j * this.BW + i; let a = this.buckets.get(k); if (!a) this.buckets.set(k, a = []); a.push(c); }
    }
    for (let i = 0; i < this.W; i++) { b[i] = 1; b[(this.H - 1) * this.W + i] = 1; }
    for (let j = 0; j < this.H; j++) { b[j * this.W] = 1; b[j * this.W + this.W - 1] = 1; }
  }
  // colliders near a circle
  near(x, z, r) {
    const out = [], seen = new Set();
    const i0 = Math.floor((x - r - this.x0 + 20) / this.BS), i1 = Math.floor((x + r - this.x0 + 20) / this.BS);
    const j0 = Math.floor((z - r - this.z0 + 20) / this.BS), j1 = Math.floor((z + r - this.z0 + 20) / this.BS);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = this.buckets.get(j * this.BW + i); if (!a) continue;
      for (const c of a) if (!seen.has(c)) { seen.add(c); out.push(c); }
    }
    return out;
  }
  // push a circle out of every collider it overlaps (slides along walls); returns true if it touched something
  // climber (survival players): walks up stairs, stands on decks, passes under raised floors
  collide(o, r, climber = false) {
    let hit = false;
    const y = o.y || 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.near(o.x, o.z, r + 1)) {
        if (c.off) continue;
        if (c.y0 !== undefined && (y + 2.0 < c.y0 || y >= c.h - 0.05)) continue;   // a raised piece: below it or above it
        if (climber && c.deck && y >= c.h - 0.55) continue;
        if (climber && c.ramp) {   // stairs: you walk on them from the low end, not into their side
          const r = c.rampDir & 3, t = r === 0 ? (o.z - c.z0) / (c.z1 - c.z0) : r === 1 ? (o.x - c.x0) / (c.x1 - c.x0) : r === 2 ? (c.z1 - o.z) / (c.z1 - c.z0) : (c.x1 - o.x) / (c.x1 - c.x0);
          if (y >= Math.max(0, Math.min(1, t)) * c.h - 0.9) continue;
        }
        const nx = Math.max(c.x0, Math.min(o.x, c.x1)), nz = Math.max(c.z0, Math.min(o.z, c.z1));
        let dx = o.x - nx, dz = o.z - nz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; }
        else {   // centre inside the box: leave by the nearest face
          const l = o.x - c.x0, rr = c.x1 - o.x, t = o.z - c.z0, bb = c.z1 - o.z, m = Math.min(l, rr, t, bb);
          if (m === l) o.x = c.x0 - r; else if (m === rr) o.x = c.x1 + r; else if (m === t) o.z = c.z0 - r; else o.z = c.z1 + r;
        }
      }
    }
    const B = this.B; o.x = Math.max(B.x0 + r, Math.min(B.x1 - r, o.x)); o.z = Math.max(B.z0 + r, Math.min(B.z1 - r, o.z));
    return hit;
  }
  // flow field toward the given points
  flow(targets, maxSteps = 1e9) {
    const d = this.dist, q = this.queue, b = this.blocked, W = this.W, H = this.H;
    if (this.touched) { for (let i = 0; i < this.touchedN; i++) d[q[i]] = INF; } else d.fill(INF);
    let head = 0, tail = 0;
    for (const [x, z] of targets) { const c = this.cell(x, z); if (c >= 0 && d[c] !== 0) { d[c] = 0; q[tail++] = c; } }
    while (head < tail) {
      const c = q[head++], i = c % W, j = (c - i) / W, nd = d[c] + 1;
      if (nd > maxSteps) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni; if (b[n] || d[n] <= nd) continue;
        if (di && dj && (b[j * W + ni] || b[nj * W + i])) continue;   // no corner cutting
        d[n] = nd; q[tail++] = n;
      }
    }
    this.touched = true; this.touchedN = tail;   // the queue holds every cell we set: reset only those next time
  }
  // where to walk next from (x,z): a point a few cells down the flow field (or null if unreachable)
  next(x, z) {
    const W = this.W, d = this.dist, b = this.blocked;
    let c = this.cell(x, z); if (c < 0) return null;
    if (d[c] >= INF) {   // standing in a blocked cell (pushed against a wall): use the best open neighbour
      let best = -1, bd = INF;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const n = c + dj * W + di; if (n >= 0 && n < d.length && d[n] < bd) { bd = d[n]; best = n; } }
      if (best < 0) return null; c = best;
    }
    let cur = c;
    for (let step = 0; step < 4; step++) {
      const i = cur % W, j = (cur - i) / W; let best = -1, bd = d[cur];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const n = (j + dj) * W + (i + di); if (n < 0 || n >= d.length || b[n]) continue;
        if (di && dj && (b[j * W + i + di] || b[(j + dj) * W + i])) continue;
        if (d[n] < bd) { bd = d[n]; best = n; }
      }
      if (best < 0) break;
      const [bx, bz] = this.center(best);
      if (step > 0 && !this.los(x, z, bx, bz)) break;
      cur = best;
      if (d[cur] === 0) break;
    }
    if (cur === c && d[c] !== 0) return null;
    return this.center(cur);
  }
  distAt(x, z) { const c = this.cell(x, z); return c < 0 ? INF : this.dist[c]; }
  // grid line of sight (walkable cells only)
  los(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / (CELL * 0.5));
    for (let k = 1; k < n; k++) { const t = k / n, c = this.cell(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (c < 0 || this.blocked[c]) return false; }
    return true;
  }
  walkable(x, z) { const c = this.cell(x, z); return c >= 0 && !this.blocked[c]; }
  // nearest walkable point (spiral search) for spawn points that sit a little inside something
  snap(x, z) {
    if (this.walkable(x, z)) return [x, z];
    for (let r = 1; r < 12; r++) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * Math.PI * 2) * r, pz = z + Math.sin(a / 16 * Math.PI * 2) * r; if (this.walkable(px, pz)) return [px, pz]; }
    return [x, z];
  }
}
export const UNREACHABLE = INF;
