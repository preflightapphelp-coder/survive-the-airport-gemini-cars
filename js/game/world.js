// The game itself (runs on the solo player's machine or on the co-op host): rounds, zombies, spawning, damage and
// points, doors, buying, perks, grenades, downs and revives. A co-op guest keeps a replica that is filled from the host's
// snapshots (applySnap) and only moves its own player locally.
import {
  WEAPONS, PERKS, PERK_ORDER, perkStats, magSize, zombieHp, zombieCount, runnerChance, walkSpeed, runSpeed, zombieDamage,
  START_POINTS, PTS, GRENADE_PRICE, AMMO_CRATE_PRICE, MAX_NADES,
} from './defs.js';
import { zoneAt } from './map.js';
import { UNREACHABLE } from './nav.js';

export const PLAYER_R = 0.95, ZOMBIE_R = 0.85, HEAD_Y = 3.05, HEAD_R = 0.72, BODY_H = 2.65, MUZZLE_Y = 2.35;
const BREAK_FIRST = 4, BREAK = 9, BLEED = 30, REVIVE_TIME = 3, ZOMBIE_LOOKS = 6;

let ZID = 1;
export function newPlayer(id, name, av, local = false) {
  return {
    id, name: name || 'Survivor', av, local, x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, yaw: Math.PI, hp: 100, down: false, dead: false,
    bleed: 0, revT: 0, revBy: null, points: START_POINTS, kills: 0, heads: 0, downs: 0, revives: 0, perks: {}, nades: 2,
    stamina: 1, sprint: false, ads: false, weapons: [{ key: 'pistol', mag: WEAPONS.pistol.mag, res: WEAPONS.pistol.reserve }], cur: 0,
    reloadT: 0, fireCd: 0, meleeT: 0, lastHurt: -99, selfRev: 0, walkPh: 0, wkey: 'pistol', useHeld: false, aim: [0, 0, -1],
    shotT: 0, hurtT: 0, picked: true, offer: null, moved: 0,
  };
}

export class World {
  constructor(M, nav, { authority = true, onEvent = null } = {}) {
    this.M = M; this.nav = nav; this.authority = authority;
    this.players = new Map(); this.zombies = []; this.nades = []; this.ev = [];
    this.round = 0; this.phase = 'pre'; this.phaseT = BREAK_FIRST; this.toSpawn = 0; this.spawnT = 0;
    this.time = 0; this.flowT = 0; this.over = false; this.stats = null; this.paused = false;
    this.M.zones.forEach(z => z.active = z.id === 'apron');
    this.spawnPts = M.spawns.map(s => { const [x, z] = nav.snap(s.x, s.z); return { ...s, x, z }; });
  }
  emit(e) { this.ev.push(e); }
  get list() { return [...this.players.values()]; }
  standing() { return this.list.filter(p => !p.down && !p.dead); }
  addPlayer(P, i = this.players.size) {
    const s = this.M.start[i % this.M.start.length]; P.x = s[0]; P.z = s[1];
    P.hp = perkStats(P.perks).maxHp;
    this.players.set(P.id, P);
    if (this.round > 0 && this.phase === 'active') { P.dead = true; P.respawnNext = true; }   // joined mid-round: in next round
    return P;
  }
  stats_(P) { return perkStats(P.perks); }

  // ------------------------------------------------------------------ main tick (authority)
  update(dt) {
    if (!this.authority || this.over || this.paused) return;
    this.time += dt;
    const players = this.list;
    // rounds
    if (this.phase === 'pre' || this.phase === 'break') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this.startRound(this.round + 1);
    } else if (this.phase === 'active') {
      if (this.toSpawn <= 0 && this.zombies.every(z => z.dead)) this.endRound();
    } else if (this.phase === 'perk') {
      if (players.every(p => p.picked)) { this.phase = 'break'; this.phaseT = BREAK; this.emit({ k: 'phase', phase: 'break' }); }
    }
    // spawning
    if (this.phase === 'active' && this.toSpawn > 0) {
      this.spawnT -= dt;
      const cap = 24 + 6 * (players.length - 1);
      if (this.spawnT <= 0 && this.zombies.filter(z => !z.dead).length < cap) {
        if (this.spawnOne()) { this.toSpawn--; this.spawnT = Math.max(0.35, 1.9 - this.round * 0.1) * (0.7 + Math.random() * 0.6); }
        else this.spawnT = 0.5;
      }
    }
    // navigation field toward standing players
    this.flowT -= dt;
    if (this.flowT <= 0) { this.flowT = 0.25; const st = this.standing(); this.nav.flow((st.length ? st : players).map(p => [p.x, p.z])); }
    this.updateZombies(dt);
    this.updateNades(dt);
    this.updatePlayers(dt);
  }

  startRound(n) {
    this.round = n; this.phase = 'active';
    const nP = this.list.filter(p => !p.left).length || 1;
    this.toSpawn = zombieCount(n, nP); this.spawnT = 1.5;
    for (const p of this.list) {
      if (p.dead && !this.over) {   // co-op: bled-out players come back at the start of the next round
        p.dead = false; p.down = false; p.hp = perkStats(p.perks).maxHp; p.respawnNext = false;
        const s = this.standing().find(q => q !== p) || { x: this.M.start[0][0], z: this.M.start[0][1] };
        p.x = s.x + 2; p.z = s.z + 2; this.emit({ k: 'respawn', id: p.id, x: p.x, z: p.z });
      }
      p.nades = Math.min(MAX_NADES, p.nades + 2);
    }
    this.emit({ k: 'round', n });
  }
  endRound() {
    this.emit({ k: 'roundEnd', n: this.round });
    if (this.round % 5 === 0) {
      this.phase = 'perk';
      for (const p of this.list) {
        const pool = PERK_ORDER.filter(k => (p.perks[k] || 0) < PERKS[k].max);
        const cards = [];
        while (cards.length < 3 && pool.length) cards.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        p.offer = cards; p.picked = !cards.length;
        if (cards.length) this.emit({ k: 'offer', id: p.id, cards });
      }
    } else { this.phase = 'break'; this.phaseT = BREAK; }
  }
  pickPerk(id, key) {
    const p = this.players.get(id);
    if (!p || p.picked || !p.offer || !p.offer.includes(key)) return false;
    const before = perkStats(p.perks).maxHp;
    p.perks[key] = (p.perks[key] || 0) + 1; p.picked = true; p.offer = null;
    if (key === 'revive') p.selfRev = (p.selfRev || 0) + 1;
    const st = perkStats(p.perks); if (st.maxHp > before) p.hp += st.maxHp - before;
    this.emit({ k: 'perk', id, key, lvl: p.perks[key] });
    return true;
  }

  // ------------------------------------------------------------------ spawning
  spawnOne() {
    const st = this.standing(); if (!st.length) return false;
    const act = new Set(this.M.zones.filter(z => z.active).map(z => z.id));
    let pts = this.spawnPts.filter(s => act.has(s.zone));
    const dmin = (s) => Math.min(...st.map(p => Math.hypot(p.x - s.x, p.z - s.z)));
    let good = pts.filter(s => { const d = dmin(s); return d > 18 && d < 120 && this.nav.distAt(s.x, s.z) < UNREACHABLE; });
    if (!good.length) good = pts.filter(s => dmin(s) > 12 && this.nav.distAt(s.x, s.z) < UNREACHABLE);
    if (!good.length) return false;
    good.sort((a, b) => dmin(a) - dmin(b));
    const s = good[Math.floor(Math.pow(Math.random(), 1.6) * Math.min(good.length, 8))];
    const r = this.round, runner = Math.random() < runnerChance(r);
    const hp = zombieHp(r) * (runner ? 0.85 : 1);
    const z = {
      id: ZID++, x: s.x + (Math.random() - 0.5) * 2, z: s.z + (Math.random() - 0.5) * 2, y: -3.6, yaw: Math.random() * 6.28, hp, maxHp: hp,
      speed: (runner ? runSpeed(r) : walkSpeed(r)) * (0.9 + Math.random() * 0.2), runner, state: 'rise', t: 0, atkT: 0, atkCd: 0.6,
      look: Math.floor(Math.random() * ZOMBIE_LOOKS), dead: false, headless: false, hitT: 0, ph: Math.random() * 6, stuck: 0, lastX: s.x, lastZ: s.z,
      far: 0, kind: s.kind, scale: 0.94 + Math.random() * 0.14, vx: 0, vz: 0,
    };
    this.zombies.push(z);
    this.emit({ k: 'spawn', x: z.x, z: z.z, kind: s.kind });
    return true;
  }

  // story start: a zombie that is already up and chasing (the swarm from the plane)
  spawnAt(x, z, o = {}) {
    const [sx, sz] = this.nav.snap(x, z), r = Math.max(1, this.round), hp = zombieHp(r);
    const zz = { id: ZID++, x: sx, z: sz, y: 0, yaw: o.yaw ?? Math.random() * 6.28, hp, maxHp: hp, speed: walkSpeed(r) * (o.fast ? 1.25 : 1) * (0.9 + Math.random() * 0.2), runner: !!o.runner,
      state: 'chase', t: 2, atkT: 0, atkCd: 0.6, look: o.look ?? Math.floor(Math.random() * ZOMBIE_LOOKS), dead: false, headless: false, hitT: 0, ph: Math.random() * 6, stuck: 0, lastX: sx, lastZ: sz, far: 0, kind: 'story', scale: 0.96 + Math.random() * 0.1, vx: 0, vz: 0 };
    this.zombies.push(zz); return zz;
  }

  // ------------------------------------------------------------------ zombies
  updateZombies(dt) {
    const st = this.standing();
    // spatial hash for separation
    const H = new Map(), key = (x, z) => (Math.floor(x / 4) & 0xffff) * 65536 + (Math.floor(z / 4) & 0xffff);
    for (const z of this.zombies) if (!z.dead) { const k = key(z.x, z.z); let a = H.get(k); if (!a) H.set(k, a = []); a.push(z); }
    for (const z of this.zombies) {
      z.t += dt; z.hitT = Math.max(0, z.hitT - dt);
      if (z.dead) { continue; }
      if (z.state === 'rise') {
        z.y = Math.min(0, -3.6 + z.t * 3.4);
        if (z.t > 1.1) { z.state = 'chase'; z.y = 0; }
        continue;
      }
      // nearest standing player
      let tgt = null, td = 1e9;
      for (const p of st) { const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < td) { td = d; tgt = p; } }
      if (z.state === 'attack') {
        z.atkT += dt;
        if (tgt) z.yaw = turnTo(z.yaw, Math.atan2(tgt.x - z.x, tgt.z - z.z), dt * 6);
        if (z.atkT >= 0.5 && !z.struck) {
          z.struck = true;
          for (const p of st) if (Math.hypot(p.x - z.x, p.z - z.z) < 3.3) { this.hurt(p, zombieDamage(this.round), z); break; }
        }
        if (z.atkT >= 1.05) { z.state = 'chase'; z.atkCd = 0.25; }
        continue;
      }
      z.atkCd -= dt;
      if (!tgt) { z.vx *= 0.9; z.vz *= 0.9; continue; }
      if (td < 2.6 && z.atkCd <= 0) { z.state = 'attack'; z.atkT = 0; z.struck = false; this.emit({ k: 'zatk', x: z.x, z: z.z }); continue; }
      // steering: straight at the player when there is a clear line, otherwise down the flow field
      let gx, gz;
      if (td < 16 && this.nav.los(z.x, z.z, tgt.x, tgt.z)) { gx = tgt.x; gz = tgt.z; }
      else { const n = this.nav.next(z.x, z.z); if (n) { gx = n[0]; gz = n[1]; } else { gx = tgt.x; gz = tgt.z; } }
      let dx = gx - z.x, dz = gz - z.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      // separation from neighbours
      let sx = 0, sz = 0;
      const k0x = Math.floor(z.x / 4), k0z = Math.floor(z.z / 4);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const arr = H.get(((k0x + a) & 0xffff) * 65536 + ((k0z + b) & 0xffff)); if (!arr) continue;
        for (const o of arr) { if (o === z) continue; const ox = z.x - o.x, oz = z.z - o.z, d = Math.hypot(ox, oz); if (d < 1.9 && d > 1e-4) { sx += ox / d * (1.9 - d); sz += oz / d * (1.9 - d); } }
      }
      const sp = (td < 2.8 ? z.speed * 0.4 : z.speed) * (z.hitT > 0 ? 0.3 : 1);
      const wx = dx * sp + sx * 3, wz = dz * sp + sz * 3;
      const k = 1 - Math.exp(-dt * 6);
      z.vx += (wx - z.vx) * k; z.vz += (wz - z.vz) * k;
      z.x += z.vx * dt; z.z += z.vz * dt;
      this.nav.collide(z, ZOMBIE_R);
      // keep off players (they body-block each other; the player gets nudged too)
      for (const p of st) { const ox = z.x - p.x, oz = z.z - p.z, d = Math.hypot(ox, oz), m = ZOMBIE_R + PLAYER_R; if (d < m && d > 1e-4) { const push = (m - d); z.x += ox / d * push * 0.6; z.z += oz / d * push * 0.6; if (p.local || this.authority) { p.pushX = (p.pushX || 0) - ox / d * push * 0.4; p.pushZ = (p.pushZ || 0) - oz / d * push * 0.4; } } }
      const sp2 = Math.hypot(z.vx, z.vz);
      if (sp2 > 0.3) z.yaw = turnTo(z.yaw, Math.atan2(z.vx, z.vz), dt * (z.runner ? 9 : 5));
      z.ph += sp2 * dt * (z.runner ? 0.55 : 0.75);
      // stuck / too far: come back through a spawn point near the players
      const moved = Math.hypot(z.x - z.lastX, z.z - z.lastZ); z.lastX = z.x; z.lastZ = z.z;
      z.stuck = moved < dt * 0.6 && td > 6 ? z.stuck + dt : Math.max(0, z.stuck - dt * 2);
      z.far = td > 150 ? z.far + dt : 0;
      if (z.stuck > 6 || z.far > 5) this.respawnZombie(z);
      if (Math.random() < dt * 0.22) this.emit({ k: 'groan', x: z.x, z: z.z, r: z.runner ? 1 : 0 });
    }
    // drop dead bodies after their fall
    this.zombies = this.zombies.filter(z => !z.dead || z.t < 2.2);
  }
  respawnZombie(z) {
    const st = this.standing(); if (!st.length) return;
    const act = new Set(this.M.zones.filter(q => q.active).map(q => q.id));
    const dmin = (s) => Math.min(...st.map(p => Math.hypot(p.x - s.x, p.z - s.z)));
    const c = this.spawnPts.filter(s => act.has(s.zone) && dmin(s) > 18 && dmin(s) < 90);
    if (!c.length) { z.stuck = 0; z.far = 0; return; }
    const s = c[Math.floor(Math.random() * c.length)];
    z.x = s.x; z.z = s.z; z.y = -3.6; z.state = 'rise'; z.t = 0; z.stuck = 0; z.far = 0; z.lastX = s.x; z.lastZ = s.z;
  }

  // ------------------------------------------------------------------ players (authority side)
  updatePlayers(dt) {
    for (const p of this.list) {
      if (p.dead) continue;
      const S = perkStats(p.perks);
      if (p.down) {
        p.bleed -= dt;
        // solo self-revive (Quick Revive)
        if (p.selfReviving) { if (p.bleed <= BLEED - 3) { this.revive(p, null); } continue; }
        // revive by a teammate holding E nearby
        const r = this.list.find(q => q !== p && !q.down && !q.dead && q.useHeld && Math.hypot(q.x - p.x, q.z - p.z) < 3.6);
        if (r) {
          p.revT += dt / (REVIVE_TIME * perkStats(r.perks).reviveMult); p.revBy = r.id;
          if (p.revT >= 1) { r.revives++; this.revive(p, r); }
        } else { p.revT = Math.max(0, p.revT - dt * 0.5); p.revBy = null; }
        if (p.bleed <= 0) { p.down = false; p.dead = true; p.revT = 0; this.emit({ k: 'bleedout', id: p.id }); this.checkOver(); }
        continue;
      }
      // regeneration
      if (this.time - p.lastHurt > S.regenDelay && p.hp < S.maxHp) p.hp = Math.min(S.maxHp, p.hp + 30 * S.regenMult * dt);
    }
  }
  hurt(p, dmg, z) {
    if (p.down || p.dead) return;
    const S = perkStats(p.perks);
    p.hp -= dmg * (1 - S.armor); p.lastHurt = this.time;
    this.emit({ k: 'hurt', id: p.id, x: z ? z.x : p.x, z: z ? z.z : p.z });
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downs++; p.bleed = BLEED; p.revT = 0;
      const others = this.list.filter(q => q !== p && !q.left);
      if (!others.length && p.selfRev > 0) { p.selfRev--; p.perks.revive = Math.max(0, (p.perks.revive || 1) - 1); if (!p.perks.revive) delete p.perks.revive; p.selfReviving = true; this.emit({ k: 'down', id: p.id, self: true }); }
      else this.emit({ k: 'down', id: p.id });
      this.checkOver();
    }
  }
  revive(p, by) {
    p.down = false; p.selfReviving = false; p.revT = 0; p.hp = perkStats(p.perks).maxHp * 0.5; p.lastHurt = this.time;
    // push nearby zombies back a little so a revive is not an instant re-down
    for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - p.x, z.z - p.z) < 6) { const d = Math.hypot(z.x - p.x, z.z - p.z) || 1; z.x += (z.x - p.x) / d * 3; z.z += (z.z - p.z) / d * 3; this.nav.collide(z, ZOMBIE_R); }
    this.emit({ k: 'revived', id: p.id, by: by ? by.id : null });
  }
  checkOver() {
    if (this.over) return;
    const alive = this.list.filter(p => !p.left && !p.down && !p.dead);
    const selfRev = this.list.some(p => p.selfReviving);
    if (!alive.length && !selfRev) {
      this.over = true; this.phase = 'over';
      this.stats = { round: this.round, players: this.list.map(p => ({ id: p.id, name: p.name, kills: p.kills, heads: p.heads, points: p.earned || 0, downs: p.downs, revives: p.revives })) };
      this.emit({ k: 'over', stats: this.stats });
    }
  }

  // ------------------------------------------------------------------ damage
  award(P, pts) { const S = perkStats(P.perks); const a = Math.round(pts * S.ptsMult); P.points += a; P.earned = (P.earned || 0) + a; return a; }
  damageZombie(z, dmg, P, { head = false, melee = false, boom = false, via = 'shot' } = {}) {
    if (z.dead || z.state === 'rise' && z.y < -2.4) return 0;
    z.hp -= dmg; z.hitT = 0.14;
    let pts = 0;
    if (z.hp <= 0) {
      z.dead = true; z.t = 0; z.headless = head && !boom; z.killDir = P ? Math.atan2(z.x - P.x, z.z - P.z) : 0;
      if (P) { P.kills++; if (head) P.heads++; pts = this.award(P, melee ? PTS.melee : head ? PTS.head : PTS.kill); }
      this.emit({ k: 'kill', id: z.id, by: P ? P.id : null, head, pts, x: z.x, z: z.z, melee, via: melee ? 'melee' : via });
    } else if (P && !boom) pts = this.award(P, PTS.hit);
    return pts;
  }
  // a fired shot: origin + one direction per pellet, resolved against walls and zombies
  resolveShot(P, o, dirs, wkey) {
    const W = WEAPONS[wkey]; if (!W) return [];
    const S = perkStats(P.perks), ends = [], hits = [];
    for (const d of dirs) {
      const wallT = this.rayWalls(o, d, W.range);
      const cand = [];
      for (const z of this.zombies) {
        if (z.dead || (z.state === 'rise' && z.y < -2.2)) continue;
        const r = rayZombie(o, d, z, wallT); if (r) cand.push(r);
      }
      cand.sort((a, b) => a.t - b.t);
      let end = wallT, left = W.pierce || 1;
      for (const c of cand) {
        if (left <= 0) break;
        let dmg = W.dmg * S.dmgMult;
        if (W.falloff && c.t > W.falloff) dmg *= Math.max(0.35, 1 - (c.t - W.falloff) / (W.range - W.falloff));
        if (c.head) dmg *= W.headMult;
        const hx = o[0] + d[0] * c.t, hy = o[1] + d[1] * c.t, hz = o[2] + d[2] * c.t;
        const pts = this.damageZombie(c.z, dmg, P, { head: c.head });
        hits.push({ x: hx, y: hy, z: hz, head: c.head, kill: c.z.dead, pts, zid: c.z.id });
        if (S.boomChance && Math.random() < S.boomChance) this.explode(hx, hz, 5.5, 90 + this.round * 14, P, 'round');
        left--; end = c.t;
      }
      if (left > 0) end = wallT;
      ends.push([o[0] + d[0] * end, o[1] + d[1] * end, o[2] + d[2] * end]);
    }
    this.emit({ k: 'shot', by: P.id, o, ends, w: wkey, hits });
    return hits;
  }
  rayWalls(o, d, maxT) {
    let best = maxT;
    for (const c of this.M.colliders) {
      if (c.off || !c.shoot) continue;
      const t = rayBox(o, d, c, best); if (t !== null && t < best) best = t;
    }
    if (d[1] < -1e-4) { const tg = -o[1] / d[1]; if (tg > 0 && tg < best) best = tg; }
    return best;
  }
  melee(P) {
    const S = perkStats(P.perks); let n = 0;
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    const zs = this.zombies.filter(z => !z.dead && z.state !== 'rise').map(z => ({ z, d: Math.hypot(z.x - P.x, z.z - P.z) })).filter(o => o.d < 3.6).sort((a, b) => a.d - b.d);
    for (const { z, d } of zs) {
      const dot = ((z.x - P.x) * fx + (z.z - P.z) * fz) / (d || 1);
      if (dot < Math.cos(S.meleeArc)) continue;
      this.damageZombie(z, 160 * S.meleeMult, P, { melee: true });
      if (!z.dead) { z.x += fx * 1.6; z.z += fz * 1.6; this.nav.collide(z, ZOMBIE_R); z.atkCd = 0.6; }
      if (++n >= 2) break;
    }
    this.emit({ k: 'melee', by: P.id, hit: n > 0, x: P.x, z: P.z });
  }
  throwNade(P, o, v) {
    this.nades.push({ x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], t: 0, by: P.id });
    this.emit({ k: 'nade', by: P.id });
  }
  updateNades(dt) {
    for (const n of this.nades) {
      n.t += dt; n.vy -= 38 * dt;
      const ox = n.x, oz = n.z;
      n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt;
      if (n.y < 0.25) { n.y = 0.25; if (n.vy < 0) n.vy *= -0.32; n.vx *= 0.7; n.vz *= 0.7; }
      for (const c of this.nav.near(n.x, n.z, 1)) if (!c.off && n.y < c.h && n.x > c.x0 && n.x < c.x1 && n.z > c.z0 && n.z < c.z1) {
        if (ox <= c.x0 || ox >= c.x1) n.vx *= -0.4; else n.vz *= -0.4;
        n.x = ox; n.z = oz;
      }
      if (n.t > 1.7) { n.done = true; this.explode(n.x, n.z, 10, 420 + this.round * 25, this.players.get(n.by), 'nade'); }
    }
    this.nades = this.nades.filter(n => !n.done);
  }
  explode(x, z, r, dmg, P, kind) {
    for (const zz of this.zombies) {
      if (zz.dead) continue;
      const d = Math.hypot(zz.x - x, zz.z - z); if (d > r) continue;
      this.damageZombie(zz, dmg * (1 - 0.6 * d / r), P, { boom: kind === 'round', via: 'boom' });
    }
    this.emit({ k: 'boom', x, z, r, kind });
  }

  // ------------------------------------------------------------------ buying (authority checks points)
  // what: {kind:'door', id} | {kind:'wall', wpn} | {kind:'store', item}
  priceOf(P, what) {
    if (what.kind === 'door') { const d = this.M.doors.find(q => q.id === what.id); return d && !d.open ? d.cost : null; }
    if (what.kind === 'wall' || (what.kind === 'store' && WEAPONS[what.item])) {
      const k = what.kind === 'wall' ? what.wpn : what.item, W = WEAPONS[k];
      return what.has ? W.ammoPrice : W.price;
    }
    if (what.kind === 'store' && what.item === 'nades') return GRENADE_PRICE;
    if (what.kind === 'store' && what.item === 'crate') return AMMO_CRATE_PRICE;
    return null;
  }
  buy(P, what) {
    const price = this.priceOf(P, what);
    if (price === null || P.down || P.dead) return { ok: false, why: 'Not available' };
    if (P.points < price) return { ok: false, why: 'Not enough points' };
    if (what.kind === 'door') {
      const d = this.M.doors.find(q => q.id === what.id);
      if (!d.zones.some(z => this.M.zones.find(q => q.id === z).active)) return { ok: false, why: 'Locked' };
      P.points -= price; this.openDoor(d.id, P.id);
      return { ok: true, price };
    }
    if (what.kind === 'store' && what.item === 'nades' && P.nades >= MAX_NADES) return { ok: false, why: 'Grenades full' };
    P.points -= price;
    if (what.kind === 'store' && what.item === 'nades') P.nades = Math.min(MAX_NADES, P.nades + 2);
    this.emit({ k: 'buy', id: P.id, what, price });
    return { ok: true, price };
  }
  openDoor(id, by) {
    const d = this.M.doors.find(q => q.id === id); if (!d || d.open) return;
    d.open = true; d.col.off = true;
    for (const zid of d.zones) { const Z = this.M.zones.find(q => q.id === zid); if (!Z.active) { Z.active = true; this.emit({ k: 'zone', id: zid, name: Z.name }); } }
    this.nav.rebuild(); this.flowT = 0;
    this.emit({ k: 'door', id, by });
  }

  // ------------------------------------------------------------------ co-op replication
  snap() {
    return {
      r: this.round, ph: this.phase, pt: Math.round(this.phaseT * 10) / 10, left: this.toSpawn, over: this.over ? this.stats : null,
      doors: this.M.doors.filter(d => d.open).map(d => d.id),
      z: this.zombies.map(z => [z.id, r1(z.x), r1(z.z), r1(z.y), r2(z.yaw), z.dead ? 3 : z.state === 'attack' ? 2 : z.state === 'rise' ? 1 : 0, Math.round(100 * Math.max(0, z.hp) / z.maxHp), z.look, z.runner ? 1 : 0, z.headless ? 1 : 0, r2(z.ph), r2(z.atkT || 0), r2(z.killDir || 0), r2(z.scale)]),
      p: this.list.map(p => ({ id: p.id, nm: p.name, av: p.av, x: r1(p.x), z: r1(p.z), y: r1(p.y), yaw: r2(p.yaw), hp: Math.round(p.hp), dn: p.down ? 1 : 0, dd: p.dead ? 1 : 0, bl: Math.round(p.bleed), rv: r2(p.revT), pts: p.points, k: p.kills, h: p.heads, w: p.wkey, pk: p.perks, sp: p.sprint ? 1 : 0, ads: p.ads ? 1 : 0, ph: r2(p.walkPh), mv: r2(p.moved || 0), sr: p.selfRev || 0, srv: p.selfReviving ? 1 : 0, of: p.picked ? null : p.offer, nd: p.nades, er: p.earned || 0, rvs: p.revives, dns: p.downs })),
      n: this.nades.map(n => [r1(n.x), r1(n.y), r1(n.z)]),
      pl: this.M.myPlane ? [this.M.myPlane.state.front, this.M.myPlane.state.rear, this.M.myPlane.state.slide] : null,
    };
  }
  applySnap(s, localId) {
    this.round = s.r; this.phase = s.ph; this.phaseT = s.pt; this.toSpawn = s.left;
    for (const id of s.doors) { const d = this.M.doors.find(q => q.id === id); if (d && !d.open) this.openDoor(id, null); }
    if (s.over && !this.over) { this.over = true; this.stats = s.over; }
    // zombies: keep objects (for interpolation in the view), drop missing ones
    const seen = new Set(), byId = new Map(this.zombies.map(z => [z.id, z]));
    const now = performance.now();
    for (const a of s.z) {
      let z = byId.get(a[0]);
      if (!z) { z = { id: a[0], x: a[1], z: a[2], y: a[3], yaw: a[4], t: 0, ix: a[1], iz: a[2], iyaw: a[4] }; this.zombies.push(z); }
      z.px = z.ix ?? a[1]; z.pz = z.iz ?? a[2]; z.pyaw = z.iyaw ?? a[4]; z.at = now;
      z.x = a[1]; z.z = a[2]; z.y = a[3]; z.yaw = a[4];
      const st = a[5]; z.dead = st === 3; z.state = st === 2 ? 'attack' : st === 1 ? 'rise' : 'chase';
      if (z.dead && !z.wasDead) { z.t = 0; z.wasDead = true; }
      z.hpPct = a[6]; z.look = a[7]; z.runner = !!a[8]; z.headless = !!a[9]; z.ph = a[10]; z.atkT = a[11]; z.killDir = a[12]; z.scale = a[13];
      seen.add(a[0]);
    }
    this.zombies = this.zombies.filter(z => seen.has(z.id));
    const pseen = new Set();
    for (const q of s.p) {
      pseen.add(q.id);
      let p = this.players.get(q.id);
      if (!p) { p = newPlayer(q.id, q.nm, q.av, q.id === localId); this.players.set(q.id, p); }
      p.name = q.nm; p.av = q.av; p.hp = q.hp; p.down = !!q.dn; p.dead = !!q.dd; p.bleed = q.bl; p.revT = q.rv; p.points = q.pts; p.kills = q.k; p.heads = q.h; p.perks = q.pk || {};
      p.selfRev = q.sr; p.selfReviving = !!q.srv; p.nades = q.nd; p.earned = q.er; p.revives = q.rvs; p.downs = q.dns;
      if (q.of && p.picked !== false) { p.offer = q.of; p.picked = false; } else if (!q.of) { p.picked = true; p.offer = null; }
      if (q.id !== localId) {
        p.px = p.ix ?? q.x; p.pz = p.iz ?? q.z; p.pyaw = p.iyaw ?? q.yaw; p.at = now;
        p.x = q.x; p.z = q.z; p.y = q.y; p.yaw = q.yaw; p.wkey = q.w; p.sprint = !!q.sp; p.ads = !!q.ads; p.walkPh = q.ph; p.moved = q.mv;
      } else if (q.respawned) { p.x = q.x; p.z = q.z; }
    }
    for (const id of [...this.players.keys()]) if (!pseen.has(id)) this.players.delete(id);
    this.nades = s.n.map(a => ({ x: a[0], y: a[1], z: a[2] }));
    if (s.pl && this.M.myPlane) { const st = this.M.myPlane.state; st.front = s.pl[0]; st.rear = s.pl[1]; st.slide = s.pl[2]; }
  }
}

const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
export function turnTo(a, b, k) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); }
// ray (origin o, unit dir d) vs axis-aligned box from y=0 to c.h; returns entry t or null
export function rayBox(o, d, c, maxT) {
  let t0 = 0, t1 = maxT;
  const sl = (oo, dd, lo, hi) => {
    if (Math.abs(dd) < 1e-9) return oo >= lo && oo <= hi;
    let a = (lo - oo) / dd, b = (hi - oo) / dd; if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 <= t1;
  };
  if (!sl(o[0], d[0], c.x0, c.x1) || !sl(o[2], d[2], c.z0, c.z1) || !sl(o[1], d[1], c.y0 ?? -1, c.h)) return null;   // y0: survival upper-floor pieces
  return t0 > 0.05 ? t0 : null;
}
// ray vs a zombie: head sphere first, then the body (vertical cylinder)
export function rayZombie(o, d, z, maxT) {
  const s = z.scale || 1, y0 = z.y || 0;
  const fwd = (z.runner ? 0.9 : 0.54) * s, hx = z.x + Math.sin(z.yaw) * fwd, hz = z.z + Math.cos(z.yaw) * fwd, hy = y0 + (z.runner ? 2.83 : 2.97) * s, hr = HEAD_R * s * 1.05;
  let best = null;
  if (!z.headless) {
    const ox = o[0] - hx, oy = o[1] - hy, oz = o[2] - hz;
    const b = ox * d[0] + oy * d[1] + oz * d[2], c = ox * ox + oy * oy + oz * oz - hr * hr, disc = b * b - c;
    if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < maxT) best = { t, head: true, z }; }
  }
  const r = ZOMBIE_R * s * 1.05;
  const ox = o[0] - z.x, oz = o[2] - z.z, a = d[0] * d[0] + d[2] * d[2];
  if (a > 1e-9) {
    const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / a, (-b + sq) / a]) {
        if (t <= 0 || t >= maxT) continue;
        const y = o[1] + d[1] * t - y0;
        if (y >= 0 && y <= BODY_H * s) { if (!best || t < best.t) best = { t, head: false, z }; break; }
      }
    }
  }
  return best;
}
