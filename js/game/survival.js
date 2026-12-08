// Survive the Airport: the survival world. Endless, open, solo. Day/night clock, hunger/thirst, roaming zombies that
// hear and see you, night hordes that go for you and your base, looting with loot tables by area danger, inventory,
// crafting, building (structures with health that zombies break), survivors with mission chains who can join your base,
// XP and the skill tree, and a save that holds all of it.
import { World, newPlayer, turnTo, PLAYER_R, ZOMBIE_R } from './world.js';
export { newPlayer };
import { ITEMS, MELEE, LOOT, SEARCH_TIME, PIECES, RECIPES, SKILLS, SKILL_BRANCHES, NPCS, xpForLevel, START_ITEMS, LEVEL_H } from './items.js';
import { BaseNav, BASE_INF } from './basenav.js';
import { zoneAt } from './map.js';
import { UNREACHABLE } from './nav.js';

export const DAY_LEN = 20 * 60, NIGHT_LEN = 8 * 60, CYCLE = DAY_LEN + NIGHT_LEN;
let ZID = 100000, UID = 1, SID = 1;
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- skills -> numbers
export function skillStats(P) {
  const r = (id) => (P.skills && P.skills[id]) || 0;
  return {
    drain: 1 - 0.15 * r('stomach'), maxHp: 100 + 20 * r('tough'), heal: 1 + 0.5 * r('healer'), food: 1 + 0.2 * r('cook'), nightEyes: r('nighteyes'),
    search: 1 / (1 + 0.25 * r('quick')), extraRolls: r('keen'), lucky: r('lucky'), carry: 10 * r('mule'), ammo: 1 + 0.5 * r('ammo'),
    melee: 1 + 0.2 * r('brawler'), gun: 1 + 0.15 * r('marksman'), reload: 1 - 0.15 * r('marksman'), stam: 1 + 0.25 * r('endurance'), armor: 0.1 * r('thick'), head: r('headhunter') ? 1.4 : 1,
    build: 1 - 0.15 * r('thrifty'), structHp: 1 + 0.25 * r('reinforced'), engineer: !!r('engineer'), craft: r('fastcraft') ? 0.6 : 1, repair: !!r('handyman'),
  };
}

export class SurvivalWorld extends World {
  constructor(M, nav, { authority = true } = {}) {
    M.colliders = M.colliders.filter(c => !c.struct && !c.movable);   // a fresh world: no leftovers from an earlier game
    nav.rebuild();
    super(M, nav, { authority });
    this.savedPlayers = {}; this.sver = 1;
    this.mode = 'survival';
    this.M.zones.forEach(z => z.active = true);
    this.day = 1; this.clock = 60; this.total = 0; this.phase = 'survival'; this.round = 0;
    this.structs = []; this.bags = []; this.fires = []; this.noiseT = 0; this.spawnT = 0; this.hordeT = 0; this.flowT = 0;
    this.power = false; this.found = {}; this.bed = null; this.npcs = [];
    for (const c of M.containers) { c.empty = false; c.refillAt = 0; c.locked = ['security', 'gun_shop', 'tower'].includes(c.kind) && Math.random() < 0.5; }
    this.movables = []; this.navDirty = 0; this.makeMovables();
    for (const d of NPCS) { const p = M.places[d.at]; if (p) this.npcs.push({ id: d.id, def: d, x: p[0], z: p[1], home: [p[0], p[1]], yaw: Math.random() * 6, state: 'hidden', step: 0, done: false, kills: 0, hp: 100, fed: 1, walk: 0, timer: 0 }); }
  }
  // pushable baggage carts and seat rows, scattered over the aprons and the terminals (seeded, so saves line up)
  makeMovables() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots = { apron: ['cart', 10], apron2: ['cart', 10], cargo: ['cart', 6], ccon: ['seats', 6], dcon: ['seats', 6], t2: ['seats', 6], checkpoint: ['seats', 2], foodcourt: ['seats', 3], mx: ['cart', 3] };
    for (const Z of this.M.zones) {
      const sp = spots[Z.id]; if (!sp) continue;
      let n = sp[1], tries = 0;
      while (n > 0 && tries++ < 300) {
        const r = Z.rects[Math.floor(rnd() * Z.rects.length)], x = r[0] + 4 + rnd() * (r[2] - r[0] - 8), z = r[1] + 4 + rnd() * (r[3] - r[1] - 8);
        const type = sp[0], rot = rnd() < 0.5 ? 0 : 1, [w, d] = type === 'cart' ? [2.8, 4.8] : [5.8, 1.4];
        const hw = (rot ? d : w) / 2 + 1.2, hd = (rot ? w : d) / 2 + 1.2;
        if (!this.nav.walkable(x, z) || this.M.colliders.some(c => !c.off && c.x0 < x + hw && c.x1 > x - hw && c.z0 < z + hd && c.z1 > z - hd)) continue;
        if (zoneAt(this.M, x, z) !== Z) continue;
        const m = { id: 'm' + this.movables.length, type, x, z, rot, w, d };
        m.col = { x0: 0, z0: 0, x1: 0, z1: 0, h: type === 'cart' ? 2.5 : 1.9, shoot: false, movable: m };
        this.setMovable(m, x, z); this.M.colliders.push(m.col); this.movables.push(m); n--;
      }
    }
    this.nav.rebuild();
  }
  setMovable(m, x, z) { m.x = x; m.z = z; const hw = (m.rot ? m.d : m.w) / 2, hd = (m.rot ? m.w : m.d) / 2; Object.assign(m.col, { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }); }
  // the player leans on a cart / seat row: it slides along unless something else is in the way
  pushMovables(P, dx, dz) {
    if (Math.hypot(dx, dz) < 1e-4) return;
    for (const m of this.movables) {
      const c = m.col, r = PLAYER_R + 0.05;
      const nx = Math.max(c.x0, Math.min(P.x, c.x1)), nz = Math.max(c.z0, Math.min(P.z, c.z1));
      if (Math.hypot(P.x - nx, P.z - nz) > r) continue;
      // push along the dominant axis of the contact
      const ox = m.x, oz = m.z, k = m.type === 'cart' ? 0.85 : 0.55;
      const tx = m.x + dx * k, tz = m.z + dz * k;
      this.setMovable(m, tx, tz);
      const hit = this.nav.near(m.x, m.z, 6).some(o => o !== c && !o.off && o.x0 < c.x1 && o.x1 > c.x0 && o.z0 < c.z1 && o.z1 > c.z0) || [...this.players.values()].some(q => q !== P && q.x > c.x0 - 1 && q.x < c.x1 + 1 && q.z > c.z0 - 1 && q.z < c.z1 + 1);
      const B = this.M.bounds;
      if (hit || c.x0 < B.x0 + 4 || c.x1 > B.x1 - 4 || c.z0 < B.z0 + 4 || c.z1 > B.z1 - 4) this.setMovable(m, ox, oz);
      else { this.navDirty = 1; for (const z of this.zombies) if (!z.dead && z.x > c.x0 - 0.8 && z.x < c.x1 + 0.8 && z.z > c.z0 - 0.8 && z.z < c.z1 + 0.8) { z.x += dx; z.z += dz; } }
    }
  }
  flipBreaker(P) {
    if (this.power) return { ok: false, why: 'The power is already on' };
    const g = this.npcs.find(q => q.id === 'gus'), m = g && this.activeMission(g);
    if (!m || m.type !== 'power') return { ok: false, why: 'Dead breaker. Gus the mechanic would know how to fix this.' };
    this.power = true; this.xp(P, 25, 'power'); this.emit({ k: 'power' }); this.sver++; return { ok: true };
  }
  // ---------------------------------------------------------------- players (co-op: 1-4 survivors share the world)
  get plist() { return [...this.players.values()]; }
  standingPlayers() { return this.plist.filter(p => !p.dead && !p.down); }
  lead() { return this.standingPlayers()[0] || this.plist[0]; }
  nearestPlayer(x, z, pred = (p) => !p.dead && !p.down) { let best = null, bd = 1e9; for (const p of this.players.values()) { if (!pred(p)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } } return best; }
  // ---------------------------------------------------------------- the clock
  get night() { return this.clock >= DAY_LEN; }
  hour() { const c = this.clock; return c < DAY_LEN ? 6 + 14 * c / DAY_LEN : (20 + 10 * (c - DAY_LEN) / NIGHT_LEN) % 24; }
  daylight() { const c = this.clock; return Math.min(smooth(0, 70, c), 1 - smooth(DAY_LEN - 100, DAY_LEN + 10, c)); }
  // ---------------------------------------------------------------- player setup
  setupPlayer(P) {
    Object.assign(P, { hunger: 85, thirst: 80, inv: [], hotbar: [null, null, null, null, null, null], sel: 0, armor: 0, xp: 0, level: 1, spts: 0, skills: {}, packs: 0, battery: 100, lightOn: false, recipes: [], painT: 0, swingT: 0, dead: false, down: false });
    for (const [id, n] of START_ITEMS) this.addItem(P, id, n);
    P.hp = skillStats(P).maxHp;
  }
  // ---------------------------------------------------------------- inventory
  slots(P) { return 20 + 8 * P.packs; }
  maxWeight(P) { return 28 + 12 * P.packs + skillStats(P).carry; }
  weight(P) { return P.inv.reduce((s, it) => s + ITEMS[it.id].w * it.n, 0); }
  count(P, id) { return P.inv.reduce((s, it) => s + (it.id === id ? it.n : 0), 0); }
  addItem(P, id, n = 1, extra = null) {
    const D = ITEMS[id]; if (!D) return n;
    if (D.kind === 'gun' && !extra) extra = { mag: 0 };
    if (D.kind === 'light' && id === 'flashlight') P.battery = Math.max(P.battery, 60);
    while (n > 0) {
      const st = D.st > 1 ? P.inv.find(it => it.id === id && it.n < D.st) : null;
      if (st) { const k = Math.min(n, D.st - st.n); st.n += k; n -= k; continue; }
      if (P.inv.length >= this.slots(P)) break;
      const k = Math.min(n, D.st), it = { uid: UID++, id, n: k, ...(extra || {}) };
      P.inv.push(it); n -= k;
      // weapons, tools, food and throwables go to a free hotbar slot
      if (['melee', 'gun', 'tool', 'throw', 'light', 'food', 'drink', 'med'].includes(D.kind) && !P.hotbar.some(u => u && P.inv.find(q => q.uid === u && q.id === id))) {
        const weap = ['melee', 'gun', 'light', 'throw', 'tool'].includes(D.kind);
        let free = weap ? P.hotbar.indexOf(null) : P.hotbar.findIndex((u, i) => i >= 2 && u === null);
        if (free >= 0) P.hotbar[free] = it.uid;
      }
    }
    return n;   // what did not fit
  }
  removeItem(P, id, n = 1) {
    for (let i = P.inv.length - 1; i >= 0 && n > 0; i--) { const it = P.inv[i]; if (it.id !== id) continue; const k = Math.min(n, it.n); it.n -= k; n -= k; if (it.n <= 0) this.dropStack(P, it); }
    return n === 0;
  }
  dropStack(P, it) { const i = P.inv.indexOf(it); if (i >= 0) P.inv.splice(i, 1); P.hotbar = P.hotbar.map(u => (u === it.uid ? null : u)); }
  give(P, list) { const lost = []; for (const [id, n] of list) { const left = this.addItem(P, id, n); if (left) lost.push([id, left]); } if (lost.length) this.dropBag(P.x, P.z, lost.map(([id, n]) => ({ id, n }))); return lost; }
  dropBag(x, z, items) { if (!items.length) return null; const b = { id: 'b' + (SID++), kind: 'bag', x: x + rand(-0.5, 0.5), z: z + rand(-0.5, 0.5), items, empty: false, bag: true }; this.bags.push(b); this.emit({ k: 'bagdrop', x: b.x, z: b.z }); return b; }
  // ---------------------------------------------------------------- XP and skills
  xp(P, n, why) {
    const pilot = this.npcs.some(q => q.state === 'base' && q.def.role === 'pilot' && q.fed);
    n = Math.round(n * (pilot ? 1.15 : 1)); P.xp += n;
    while (P.xp >= xpForLevel(P.level)) { P.xp -= xpForLevel(P.level); P.level++; P.spts++; this.emit({ k: 'levelup', level: P.level, pid: P.id }); }
    this.emit({ k: 'xp', n, why, pid: P.id });
  }
  canLearn(P, branch, idx) {
    const L = SKILLS[branch].list, s = L[idx]; if (!s || P.spts <= 0) return false;
    if ((P.skills[s.id] || 0) >= s.max) return false;
    return idx === 0 || (P.skills[L[idx - 1].id] || 0) > 0;
  }
  learn(P, branch, idx) {
    if (!this.canLearn(P, branch, idx)) return false;
    const s = SKILLS[branch].list[idx], before = skillStats(P).maxHp;
    P.skills[s.id] = (P.skills[s.id] || 0) + 1; P.spts--;
    const after = skillStats(P).maxHp; if (after > before) P.hp += after - before;
    this.emit({ k: 'skill', id: s.id, rank: P.skills[s.id], pid: P.id });
    return true;
  }
  // ---------------------------------------------------------------- looting
  areaAt(x, z) { const Z = zoneAt(this.M, x, z); return Z || { name: 'Airport', danger: 1 }; }
  rollLoot(P, kind, danger, tag) {
    const L = LOOT[kind] || LOOT.suitcase, S = skillStats(P), out = [];
    if (tag && !this.found[tag]) { this.found[tag] = true; out.push([tag, 1]); }
    const n = Math.round(rand(L.rolls[0], L.rolls[1] + 0.99)) + (danger - 1) + S.extraRolls;
    const tw = (e) => e[1] * (e[1] < 1.6 ? (1 + (danger - 1) * 0.9 + S.lucky * 0.4) : 1);
    const tot = L.table.reduce((s, e) => s + tw(e), 0);
    for (let i = 0; i < n; i++) {
      let r = Math.random() * tot, e = L.table[0];
      for (const q of L.table) { r -= tw(q); if (r <= 0) { e = q; break; } }
      let cnt = Math.round(rand(e[2], e[3] + 0.49));
      if (ITEMS[e[0]].kind === 'ammo') cnt = Math.round(cnt * S.ammo);
      const ex = out.find(o => o[0] === e[0]);
      if (ITEMS[e[0]].st === 1) { if (!ex) out.push([e[0], 1]); continue; }
      if (ex) ex[1] += cnt; else out.push([e[0], cnt]);
    }
    if (Math.random() < 0.06 * danger) out.push(['bottle', 1]);
    return out;
  }
  searchTime(P, c) { return (SEARCH_TIME[c.kind] || 2) * skillStats(P).search * (c.locked && !this.count(P, 'lockpick') ? 1.8 : 1); }
  canSearch(P, c) {
    if (c.bag) return { ok: true };
    if (c.empty && this.total < c.refillAt) return { ok: false, why: 'Empty' };
    if (c.locked && !this.count(P, 'lockpick') && !this.count(P, 'crowbar')) return { ok: false, why: 'Locked — needs a lockpick or crowbar' };
    return { ok: true };
  }
  search(P, c) {
    let got;
    if (c.bag) { got = c.items.map(i => [i.id, i.n, i]); this.bags = this.bags.filter(b => b !== c); }
    else {
      if (c.empty && this.total >= c.refillAt) c.empty = false;
      if (c.locked) { if (this.count(P, 'lockpick')) { if (Math.random() < 0.6) this.removeItem(P, 'lockpick', 1); } else this.noise(c.x, c.z, 28); c.locked = false; }
      const a = this.areaAt(c.x, c.z);
      got = this.rollLoot(P, c.kind, a.danger || 1, c.tag && !this.found[c.tag] ? c.tag : null);
      c.empty = true; c.refillAt = this.total + CYCLE * rand(2, 3.2);
      this.xp(P, 3 + (a.danger || 1), 'loot');
    }
    const shown = [], lost = [];
    for (const [id, n, extra] of got) { const left = this.addItem(P, id, n, extra && extra.mag !== undefined ? { mag: extra.mag } : null); if (n - left > 0) shown.push([id, n - left]); if (left) lost.push({ id, n: left }); }
    if (lost.length) this.dropBag(c.x, c.z, lost);
    this.emit({ k: 'looted', items: shown, full: lost.length > 0, name: c.bag ? 'bag' : c.kind, pid: P.id });
    return shown;
  }
  // ---------------------------------------------------------------- using items
  use(P, it) {
    const D = ITEMS[it.id], S = skillStats(P), u = D.use; if (!u) return false;
    if (u.hunger) P.hunger = Math.max(0, Math.min(100, P.hunger + u.hunger * (u.hunger > 0 ? S.food : 1)));
    if (u.thirst) P.thirst = Math.max(0, Math.min(100, P.thirst + u.thirst * (u.thirst > 0 ? S.food : 1)));
    if (u.hp) P.hp = Math.max(1, Math.min(S.maxHp, P.hp + u.hp));
    if (u.heal) { P.healPool = (P.healPool || 0) + u.heal; }
    if (u.painkill) P.painT = u.painkill;
    if (u.stamina) P.stamina = 1;
    if (u.battery) { if (P.battery >= 99) return false; P.battery = 100; }
    if (u.armor) { P.armor = Math.max(P.armor, u.armor); }
    if (u.pack) { if (P.packs >= 2) return false; P.packs++; }
    it.n--; if (it.n <= 0) this.dropStack(P, it);
    if (D.empty) this.addItem(P, D.empty, 1);
    this.emit({ k: 'used', id: it.id, pid: P.id, x: P.x, z: P.z });
    return true;
  }
  // ---------------------------------------------------------------- crafting
  nearPiece(P, flag, r = 7) { return this.structs.find(s => PIECES[s.type][flag] && Math.hypot(s.x - P.x, s.z - P.z) < r && (flag !== 'fire' || s.fuel > 0)); }
  recipeState(P, R) {
    const S = skillStats(P);
    if (R.skill && !S.engineer && !(P.recipes || []).includes(R.id)) return { ok: false, why: 'Needs the Engineer skill' };
    if (R.bench && !this.nearPiece(P, 'bench')) return { ok: false, why: 'Needs a workbench nearby' };
    if (R.fire && !this.nearPiece(P, 'fire')) return { ok: false, why: 'Needs a lit campfire nearby' };
    if (R.tool && !this.count(P, R.tool)) return { ok: false, why: `Needs a ${ITEMS[R.tool].name}` };
    for (const [id, n] of R.need) if (this.count(P, id) < n) return { ok: false, why: 'Missing materials' };
    return { ok: true };
  }
  craft(P, R) {
    if (!this.recipeState(P, R).ok) return false;
    for (const [id, n] of R.need) this.removeItem(P, id, n);
    this.give(P, [R.out]); this.xp(P, 5, 'craft'); this.emit({ k: 'crafted', id: R.out[0], n: R.out[1], pid: P.id });
    return true;
  }
  // ---------------------------------------------------------------- building
  pieceCost(P, type) {
    const S = skillStats(P), mech = this.npcs.some(q => q.state === 'base' && q.def.role === 'mechanic' && q.fed);
    const k = S.build * (mech ? 0.8 : 1);
    return PIECES[type].cost.map(([id, n]) => [id, Math.max(1, Math.round(n * k))]);
  }
  footprint(type, x, z, rot) { const D = PIECES[type], w = rot % 2 ? D.d : D.w, d = rot % 2 ? D.w : D.d; return [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; }
  // ---- levels: ground (lv 0) and one floor up (lv 1, on watch platforms and upper floors)
  overlap(a, b, pad = 0.05) { return a[0] < b[2] - pad && a[2] > b[0] + pad && a[1] < b[3] - pad && a[3] > b[1] + pad; }
  decks() { return this.structs.filter(s => (PIECES[s.type].deck && !s.lv) || (s.type === 'floor' && s.lv === 1)); }
  // is there something to stand this level-1 piece on? Floors hang off the edge of a deck; the rest stand on one.
  supported(type, x, z, rot, ignore = null) {
    const fp = this.footprint(type, x, z, rot), ds = this.decks().filter(d => d !== ignore);
    if (type === 'floor') return ds.some(d => this.overlap(fp, this.footprint(d.type, d.x, d.z, d.rot), -0.15)) && !ds.some(d => this.overlap(fp, this.footprint(d.type, d.x, d.z, d.rot), 0.3));
    return ds.some(d => this.overlap(fp, this.footprint(d.type, d.x, d.z, d.rot), 0.2));
  }
  levelFor(P, type) { const D = PIECES[type]; return D.stack && (P.y || 0) > 1.5 ? 1 : 0; }
  canPlace(P, type, x, z, rot, lv = this.levelFor(P, type)) {
    const D = PIECES[type], S = skillStats(P);
    if (D.skill && !S.engineer) return { ok: false, why: 'Needs the Engineer skill' };
    for (const [id, n] of this.pieceCost(P, type)) if (this.count(P, id) < n) return { ok: false, why: `Needs ${n} ${ITEMS[id].name}` };
    if (Math.hypot(x - P.x, z - P.z) > 9) return { ok: false, why: 'Too far away' };
    if (lv && !D.stack) return { ok: false, why: `A ${D.name.toLowerCase()} can only go on the ground` };
    const fp = this.footprint(type, x, z, rot);
    if (lv) {
      if (!this.supported(type, x, z, rot)) return { ok: false, why: type === 'floor' ? 'An upper floor has to join a watch platform or another upper floor' : 'Up here it has to stand on a watch platform or an upper floor' };
      for (const c of this.M.colliders) if (!c.off && !c.deck && (c.y0 || 0) > 1.5 && this.overlap(fp, [c.x0, c.z0, c.x1, c.z1])) return { ok: false, why: 'Something is in the way' };
      for (const q of this.players.values()) if ((q.y || 0) > 1.5 && q.x > fp[0] - 1 && q.x < fp[2] + 1 && q.z > fp[1] - 1 && q.z < fp[3] + 1 && type !== 'floor') return { ok: false, why: 'Someone is standing there' };
      return { ok: true, lv };
    }
    if (!D.floor) {
      for (const c of this.M.colliders) if (!c.off && (c.y0 || 0) <= 0.5 && this.overlap(fp, [c.x0, c.z0, c.x1, c.z1])) return { ok: false, why: 'Something is in the way' };
      for (const q of [...this.players.values(), ...this.zombies.filter(z => !z.dead)]) if (q.x > fp[0] - 1 && q.x < fp[2] + 1 && q.z > fp[1] - 1 && q.z < fp[3] + 1) return { ok: false, why: 'Someone is standing there' };
    }
    return { ok: true, lv: 0 };
  }
  place(P, type, x, z, rot, free = false, lv = null) {
    if (lv === null) lv = free ? 0 : this.levelFor(P, type);
    if (!free) { const c = this.canPlace(P, type, x, z, rot, lv); if (!c.ok) return c; for (const [id, n] of this.pieceCost(P, type)) this.removeItem(P, id, n); }
    const D = PIECES[type], hp = Math.round(D.hp * skillStats(P).structHp);
    const s = { id: 's' + (SID++), type, x, z, rot, lv, y: lv ? LEVEL_H : 0, hp, maxHp: hp, open: false, items: D.chest ? [] : null, fuel: D.fire ? CYCLE : D.gen ? 0 : 0, water: 0, waterT: 0 };
    this.structs.push(s); this.structCols(s);
    if (D.bed) this.bed = this.bed || s;
    if (D.bed && !free) this.bed = s;
    if (!free) { this.xp(P, 4, 'build'); this.emit({ k: 'built', type, x, z, pid: P.id }); }
    return { ok: true, s };
  }
  structCols(s, noRebuild) {
    for (const c of s.cols || []) { const i = this.M.colliders.indexOf(c); if (i >= 0) this.M.colliders.splice(i, 1); }
    s.cols = [];
    const D = PIECES[s.type], y = s.lv ? LEVEL_H : 0; s.y = y;
    this.bgDirty = true;
    const upFloor = s.type === 'floor' && s.lv === 1;
    if (!D.block && !D.fire && !D.stairs && !upFloor) { if (!noRebuild) this.nav.rebuild(); return; }
    const [x0, z0, x1, z1] = this.footprint(s.type, s.x, s.z, s.rot), mk = (a, b, c, d, h) => {
      const k = { x0: a, z0: b, x1: c, z1: d, h: y + h, shoot: D.h > 2.4, struct: s };
      if (y > 0) k.y0 = y;
      this.M.colliders.push(k); s.cols.push(k); return k;
    };
    if (upFloor) { const k = mk(x0, z0, x1, z1, 0.15); k.y0 = LEVEL_H - 0.15; k.deck = true; k.shoot = false; }
    else if (D.stairs) { const k = mk(x0, z0, x1, z1, D.h); k.ramp = true; k.rampDir = s.rot & 3; k.shoot = false; }
    else if (D.block === 'frame') {   // a doorway: two side pieces, a 2-unit gap in the middle
      if (s.rot % 2) { mk(x0, z0, x1, z0 + 1, D.h); mk(x0, z1 - 1, x1, z1, D.h); } else { mk(x0, z0, x0 + 1, z1, D.h); mk(x1 - 1, z0, x1, z1, D.h); }
    } else { const k = mk(x0, z0, x1, z1, D.h); if (D.door) k.off = s.open; if (D.fire) k.shoot = false; if (D.deck) k.deck = true; }
    if (!noRebuild) this.nav.rebuild(); this.flowT = 0;
  }
  removeStruct(s, why) {
    for (const c of s.cols || []) { const i = this.M.colliders.indexOf(c); if (i >= 0) this.M.colliders.splice(i, 1); }
    this.structs = this.structs.filter(q => q !== s); this.nav.rebuild(); this.bgDirty = true; this.sver = (this.sver || 0) + 1;
    if (s === this.bed) this.bed = this.structs.find(q => PIECES[q.type].bed) || null;
    if (s.items && s.items.length) this.dropBag(s.x, s.z, s.items);
    this.emit({ k: 'structGone', type: s.type, x: s.x, z: s.z, why });
    // a deck went: whatever stood on it up there comes down
    if (PIECES[s.type].deck || (s.type === 'floor' && s.lv === 1)) for (const t of this.structs.filter(q => q.lv === 1)) if (this.structs.includes(t) && !this.supported(t.type, t.x, t.z, t.rot, t)) this.removeStruct(t, 'collapsed');
  }
  // the floor height under (x,z) for something at height y: decks you are on or step up to, and stairs
  supportAt(x, z, y = 0) {
    let best = 0;
    for (const s of this.structs) {
      if (Math.abs(s.x - x) > 4 || Math.abs(s.z - z) > 4) continue;
      const D = PIECES[s.type], fp = this.footprint(s.type, s.x, s.z, s.rot);
      if (x < fp[0] || x > fp[2] || z < fp[1] || z > fp[3]) continue;
      if ((D.deck && !s.lv) || (s.type === 'floor' && s.lv === 1)) { if (y >= LEVEL_H - 0.6) best = Math.max(best, LEVEL_H); }
      else if (D.stairs) {
        const r = s.rot & 3, t = r === 0 ? (z - fp[1]) / (fp[3] - fp[1]) : r === 1 ? (x - fp[0]) / (fp[2] - fp[0]) : r === 2 ? (fp[3] - z) / (fp[3] - fp[1]) : (fp[2] - x) / (fp[2] - fp[0]);
        const h = Math.max(0, Math.min(1, t)) * LEVEL_H; if (y >= h - 0.9) best = Math.max(best, h);
      }
    }
    return best;
  }
  damageStruct(s, dmg) {
    if (!this.structs.includes(s)) return;
    s.hp -= dmg; this.emit({ k: 'structHit', x: s.x, z: s.z });
    if (s.hp <= 0) this.removeStruct(s, 'broken');
  }
  toggleDoor(s) { s.open = !s.open; for (const c of s.cols) c.off = s.open; this.nav.rebuild(); this.bgDirty = true; this.emit({ k: 'door2', open: s.open, x: s.x, z: s.z }); }
  // ---------------------------------------------------------------- noise and zombies
  noise(x, z, r) {
    for (const q of this.zombies) if (!q.dead && q.state !== 'chase' && q.state !== 'horde' && q.state !== 'attack' && Math.hypot(q.x - x, q.z - z) < r) { q.state = 'investigate'; q.gx = x + rand(-3, 3); q.gz = z + rand(-3, 3); q.tLost = 0; }
  }
  makeZombie(x, z, o = {}) {
    const d = this.day, night = this.night;
    let type = o.type;
    if (!type) { const r = Math.random(); type = d >= 3 && r < 0.05 + d * 0.005 ? 'brute' : d >= 2 && r < (night ? 0.3 : 0.14) ? 'runner' : 'walker'; }
    const hp = (120 + d * 12) * (type === 'brute' ? 5 : type === 'runner' ? 0.8 : 1);
    const zz = {
      id: ZID++, x, z, y: 0, yaw: Math.random() * 6.28, hp, maxHp: hp, type, runner: type === 'runner', brute: type === 'brute',
      speed: type === 'runner' ? rand(8, 9.2) : type === 'brute' ? 3.4 : rand(2.8, 3.6), state: o.state || 'wander', t: 2, atkT: 0, atkCd: 0.6,
      look: o.look ?? Math.floor(Math.random() * 6), dead: false, headless: false, hitT: 0, ph: Math.random() * 6, stuck: 0, lastX: x, lastZ: z,
      scale: type === 'brute' ? 1.45 : 0.94 + Math.random() * 0.14, vx: 0, vz: 0, gx: x, gz: z, wanderT: 0, tLost: 0, mission: o.mission || null, horde: o.horde || false,
    };
    this.zombies.push(zz); return zz;
  }
  spawnPoint(P, dmin, dmax) {
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * Math.PI * 2, d = rand(dmin, dmax), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
      const B = this.M.bounds; if (x < B.x0 + 4 || x > B.x1 - 4 || z < B.z0 + 4 || z > B.z1 - 4) continue;
      if (!this.nav.walkable(x, z)) continue;
      if (this.bed && Math.hypot(x - this.bed.x, z - this.bed.z) < 30) continue;
      const area = this.areaAt(x, z), dg = area.danger || 1;
      if (Math.random() > 0.35 + dg * 0.22) continue;
      return [x, z];
    }
    return null;
  }
  spawnGroup(n, x, z, o) { const out = []; for (let i = 0; i < n; i++) { const [px, pz] = this.nav.snap(x + rand(-5, 5), z + rand(-5, 5)); out.push(this.makeZombie(px, pz, o)); } return out; }
  // ---------------------------------------------------------------- main tick
  update(dt) {
    if (this.over || this.paused) return;
    this.time += dt; this.total += dt;
    const wasNight = this.night;
    this.clock += dt;
    if (this.clock >= CYCLE) { this.clock -= CYCLE; this.day++; this.dawn(); }
    if (!wasNight && this.night) { this.hordeT = 20; this.emit({ k: 'nightfall', day: this.day }); }
    const ps = this.plist; if (!ps.length) return;
    for (const P of ps) if (!P.dead && !P.down) this.vitals(P, dt);
    this.downTick(dt);
    const P = this.lead();
    this.director(dt);
    if (this.navDirty) { this.navDirty += dt; if (this.navDirty > 0.6) { this.navDirty = 0; this.nav.rebuild(); this.bgDirty = true; } }
    this.baseNavTick(dt);
    this.flowT -= dt;
    if (this.flowT <= 0) { this.flowT = 0.3; const t = this.standingPlayers().map(p => [p.x, p.z]); for (const q of this.npcs) if (q.state === 'base' || q.state === 'follow') t.push([q.x, q.z]); this.nav.flow(t, 130); }
    this.zombieTick(dt);
    this.updateNades(dt);
    this.fireTick(dt);
    this.structTick(P, dt);
    this.npcTick(dt);
    this.zombies = this.zombies.filter(z => !z.dead || z.t < 2.2);
  }
  // the base's fine grid: rebuilt only when structures change; the zombies' flow over it only while some are near
  baseNavTick(dt) {
    if (!this.bed) { this.bg = null; return; }
    this.bgT = (this.bgT || 0) - dt;
    const b = this.bed;
    if ((this.bgDirty || !this.bg || this.bg.bedId !== b.id) && this.bgT <= 0) {
      let ext = 14; for (const s of this.structs) { const d = Math.max(Math.abs(s.x - b.x), Math.abs(s.z - b.z)); if (d < 55) ext = Math.max(ext, d + 14); }
      const half = Math.min(64, Math.ceil(ext / 4) * 4);
      if (!this.bg || this.bg.bedId !== b.id || this.bg.half !== half) { this.bg = new BaseNav(b.x, b.z, half); this.bg.bedId = b.id; }
      this.bg.build(this.M.colliders); this.bgDirty = false; this.bgT = 0.5; this.bgFlowT = 0;
    }
    const bg = this.bg; if (!bg) return;
    this.bgFlowT = (this.bgFlowT || 0) - dt;
    if (this.bgFlowT <= 0) {
      this.bgFlowT = 0.4;
      const near = this.zombies.some(z => !z.dead && bg.contains(z.x, z.z, -20));
      const pts = []; if (near) { for (const p of this.standingPlayers()) if (bg.contains(p.x, p.z, 1)) pts.push([p.x, p.z]); for (const q of this.npcs) if ((q.state === 'base' || q.state === 'follow') && q.hp > 0 && bg.contains(q.x, q.z, 1)) pts.push([q.x, q.z]); }
      bg.active = pts.length > 0; if (bg.active) bg.flow(pts);
    }
  }
  vitals(P, dt) {
    const S = skillStats(P), sec = dt * (this.sleeping ? 0 : 1);
    P.hunger = Math.max(0, P.hunger - sec * 100 / 2400 * S.drain);
    P.thirst = Math.max(0, P.thirst - sec * 100 / 1700 * S.drain);
    P.painT = Math.max(0, P.painT - dt);
    if (P.hunger <= 0 || P.thirst <= 0) { P.hp -= dt * (P.hunger <= 0 && P.thirst <= 0 ? 1.6 : 0.8); P.lastHurt = this.time; }
    else if (P.hunger > 40 && P.thirst > 40 && this.time - P.lastHurt > 6) P.hp = Math.min(S.maxHp, P.hp + dt * 0.35 * S.heal);
    if (P.healPool > 0) { const k = Math.min(P.healPool, dt * 12 * S.heal); P.healPool -= k; P.hp = Math.min(S.maxHp, P.hp + k); }
    const nurse = this.npcs.find(q => q.state === 'base' && q.def.role === 'nurse' && q.fed);
    if (nurse && this.bed && Math.hypot(P.x - this.bed.x, P.z - this.bed.z) < 16) P.hp = Math.min(S.maxHp, P.hp + dt * 3);
    if (P.lightOn) { P.battery = Math.max(0, P.battery - dt * 100 / 600); if (P.battery <= 0) { P.lightOn = false; this.emit({ k: 'battery', pid: P.id }); } }
    if (P.hp <= 0) this.goDown(P);
  }
  // co-op: at 0 health you go down and bleed out over 30 s unless a teammate holds E on you; solo (or nobody left
  // standing) it is death
  goDown(P) {
    if (P.down || P.dead) return;
    const others = this.standingPlayers().filter(q => q !== P);
    if (!others.length) return this.playerDied(P);
    P.down = true; P.hp = 0; P.bleed = 30; P.revT = 0; P.lightOn = false;
    this.emit({ k: 'down', id: P.id, name: P.name });
  }
  downTick(dt) {
    const standing = this.standingPlayers();
    for (const P of this.players.values()) {
      if (!P.down) continue;
      if (!standing.length) { P.down = false; this.playerDied(P); continue; }
      P.bleed -= dt;
      const r = standing.find(q => q.useHeld && Math.hypot(q.x - P.x, q.z - P.z) < 3.6);
      if (r) { P.revT += dt / 3; P.revBy = r.id; if (P.revT >= 1) { P.down = false; P.revT = 0; P.hp = skillStats(P).maxHp * 0.5; P.lastHurt = this.time; this.xp(r, 20, 'revive'); this.emit({ k: 'revived', id: P.id, by: r.id, name: P.name, byName: r.name }); } }
      else { P.revT = Math.max(0, P.revT - dt * 0.5); P.revBy = null; }
      if (P.down && P.bleed <= 0) { P.down = false; this.playerDied(P); }
    }
  }
  dawn() {
    for (const q of this.players.values()) if (!q.dead) this.xp(q, 50, 'day');
    const P = this.lead();
    // survivors at the base eat, the scavenger brings loot
    const chests = this.baseChests();
    for (const q of this.npcs) {
      if (q.state !== 'base') continue;
      const food = this.takeFromChests(chests, (id) => ['food'].includes(ITEMS[id].kind)), drink = this.takeFromChests(chests, (id) => ITEMS[id].kind === 'drink');
      q.fed = food && drink ? 1 : 0;
      if (!q.fed) this.emit({ k: 'npcHungry', name: q.def.name });
      if (q.fed && q.def.role === 'scavenger' && chests.length) { const got = this.rollLoot(P || { skills: {} }, 'suitcase', 1, null); chests[0].items.push(...got.map(([id, n]) => ({ id, n }))); this.emit({ k: 'scavenged', name: q.def.name, n: got.length }); }
    }
    this.emit({ k: 'dawn', day: this.day });
  }
  baseChests() { return this.bed ? this.structs.filter(s => s.items && Math.hypot(s.x - this.bed.x, s.z - this.bed.z) < 30) : []; }
  takeFromChests(chests, pred) { for (const c of chests) { const it = c.items.find(i => pred(i.id)); if (it) { it.n--; if (it.n <= 0) c.items.splice(c.items.indexOf(it), 1); return true; } } return false; }
  director(dt) {
    const st = this.standingPlayers(); if (!st.length) return;
    const P = st[Math.floor(Math.random() * st.length)];
    const alive = this.zombies.filter(z => !z.dead);
    const area = this.areaAt(P.x, P.z), dg = area.danger || 1, np = st.length;
    const target = Math.min(44 + 14 * (np - 1), ((this.night ? 24 : 10) + this.day * (this.night ? 2 : 1) + (dg - 1) * 4) * (1 + 0.6 * (np - 1)));
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = this.night ? 0.6 : 1.1;
      if (alive.filter(z => !z.horde && !z.mission).length < target) { const p = this.spawnPoint(P, 62, 125); if (p) this.makeZombie(p[0], p[1], { state: Math.random() < 0.5 ? 'wander' : 'idle' }); }
    }
    // far away zombies fade out (not hordes, not mission targets)
    for (const z of alive) if (!z.horde && !z.mission && st.every(q => Math.hypot(z.x - q.x, z.z - q.z) > 190)) { z.dead = true; z.t = 99; }
    // night hordes
    if (this.night) {
      this.hordeT -= dt;
      if (this.hordeT <= 0) {
        this.hordeT = 150;
        const n = Math.round(Math.min(26, 6 + this.day * 2) * (1 + 0.5 * (np - 1))), home = this.bed && st.find(q => Math.hypot(q.x - this.bed.x, q.z - this.bed.z) < 60), atBase = !!home;
        const c = atBase ? this.bed : P, p = this.spawnPoint(c, 85, 110) || this.spawnPoint(c, 60, 140);
        if (p) { this.spawnGroup(n, p[0], p[1], { state: 'horde', horde: true }); this.emit({ k: 'horde', n, x: p[0], z: p[1], base: !!atBase }); }
      }
    }
  }
  // ---------------------------------------------------------------- zombies (survival AI)
  zombieTick(dt) {
    const night = this.night, standing = this.standingPlayers();
    const H = new Map(), key = (x, z) => (Math.floor(x / 4) & 0xffff) * 65536 + (Math.floor(z / 4) & 0xffff);
    for (const z of this.zombies) if (!z.dead) { const k = key(z.x, z.z); let a = H.get(k); if (!a) H.set(k, a = []); a.push(z); }
    const baseNpcs = this.npcs.filter(q => q.state === 'base' && q.hp > 0);
    for (const z of this.zombies) {
      z.t += dt; z.hitT = Math.max(0, z.hitT - dt);
      if (z.dead) continue;
      // pick a target: the nearest standing player, or a base survivor that is closer
      let P = null, pd = 1e9;
      for (const q of standing) { const d = Math.hypot(q.x - z.x, q.z - z.z); if (d < pd) { pd = d; P = q; } }
      const sight = P ? (night ? 24 : 20) + (P.sprint ? 12 : 0) + (P.lightOn && night ? 14 : 0) : 0;
      let tx = P ? P.x : z.x, tz = P ? P.z : z.z, td = pd, tgt = P;
      for (const q of baseNpcs) { const d = Math.hypot(q.x - z.x, q.z - z.z); if (d < td && d < 28) { tx = q.x; tz = q.z; td = d; tgt = q; } }
      // perception
      if (z.state === 'idle' || z.state === 'wander' || z.state === 'investigate') {
        if (td < 4 || (td < sight && this.nav.los(z.x, z.z, tx, tz))) { z.state = 'chase'; z.tLost = 0; if (Math.random() < 0.6) this.emit({ k: 'groan', x: z.x, z: z.z, r: z.runner ? 1 : 0 }); }
      }
      if (z.state === 'attack') {
        z.atkT += dt;
        if (z.struct) { if (z.atkT >= 0.5 && !z.struck) { z.struck = true; this.damageStruct(z.struct, z.brute ? 70 : 24); } if (z.atkT >= 1.1) { z.state = z.horde ? 'horde' : 'chase'; z.struct = null; } continue; }
        z.yaw = turnTo(z.yaw, Math.atan2(tx - z.x, tz - z.z), dt * 6);
        if (z.atkT >= 0.5 && !z.struck) {
          z.struck = true;
          if (td < 3.4 && tgt && (tgt.y || 0) < 1.2) { if (tgt === P) this.hurt(P, (18 + this.day * 1.5) * (z.brute ? 2 : 1), z); else { tgt.hp -= 20; if (tgt.hp <= 0) this.npcDied(tgt); } }
        }
        if (z.atkT >= 1.05) { z.state = z.horde ? 'horde' : 'chase'; z.atkCd = 0.25; }
        continue;
      }
      z.atkCd -= dt;
      let gx, gz, spd = z.speed * (night ? 1.3 : 1);
      if (z.state === 'chase' || z.state === 'horde') {
        if (!tgt) { z.state = 'wander'; continue; }
        const up = (tgt.y || 0) > 1.2;   // their target is up on a platform or an upper floor: they can't climb
        if (up && td < 4.5 && z.atkCd <= 0) {   // tear at what holds it up instead
          const sup = this.structs.filter(q => !q.lv && (PIECES[q.type].block || PIECES[q.type].stairs)).map(q => { const f = this.footprint(q.type, q.x, q.z, q.rot); return { q, d: Math.hypot(z.x - Math.max(f[0], Math.min(z.x, f[2])), z.z - Math.max(f[1], Math.min(z.z, f[3]))) }; }).filter(o => o.d < 1.8).sort((a, b) => a.d - b.d)[0];
          if (sup) { z.state = 'attack'; z.atkT = 0; z.struck = false; z.struct = sup.q; z.yaw = Math.atan2(sup.q.x - z.x, sup.q.z - z.z); continue; }
        }
        if (!up && td < 2.6 && z.atkCd <= 0) { z.state = 'attack'; z.atkT = 0; z.struck = false; z.struct = null; this.emit({ k: 'zatk', x: z.x, z: z.z }); continue; }
        // at the base: the fine grid knows the doorways; walk in through an opening if there is one
        const bg = this.bg && this.bg.active ? this.bg : null;
        z.route = -1;
        if (bg && bg.contains(z.x, z.z, 1) && bg.contains(tx, tz, 1)) {
          if (td < 14 && bg.los(z.x, z.z, tx, tz)) { gx = tx; gz = tz; z.route = 1; z.tLost = 0; }
          else { const n = bg.next(z.x, z.z); if (n) { gx = n[0]; gz = n[1]; z.route = 1; z.tLost = 0; } else z.route = 0; }   // 0: sealed in, break through
        }
        if (z.route === 0) { gx = tx; gz = tz; }
        else if (z.route === 1) { }
        else {
        const los = td < 18 && this.nav.los(z.x, z.z, tx, tz);
        if (los) { gx = tx; gz = tz; z.tLost = 0; }
        else {
          const n = this.nav.next(z.x, z.z);
          if (n) { gx = n[0]; gz = n[1]; } else { gx = tx; gz = tz; }
          z.tLost += dt;
          if (z.state === 'chase' && z.tLost > 9 && td > 50 && tgt) { z.state = 'investigate'; z.gx = tx; z.gz = tz; }
        }
        }
      } else if (z.state === 'investigate') {
        gx = z.gx; gz = z.gz; spd *= 0.75;
        if (Math.hypot(gx - z.x, gz - z.z) < 3) { z.state = 'wander'; z.wanderT = 0; }
      } else if (z.state === 'wander') {
        z.wanderT -= dt;
        if (z.wanderT <= 0) { z.wanderT = rand(5, 10); z.gx = z.x + rand(-18, 18); z.gz = z.z + rand(-18, 18); }
        gx = z.gx; gz = z.gz; spd *= 0.45;
        if (Math.hypot(gx - z.x, gz - z.z) < 2) { gx = z.x; gz = z.z; }
      } else { gx = z.x; gz = z.z; }   // idle: sway in place
      let dx = gx - z.x, dz = gz - z.z; const dl = Math.hypot(dx, dz);
      if (dl > 0.01) { dx /= dl; dz /= dl; } else { dx = 0; dz = 0; }
      // a structure in the way? hit it
      if ((z.state === 'chase' || z.state === 'horde') && z.atkCd <= 0 && dl > 0.01) {
        const ax = z.x + dx * 1.4, az = z.z + dz * 1.4;
        const blocking = this.structs.find(s => s.cols && s.cols.some(c => !c.off && ax > c.x0 - 0.7 && ax < c.x1 + 0.7 && az > c.z0 - 0.7 && az < c.z1 + 0.7));
        if (blocking && (z.route === 1 ? z.stuck > 1.5 : (z.stuck > 0.6 || td > 2.5))) { z.state = 'attack'; z.atkT = 0; z.struck = false; z.struct = blocking; z.yaw = Math.atan2(dx, dz); continue; }
      }
      // separation
      let sx = 0, sz = 0;
      const k0x = Math.floor(z.x / 4), k0z = Math.floor(z.z / 4);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const arr = H.get(((k0x + a) & 0xffff) * 65536 + ((k0z + b) & 0xffff)); if (!arr) continue;
        for (const o of arr) { if (o === z) continue; const ox = z.x - o.x, oz = z.z - o.z, d = Math.hypot(ox, oz), m = 1.9 * Math.max(z.scale, o.scale); if (d < m && d > 1e-4) { sx += ox / d * (m - d); sz += oz / d * (m - d); } }
      }
      const sp2 = (td < 2.8 ? spd * 0.4 : spd) * (z.hitT > 0 ? 0.3 : 1);
      const wx = dx * sp2 + sx * 3, wz = dz * sp2 + sz * 3, k = 1 - Math.exp(-dt * 6);
      z.vx += (wx - z.vx) * k; z.vz += (wz - z.vz) * k;
      z.x += z.vx * dt; z.z += z.vz * dt;
      this.nav.collide(z, ZOMBIE_R * (z.brute ? 1.3 : 1));
      for (const P of standing) { const ox = z.x - P.x, oz = z.z - P.z, d = Math.hypot(ox, oz), m = ZOMBIE_R + PLAYER_R; if (d < m && d > 1e-4) { z.x += ox / d * (m - d) * 0.6; z.z += oz / d * (m - d) * 0.6; } }
      const v = Math.hypot(z.vx, z.vz);
      if (v > 0.3) z.yaw = turnTo(z.yaw, Math.atan2(z.vx, z.vz), dt * (z.runner ? 9 : 5));
      z.ph += v * dt * (z.runner ? 0.55 : 0.75);
      const moved = Math.hypot(z.x - z.lastX, z.z - z.lastZ); z.lastX = z.x; z.lastZ = z.z;
      z.stuck = (z.state === 'chase' || z.state === 'horde') && moved < dt * 0.5 ? z.stuck + dt : Math.max(0, z.stuck - dt * 2);
      if (Math.random() < dt * (z.state === 'chase' || z.state === 'horde' ? 0.2 : 0.06)) this.emit({ k: 'groan', x: z.x, z: z.z, r: z.runner ? 1 : 0 });
      // spike traps
      for (const s of this.structs) if (s.type === 'spikes') { const [x0, z0, x1, z1] = this.footprint('spikes', s.x, s.z, s.rot); if (z.x > x0 && z.x < x1 && z.z > z0 && z.z < z1 && (z.trapT = (z.trapT || 0) - dt) <= 0) { z.trapT = 0.6; this.damageZombie(z, 45, P, { via: 'trap' }); this.damageStruct(s, 4); } }
    }
  }
  // kills give XP; mission kills count
  award() { return 0; }
  resolveShot(P, o, dirs, w) { this._gunMul = P.skills ? skillStats(P).gun : 1; const r = super.resolveShot(P, o, dirs, w); this._gunMul = 1; return r; }
  damageZombie(z, dmg, P, o = {}) {
    if (z.dead) return 0;
    if (!o.via && !o.melee && !o.boom) dmg *= this._gunMul || 1;
    if (o.head && P && P.skills) dmg *= skillStats(P).head;
    super.damageZombie(z, dmg, P, o);
    if (z.dead && P && P.skills) {
      this.xp(P, z.brute ? 45 : z.runner ? 15 : 10, 'kill');
      if (z.mission) { const q = this.npcs.find(n => n.id === z.mission); if (q) { q.kills++; this.checkMission(q); } }
    }
    if (!z.dead && (z.state === 'wander' || z.state === 'idle' || z.state === 'investigate')) { z.state = 'chase'; z.tLost = 0; }
    return 0;
  }
  hurt(p, dmg, z) {
    if (p.dead || p.down) return;
    const S = skillStats(p);
    dmg *= 1 - S.armor;
    if (p.painT > 0) dmg *= 0.8;
    if (p.armor > 0) { const a = Math.min(p.armor, dmg * 0.5); p.armor -= a; dmg -= a; if (p.armor <= 0) { p.armor = 0; this.emit({ k: 'armorBroke', pid: p.id }); } }
    p.hp -= dmg; p.lastHurt = this.time;
    this.emit({ k: 'hurt', id: p.id, x: z ? z.x : p.x, z: z ? z.z : p.z });
    if (p.hp <= 0) this.goDown(p);
  }
  playerDied(P) {
    if (P.dead) return;
    P.dead = true; P.hp = 0;
    const items = P.inv.map(it => ({ id: it.id, n: it.n, ...(it.mag !== undefined ? { mag: it.mag } : {}) }));
    if (items.length) { const b = this.dropBag(P.x, P.z, items); if (b) b.deathBag = true; }
    P.inv = []; P.hotbar = [null, null, null, null, null, null]; P.armor = 0;
    P.down = false; P.lightOn = false;
    this.emit({ k: 'pdeath', id: P.id, pid: P.id, name: P.name, bed: !!this.bed, mates: this.standingPlayers().length > 0 });
  }
  // wake up at the bed, or (co-op) next to a teammate who is still on their feet
  respawn(P) {
    const mate = this.standingPlayers().find(q => q !== P);
    if (!this.bed && !mate) return false;
    const at = this.bed || mate;
    P.dead = false; P.down = false; P.x = at.x + 3; P.z = at.z; P.y = 0; P.vy = 0; this.nav.collide(P, PLAYER_R); P.tpN = (P.tpN || 0) + 1;
    P.hp = skillStats(P).maxHp * 0.6; P.hunger = Math.max(P.hunger, 45); P.thirst = Math.max(P.thirst, 45); P.stamina = 1;
    if (this.bed) for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - P.x, z.z - P.z) < 30) { z.dead = true; z.t = 99; }
    this.addItem(P, 'water', 1); this.addItem(P, 'snack', 1);
    this.emit({ k: 'respawned', pid: P.id, id: P.id });
    return true;
  }
  checkOver() { }
  // ---------------------------------------------------------------- melee and throwables
  meleeWith(P, W) {
    const S = skillStats(P); let n = 0;
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    const zs = this.zombies.filter(z => !z.dead && Math.abs((z.y || 0) - (P.y || 0)) < 1.6).map(z => ({ z, d: Math.hypot(z.x - P.x, z.z - P.z) })).filter(o => o.d < W.range * (o.z.brute ? 1.2 : 1)).sort((a, b) => a.d - b.d);
    for (const { z, d } of zs) {
      const dot = ((z.x - P.x) * fx + (z.z - P.z) * fz) / (d || 1);
      if (dot < Math.cos(W.arc)) continue;
      this.damageZombie(z, W.dmg * S.melee, P, { melee: true, via: 'melee' });
      if (!z.dead && !z.brute) { z.x += fx * 1.4; z.z += fz * 1.4; this.nav.collide(z, ZOMBIE_R); z.atkCd = 0.5; }
      if (W.burn && !z.dead) z.burn = 3;
      if (++n >= W.hits) break;
    }
    this.noise(P.x, P.z, 10);
    this.emit({ k: 'melee', by: P.id, hit: n > 0, x: P.x, z: P.z });
    return n;
  }
  throwItem(P, kind, o, v) { this.nades.push({ x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], t: 0, by: P.id, kind }); this.emit({ k: 'nade', by: P.id }); }
  updateNades(dt) {
    for (const n of this.nades) {
      n.t += dt; n.vy -= 38 * dt; const ox = n.x, oz = n.z;
      n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt;
      let landed = false;
      if (n.y < 0.25) { n.y = 0.25; landed = true; if (n.vy < 0) n.vy *= -0.32; n.vx *= 0.7; n.vz *= 0.7; }
      for (const c of this.nav.near(n.x, n.z, 1)) if (!c.off && n.y < c.h && n.x > c.x0 && n.x < c.x1 && n.z > c.z0 && n.z < c.z1) { if (ox <= c.x0 || ox >= c.x1) n.vx *= -0.4; else n.vz *= -0.4; n.x = ox; n.z = oz; landed = true; }
      const P = this.players.get(n.by);
      if (n.kind === 'fire' && landed) { n.done = true; this.fires.push({ x: n.x, z: n.z, r: 6, t: 6 }); this.noise(n.x, n.z, 30); this.emit({ k: 'fire', x: n.x, z: n.z }); }
      else if (n.kind === 'noise' && landed) { n.done = true; this.noise(n.x, n.z, 55); this.emit({ k: 'glass', x: n.x, z: n.z }); }
      else if ((n.kind === 'frag' || !n.kind) && n.t > 1.7) { n.done = true; this.explode(n.x, n.z, 10, 420 + this.day * 30, P, 'nade'); this.noise(n.x, n.z, 90); }
    }
    this.nades = this.nades.filter(n => !n.done);
  }
  fireTick(dt) {
    const P = this.lead();
    for (const f of this.fires) { f.t -= dt; for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - f.x, z.z - f.z) < f.r) z.burn = 2; for (const q of this.players.values()) if (!q.dead && !q.down && Math.hypot(q.x - f.x, q.z - f.z) < f.r * 0.7) this.hurt(q, dt * 12, null); }
    this.fires = this.fires.filter(f => f.t > 0);
    for (const z of this.zombies) if (!z.dead && z.burn > 0) { z.burn -= dt; if ((z.burnTick = (z.burnTick || 0) - dt) <= 0) { z.burnTick = 0.5; this.damageZombie(z, 22, P, { via: 'fire' }); } }
  }
  // ---------------------------------------------------------------- structures over time
  structTick(P, dt) {
    P = P || this.lead();
    const hourSec = CYCLE / 24;
    const gens = this.structs.filter(s => s.type === 'generator' && s.fuel > 0);
    for (const s of this.structs) {
      const D = PIECES[s.type];
      if (D.fire && s.fuel > 0) s.fuel -= dt;
      if (D.gen && s.fuel > 0) s.fuel -= dt;
      if (D.light) s.lit = gens.some(g => Math.hypot(g.x - s.x, g.z - s.z) < 45);
      if (D.collector) { s.waterT += dt; if (s.waterT > hourSec * 3) { s.waterT = 0; s.water = Math.min(4, s.water + 1); } }
    }
    // the mechanic patches things up, the cook cooks, the guard shoots
    for (const q of this.npcs) {
      if (q.state !== 'base' || !q.fed || q.hp <= 0 || q.pose === 'sleep') continue;
      q.timer -= dt;
      if (q.def.role === 'mechanic' && q.timer <= 0) { q.timer = 5; for (const s of this.structs) if (s.hp < s.maxHp && Math.hypot(s.x - q.x, s.z - q.z) < 35) s.hp = Math.min(s.maxHp, s.hp + 12); }
      if (q.def.role === 'cook' && q.timer <= 0) { q.timer = hourSec * 3; for (const c of this.baseChests()) { const it = c.items.find(i => ITEMS[i.id].cook); if (it) { const out = ITEMS[it.id].cook; it.n--; if (it.n <= 0) c.items.splice(c.items.indexOf(it), 1); const ex = c.items.find(i => i.id === out); if (ex) ex.n++; else c.items.push({ id: out, n: 1 }); this.emit({ k: 'cooked', name: q.def.name }); break; } } }
      if (q.def.role === 'guard' && q.timer <= 0) {
        const z = this.zombies.filter(z => !z.dead && Math.hypot(z.x - q.x, z.z - q.z) < 32).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
        if (z) { q.timer = 1.2; q.yaw = Math.atan2(z.x - q.x, z.z - q.z); this.emit({ k: 'shot', by: 'npc:' + q.id, o: [q.x, 2.35 + (q.y || 0), q.z], ends: [[z.x, 2.3, z.z]], w: 'pistol', hits: [{ x: z.x, y: 2.3, z: z.z, head: false, kill: false, pts: 0 }] }); this.damageZombie(z, 70, P, { via: 'npc' }); }
        else q.timer = 0.4;
      }
    }
  }
  // ---------------------------------------------------------------- survivors
  activeMission(q) { return q.state !== 'hidden' && q.step < q.def.missions.length && q.accepted ? q.def.missions[q.step] : null; }
  missionTarget(q, P = this.lead()) {
    const m = this.activeMission(q); if (!m) return null;
    if (q.ready) return [q.x, q.z];
    if (m.type === 'clear') { const a = this.M.places[m.area]; return a ? [a[0], a[1]] : null; }
    if (m.type === 'find') { const c = this.M.containers.find(c => c.tag === m.cont); return P && this.count(P, m.item) ? [q.x, q.z] : c ? [c.x, c.z] : null; }
    if (m.type === 'power') { const p = this.M.places[m.at]; return this.power ? [q.x, q.z] : p; }
    if (m.type === 'escort') { if (m.to === 'base') return this.bed ? [this.bed.x, this.bed.z] : null; const p = this.M.places[m.to]; return p ? [p[0], p[1]] : null; }
    return [q.x, q.z];
  }
  accept(q, P = this.lead()) {
    const m = q.def.missions[q.step]; if (!m || q.accepted) return;
    q.accepted = true; q.ready = false; q.kills = 0; q.leader = P ? P.id : null; this.sver++;
    if (m.type === 'clear') { const a = this.M.places[m.area]; if (a) for (let i = 0; i < m.n; i++) { const ang = Math.random() * 6.28, d = rand(4, a[2] * 0.6), [x, z] = this.nav.snap(a[0] + Math.cos(ang) * d, a[1] + Math.sin(ang) * d); this.makeZombie(x, z, { state: 'idle', mission: q.id, type: i === 0 && this.day >= 2 ? 'brute' : 'walker' }); } }
    if (m.type === 'escort') { if (m.to === 'base' && !this.bed) { q.accepted = false; this.emit({ k: 'needBed', pid: P && P.id }); return; } q.state = 'follow'; }
    this.emit({ k: 'mission', name: q.def.name, text: m.text });
  }
  checkMission(q) {
    const m = this.activeMission(q); if (!m) return;
    if (m.type === 'clear' && q.kills >= m.n && !q.ready) { q.ready = true; this.emit({ k: 'missionReady', name: q.def.name }); }
  }
  // what talking to a survivor can do right now
  talk(P, q) {
    if (q.state === 'hidden') { q.state = 'met'; this.emit({ k: 'met', name: q.def.name }); this.xp(P, 15, 'met'); }
    const m = this.activeMission(q);
    if (m && !q.ready) {
      if (m.type === 'fetch' && m.items.every(([id, n]) => this.count(P, id) >= n)) { for (const [id, n] of m.items) this.removeItem(P, id, n); q.ready = true; }
      if (m.type === 'find' && this.count(P, m.item)) { this.removeItem(P, m.item, 1); q.ready = true; }
      if (m.type === 'power' && this.power) q.ready = true;
    }
    if (m && q.ready) return this.completeMission(P, q);
    return null;
  }
  completeMission(P, q) {
    const m = q.def.missions[q.step]; if (!m) return null;
    const R = m.reward || {};
    if (R.xp) this.xp(P, R.xp, 'mission');
    if (R.items) this.give(P, R.items);
    if (R.recipes) for (const r of R.recipes) if (!P.recipes.includes(r)) P.recipes.push(r);
    q.step++; q.accepted = false; q.ready = false; if (q.state === 'follow' && m.to !== 'base') { q.state = 'met'; q.home = [q.x, q.z]; }
    if (m.to === 'base') { q.state = 'base'; q.fed = 1; }
    q.done = q.step >= q.def.missions.length;
    this.emit({ k: 'missionDone', name: q.def.name, reward: R, pid: P.id, by: P.name }); this.sver++;
    return R;
  }
  join(q) {
    if (!this.bed || !q.done || q.state === 'base') return false;
    q.state = 'tobase'; q.walk = 0; q.fed = 1; this.sver++; this.emit({ k: 'joined', name: q.def.name });
    return true;
  }
  npcDied(q) { q.hp = 0; q.state = 'dead'; this.emit({ k: 'npcDied', name: q.def.name }); }
  npcTick(dt) {
    const L = this.lead(); if (!L) return;
    for (const q of this.npcs) {
      if (q.state === 'dead') continue;
      const lp = this.players.get(q.leader), P = lp && !lp.dead ? lp : L;
      let gx = null, gz = null, spd = 7;
      if (q.state === 'follow') {
        const m = this.activeMission(q);
        const dest = m && m.type === 'escort' ? (m.to === 'base' ? (this.bed ? [this.bed.x, this.bed.z, 8] : null) : this.M.places[m.to]) : null;
        if (dest && Math.hypot(q.x - dest[0], q.z - dest[1]) < (dest[2] || 8)) { q.ready = true; this.completeMission(P, q); continue; }
        if (P.down) { q.moving = 0; continue; }
        if (Math.hypot(P.x - q.x, P.z - q.z) > 4) { gx = P.x; gz = P.z; spd = P.sprint ? 11 : 8.5; }
        // left behind or stuck on a wall for a while: catch up (out of sight, just behind you)
        const far = Math.hypot(P.x - q.x, P.z - q.z);
        q.chkT = (q.chkT || 0) + dt;
        if (q.chkT > 4) { q.stuck = far > 12 && far > (q.chkD ?? 1e9) - 3; q.chkT = 0; q.chkD = far; }
        if (far > 70 || q.stuck) { q.stuck = false; q.chkD = 1e9; const [sx, sz] = this.nav.snap(P.x - Math.sin(P.yaw) * 3, P.z - Math.cos(P.yaw) * 3); q.x = sx; q.z = sz; this.nav.collide(q, PLAYER_R); }
      } else if (q.state === 'tobase' || q.state === 'base') {
        const b = this.bed; if (!b) { q.state = 'met'; q.y = 0; q.pose = 'stand'; continue; }
        if (q.state === 'tobase') {
          const i = this.npcs.filter(n => n.state === 'base' || n.state === 'tobase').indexOf(q), a = i * 1.1, hx = b.x + Math.cos(a) * 6, hz = b.z + Math.sin(a) * 6;
          if (Math.hypot(hx - q.x, hz - q.z) > 1.5) { gx = hx; gz = hz; spd = 6; q.walk += dt; if (q.walk > 5 || Math.hypot(P.x - q.x, P.z - q.z) > 60) { q.x = hx; q.z = hz; q.walk = 0; } }
          else q.state = 'base';
        } else { this.baseLife(q, dt); continue; }
      }
      if (gx !== null) {
        let dx = gx - q.x, dz = gz - q.z; const d = Math.hypot(dx, dz);
        if (d > 0.5) {
          if (q.state === 'follow' && !this.nav.los(q.x, q.z, gx, gz)) { const n = this.nav.next(q.x, q.z); if (n) { dx = n[0] - q.x; dz = n[1] - q.z; } }
          const l = Math.hypot(dx, dz) || 1; q.x += dx / l * spd * dt; q.z += dz / l * spd * dt; q.yaw = turnTo(q.yaw, Math.atan2(dx, dz), dt * 8); q.moving = 1; this.nav.collide(q, PLAYER_R);
        } else q.moving = 0;
      } else { q.moving = 0; const np = this.nearestPlayer(q.x, q.z); if (q.state !== 'hidden' && np) q.yaw = turnTo(q.yaw, Math.atan2(np.x - q.x, np.z - q.z), dt * 2); }
      q.ph = (q.ph || 0) + (q.moving ? dt * 7 : 0);
    }
  }
  // ---------------------------------------------------------------- life at the base (Base life update)
  // Each recruited survivor works a little routine around the base: a spot that fits their role (Rosa at the
  // campfire, Gus at the workbench, Dale up on a watch platform, Amara by the bed, Reyes keeping watch at the edge,
  // Milo poking around), with walks between the base's chests, fires and other structures. At night each takes a
  // free bed (more beds, more sleepers) and wakes when zombies come close.
  baseSpots() {
    const b = this.bed, out = [];
    for (const s of this.structs) {
      if (s.lv || Math.hypot(s.x - b.x, s.z - b.z) > 40) continue;
      const D = PIECES[s.type]; if (s.type === 'spikes' || D.floor) continue;
      out.push({ s, ...this.spotBy(s, 1.6) });
    }
    return out;
  }
  // a standing spot next to a structure, on its side facing the bed, looking at it
  spotBy(s, gap) {
    const b = this.bed, f = this.footprint(s.type, s.x, s.z, s.rot);
    let dx = b.x - s.x, dz = b.z - s.z; const l = Math.hypot(dx, dz);
    if (l < 0.5) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
    const hw = (f[2] - f[0]) / 2, hd = (f[3] - f[1]) / 2, k = Math.min(hw / Math.max(1e-3, Math.abs(dx)), hd / Math.max(1e-3, Math.abs(dz)));
    const x = s.x + dx * (k + gap), z = s.z + dz * (k + gap);
    return { x, z, yaw: Math.atan2(s.x - x, s.z - z) };
  }
  roleTask(q) {
    const b = this.bed, role = q.def.role, near = (t) => this.structs.filter(s => !s.lv && t(s) && Math.hypot(s.x - b.x, s.z - b.z) < 40).sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
    const ring = (r) => { const a = Math.random() * Math.PI * 2; let x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; const bg = this.bg; if (bg) { const c = bg.cell(x, z); if (c >= 0 && bg.blocked[c]) { x = b.x + Math.cos(a) * r * 0.6; z = b.z + Math.sin(a) * r * 0.6; } } return { x, z, yaw: Math.atan2(x - b.x, z - b.z) }; };
    if (role === 'cook') { const f = near(s => PIECES[s.type].fire && s.fuel > 0) || near(s => PIECES[s.type].fire) || near(s => PIECES[s.type].chest); if (f) return { ...this.spotBy(f, 1.0), anim: 'cook', dwell: [14, 24] }; }
    if (role === 'mechanic') { const w = near(s => PIECES[s.type].bench) || near(s => s.type === 'generator'); if (w) return { ...this.spotBy(w, 0.9), anim: 'work', dwell: [14, 24] }; }
    if (role === 'guard') { const p = near(s => s.type === 'platform'); if (p) return { x: p.x, z: p.z, yaw: Math.atan2(p.x - b.x, p.z - b.z), climb: p, anim: 'watch', dwell: [30, 50] }; return { ...ring(Math.min(16, this.baseExtent() * 0.8)), anim: 'watch', dwell: [10, 16] }; }
    if (role === 'nurse') return { ...this.spotBy(b, 1.2), anim: 'tend', dwell: [14, 22] };
    if (role === 'pilot') return { ...ring(Math.min(18, this.baseExtent() * 0.85)), anim: 'watch', dwell: [16, 26] };
    return null;   // the scavenger (and anyone without their spot) just wanders
  }
  baseExtent() { const b = this.bed; let e = 8; for (const s of this.structs) { const d = Math.hypot(s.x - b.x, s.z - b.z); if (d < 40) e = Math.max(e, d); } return e; }
  pickTask(q) {
    const spots = this.baseSpots(), rnd = (a, c) => a + Math.random() * (c - a);
    const role = q.def.role === 'scavenger' ? null : this.roleTask(q);
    q.leg = (q.leg || 0) + 1;
    let t;
    if (role && (q.leg % 2 === 1 || !spots.length)) t = role;
    else if (spots.length) { const sp = spots[Math.floor(Math.random() * spots.length)]; t = { x: sp.x, z: sp.z, yaw: sp.yaw, anim: PIECES[sp.s.type].chest ? 'rummage' : 'idle', dwell: q.def.role === 'scavenger' ? [6, 12] : [4, 8] }; }
    else t = { ...this.spotBy(this.bed, 3), anim: 'idle', dwell: [6, 10] };
    t.until = 0; t.dwellT = rnd(t.dwell[0], t.dwell[1]);
    this.routeTo(q, t);
    q.task = t;
  }
  routeTo(q, t) {
    t.path = null; t.walkT = 0;
    if (q.y > 0.5 && !(t.climb && Math.hypot(q.x - t.x, q.z - t.z) < 0.5)) this.hopDown(q);
    if (this.bg && this.bg.contains(q.x, q.z, 1) && this.bg.contains(t.x, t.z, 1)) t.path = this.bg.path(q.x, q.z, t.x, t.z);
  }
  hopDown(q) {
    const p = this.structs.find(s => s.type === 'platform' && Math.abs(s.x - q.x) < 2.2 && Math.abs(s.z - q.z) < 2.2), b = this.bed;
    if (p) { const sp = this.spotBy(p, 0.9); q.x = sp.x; q.z = sp.z; }
    q.y = 0;
  }
  bedsFor() {   // night: survivors take the beds in turn (the respawn bed included; players never lie in them)
    const beds = this.structs.filter(s => PIECES[s.type].bed && !s.lv && Math.hypot(s.x - this.bed.x, s.z - this.bed.z) < 45);
    const sleepers = this.npcs.filter(n => n.state === 'base' && n.hp > 0);
    const map = new Map(); sleepers.forEach((n, i) => { if (beds[i]) map.set(n.id, beds[i]); });
    return map;
  }
  baseLife(q, dt) {
    q.pose = q.pose || 'stand'; q.y = q.y || 0;
    q.awakeT = Math.max(0, (q.awakeT || 0) - dt);
    const danger = this.zombies.some(z => !z.dead && Math.hypot(z.x - q.x, z.z - q.z) < 16);
    // ---- night: to bed
    if (this.night && !danger && q.awakeT <= 0) {
      const bed = this.bedsFor().get(q.id);
      if (bed) {
        if (q.pose === 'sleep') { q.moving = 0; return; }
        if (!q.task || q.task.bed !== bed) { const sp = this.spotBy(bed, 0.6); const t = { x: sp.x, z: sp.z, yaw: sp.yaw, bed, anim: 'idle', dwell: [1, 1], dwellT: 0.5 }; this.routeTo(q, t); q.task = t; }
        if (this.walkTask(q, dt)) { q.pose = 'sleep'; q.x = bed.x; q.z = bed.z; q.y = 0; q.yaw = (bed.rot || 0) * Math.PI / 2; q.moving = 0; }
        return;
      }
    }
    if (q.pose === 'sleep') {   // woken: by zombies close by, or the morning
      q.pose = 'stand'; const bed = this.structs.find(s => PIECES[s.type].bed && Math.hypot(s.x - q.x, s.z - q.z) < 0.5);
      if (bed) { const sp = this.spotBy(bed, 0.6); q.x = sp.x; q.z = sp.z; }
      if (danger) { q.awakeT = 30; if (this.time - (q.wokeAt || -1e9) > 60) { q.wokeAt = this.time; this.emit({ k: 'npcWoke', name: q.def.name }); } }
      q.task = null;
    }
    if (danger && this.night) q.awakeT = Math.max(q.awakeT, 10);
    // ---- day (or awake): the routine
    if (!q.task || q.task.bed) this.pickTask(q);
    const t = q.task;
    if (!t.arrived) { if (this.walkTask(q, dt)) { t.arrived = true; if (t.climb && this.structs.includes(t.climb)) { q.x = t.climb.x; q.z = t.climb.z; q.y = LEVEL_H; } } return; }
    q.moving = 0; q.anim = t.anim;
    t.dwellT -= dt;
    const look = t.anim === 'watch' ? t.yaw + Math.sin(this.time * 0.4 + q.ph) * 0.9 : t.yaw + Math.sin(this.time * 0.7 + (q.ph || 0)) * 0.15;
    q.yaw = turnTo(q.yaw, look, dt * 3);
    if (t.dwellT <= 0 || (t.climb && !this.structs.includes(t.climb))) { if (q.y > 0.5 && !(t.climb && this.structs.includes(t.climb))) q.y = 0; q.task = null; }
  }
  // walk a survivor along the task's path (around walls, through doorways); true when there
  walkTask(q, dt) {
    const t = q.task; q.anim = 'walk';
    if (q.y > 0.5 && !(t.climb && Math.hypot(q.x - t.climb.x, q.z - t.climb.z) < 0.5)) this.hopDown(q);
    let gx = t.x, gz = t.z;
    if (t.path && t.path.length) { const w = t.path[0]; gx = w[0]; gz = w[1]; if (Math.hypot(w[0] - q.x, w[1] - q.z) < 0.6) t.path.shift(); }
    const reach = t.climb ? 3.2 : 0.6, dx = gx - q.x, dz = gz - q.z, d = Math.hypot(dx, dz), left = Math.hypot(t.x - q.x, t.z - q.z);
    if (left < reach) { q.moving = 0; return true; }
    const spd = 4.2;
    q.x += dx / (d || 1) * Math.min(d, spd * dt); q.z += dz / (d || 1) * Math.min(d, spd * dt);
    q.yaw = turnTo(q.yaw, Math.atan2(dx, dz), dt * 8); q.moving = 1; q.ph = (q.ph || 0) + dt * 7;
    this.nav.collide(q, 0.7);
    t.walkT += dt; if (t.walkT > 12) { q.x = t.x; q.z = t.z; return true; }   // stuck somewhere: they get there anyway
    return false;
  }
  // ---------------------------------------------------------------- sleeping
  canSleep(P) {
    if (!this.night && this.clock < DAY_LEN - 120) return { ok: false, why: 'You can only sleep in the evening or at night' };
    if (this.zombies.some(z => !z.dead && (z.state === 'chase' || z.state === 'horde') && Math.hypot(z.x - P.x, z.z - P.z) < 45)) return { ok: false, why: 'You can’t sleep with zombies hunting you' };
    const away = this.plist.filter(q => q !== P && !q.dead && Math.hypot(q.x - P.x, q.z - P.z) > 25);
    if (away.length) return { ok: false, why: `Everyone has to be at the base to sleep (${away.map(q => q.name).join(', ')} ${away.length > 1 ? 'are' : 'is'} away)` };
    return { ok: true };
  }
  sleep(P) {
    const c = this.canSleep(P); if (!c.ok) return c;
    const left = CYCLE - this.clock;
    for (const q of this.plist) { if (q.dead) continue; q.down = false; q.hunger = Math.max(5, q.hunger - 22 * left / NIGHT_LEN); q.thirst = Math.max(5, q.thirst - 28 * left / NIGHT_LEN); q.hp = Math.min(skillStats(q).maxHp, Math.max(q.hp, 1) + 40); }
    for (const z of this.zombies) if (z.horde) { z.dead = true; z.t = 99; }
    this.total += left; this.clock = 0; this.day++; this.dawn(); this.emit({ k: 'slept', day: this.day });
    return { ok: true };
  }

  // ---------------------------------------------------------------- save / load
  // one survivor's own things (kept per player: everyone has their own hunger, thirst, suitcase and skills)
  privateData(P) { return { x: P.x, z: P.z, yaw: P.yaw, hp: P.hp, hunger: P.hunger, thirst: P.thirst, inv: P.inv, hotbar: P.hotbar, sel: P.sel, armor: P.armor, xp: P.xp, level: P.level, spts: P.spts, skills: P.skills, packs: P.packs, battery: P.battery, recipes: P.recipes, dead: P.dead, name: P.name, av: P.av, kills: P.kills }; }
  // co-op host: remember a guest who leaves (by name) so they get their things back when they rejoin
  stash(P) { if (P && P.name) this.savedPlayers[P.name] = this.privateData(P); }
  serialize(P) {
    const others = { ...this.savedPlayers };
    for (const q of this.players.values()) if (q !== P && q.name) others[q.name] = this.privateData(q);
    if (P.name) delete others[P.name];
    return {
      others,
      v: 3, day: this.day, clock: this.clock, total: this.total, power: this.power, found: this.found,
      player: { x: P.x, z: P.z, yaw: P.yaw, hp: P.hp, hunger: P.hunger, thirst: P.thirst, inv: P.inv, hotbar: P.hotbar, sel: P.sel, armor: P.armor, xp: P.xp, level: P.level, spts: P.spts, skills: P.skills, packs: P.packs, battery: P.battery, recipes: P.recipes, dead: P.dead, name: P.name, av: P.av, kills: P.kills },
      bedAt: this.bed ? [this.bed.x, this.bed.z] : null,
      structs: this.structs.map(s => ({ type: s.type, x: s.x, z: s.z, rot: s.rot, lv: s.lv || 0, hp: s.hp, maxHp: s.maxHp, open: s.open, items: s.items, fuel: s.fuel, water: s.water })),
      conts: this.M.containers.filter(c => c.empty || c.locked === false).map(c => [c.id, c.empty ? 1 : 0, Math.round(c.refillAt), c.locked ? 1 : 0]),
      bags: this.bags.map(b => ({ x: b.x, z: b.z, items: b.items, deathBag: !!b.deathBag })),
      npcs: this.npcs.map(q => ({ id: q.id, x: q.x, z: q.z, home: q.home, state: q.state, step: q.step, done: q.done, kills: q.kills, hp: q.hp, fed: q.fed, accepted: !!q.accepted, ready: !!q.ready })),
      movables: this.movables.map(m => [Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10]),
      uid: UID,
    };
  }
  load(d, P) {
    this.savedPlayers = d.others || {};
    this.day = d.day; this.clock = d.clock; this.total = d.total; this.power = !!d.power; this.found = d.found || {};
    UID = Math.max(UID, d.uid || 1);
    Object.assign(P, d.player, { down: false, lightOn: false });
    for (const s of (d.structs || []).filter(s => PIECES[s.type]).sort((a, b) => (a.lv || 0) - (b.lv || 0))) { const r = this.place(P, s.type, s.x, s.z, s.rot, true, s.lv || 0); if (r.s) Object.assign(r.s, { hp: s.hp, maxHp: s.maxHp, open: s.open, items: s.items, fuel: s.fuel, water: s.water || 0 }); if (r.s && PIECES[s.type].door) for (const c of r.s.cols) c.off = s.open; }
    if (d.bedAt) this.bed = this.structs.find(s => PIECES[s.type].bed && s.x === d.bedAt[0] && s.z === d.bedAt[1]) || this.bed;
    const byId = new Map(this.M.containers.map(c => [c.id, c]));
    for (const [id, empty, refill, locked] of d.conts || []) { const c = byId.get(id); if (c) { c.empty = !!empty; c.refillAt = refill; c.locked = !!locked; } }
    this.bags = (d.bags || []).map(b => ({ id: 'b' + (SID++), kind: 'bag', bag: true, x: b.x, z: b.z, items: b.items, deathBag: b.deathBag, empty: false }));
    (d.movables || []).forEach((p, i) => { const m = this.movables[i]; if (m && p) this.setMovable(m, p[0], p[1]); });
    for (const n of d.npcs || []) { const q = this.npcs.find(q => q.id === n.id); if (q) Object.assign(q, n); }
    this.nav.rebuild();
  }

  // ---------------------------------------------------------------- co-op replication (host -> guests)
  // a fast part every snapshot (clock, zombies, players, grenades, fires, survivors) and a slow part (structures,
  // bags, searched containers, carts) when it changed or every second
  snapS(slow) {
    const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
    const s = {
      d: [this.day, r1(this.clock), r1(this.total), this.power ? 1 : 0],
      z: this.zombies.map(z => [z.id, r1(z.x), r1(z.z), r2(z.yaw), z.dead ? 3 : z.state === 'attack' ? 2 : 0, z.look, z.runner ? 1 : 0, z.brute ? 1 : 0, z.headless ? 1 : 0, r2(z.ph), r2(z.atkT || 0), r2(z.killDir || 0), r2(z.scale), z.hitT > 0 ? 1 : 0]),
      p: this.plist.map(p => ({ id: p.id, nm: p.name, av: p.av, x: r1(p.x), z: r1(p.z), y: r1(p.y || 0), yaw: r2(p.yaw), hp: Math.round(p.hp), mh: skillStats(p).maxHp, dn: p.down ? 1 : 0, dd: p.dead ? 1 : 0, bl: Math.round(p.bleed || 0), rv: r2(p.revT || 0), ho: p.hold || null, w: p.wkey, sp: p.sprint ? 1 : 0, ph: r2(p.walkPh || 0), mv: r2(p.moved || 0), lt: p.lightOn ? 1 : 0, sw: r2(p.swingT || 0), st: r2(p.shotT || 0), lv: p.level, tp: p.tpN || 0 })),
      n: this.nades.map(n => [r1(n.x), r1(n.y), r1(n.z)]),
      f: this.fires.map(f => [r1(f.x), r1(f.z), f.r, r1(f.t)]),
      q: this.npcs.map(q => [q.id, r1(q.x), r1(q.z), r2(q.yaw), q.state, q.step, q.accepted ? 1 : 0, q.ready ? 1 : 0, q.done ? 1 : 0, q.kills, Math.round(q.hp), q.fed ? 1 : 0, q.moving ? 1 : 0, q.leader || null, r1(q.y || 0), q.pose === 'sleep' ? 1 : 0, q.anim || null]),
    };
    if (slow) {
      s.s = this.structs.map(t => [t.id, t.type, t.x, t.z, t.rot, Math.round(t.hp), t.maxHp, t.open ? 1 : 0, Math.round(t.fuel), t.water || 0, t.items || null, t.lv || 0]);
      s.bed = this.bed ? this.bed.id : null;
      s.b = this.bags.map(b => [b.id, r1(b.x), r1(b.z), b.deathBag ? 1 : 0]);
      s.c = this.M.containers.filter(c => c.empty || c.locked === false).map(c => [c.id, c.empty ? 1 : 0, Math.round(c.refillAt), c.locked ? 1 : 0]);
      s.m = this.movables.map(m => [r1(m.x), r1(m.z)]);
    }
    return s;
  }
  applySnapS(s, localId) {
    const now = performance.now();
    [this.day, this.clock, this.total] = s.d; this.power = !!s.d[3];
    // zombies (kept as objects so the view can interpolate them)
    const byId = new Map(this.zombies.map(z => [z.id, z])), seen = new Set();
    for (const a of s.z) {
      let z = byId.get(a[0]);
      if (!z) { z = { id: a[0], x: a[1], z: a[2], y: 0, yaw: a[3], t: 0, ix: a[1], iz: a[2], iyaw: a[3] }; this.zombies.push(z); }
      z.px = z.ix ?? a[1]; z.pz = z.iz ?? a[2]; z.pyaw = z.iyaw ?? a[3]; z.at = now;
      z.x = a[1]; z.z = a[2]; z.yaw = a[3];
      z.dead = a[4] === 3; z.state = a[4] === 2 ? 'attack' : 'chase';
      if (z.dead && !z.wasDead) { z.t = 0; z.wasDead = true; }
      z.look = a[5]; z.runner = !!a[6]; z.brute = !!a[7]; z.headless = !!a[8]; z.ph = a[9]; z.atkT = a[10]; z.killDir = a[11]; z.scale = a[12]; z.hitT = a[13] ? 0.1 : 0;
      seen.add(a[0]);
    }
    this.zombies = this.zombies.filter(z => seen.has(z.id));
    // players: everyone else's public state; for me only health and down/dead (my position is mine)
    const pseen = new Set();
    for (const q of s.p) {
      pseen.add(q.id);
      let p = this.players.get(q.id);
      if (!p) { p = newPlayer(q.id, q.nm, q.av, q.id === localId); p.inv = []; p.hotbar = [null, null, null, null, null, null]; p.skills = {}; this.players.set(q.id, p); }
      p.name = q.nm; p.av = q.av; p.hp = q.hp; p.maxHp = q.mh; p.down = !!q.dn; p.dead = !!q.dd; p.bleed = q.bl; p.revT = q.rv; p.level = q.lv;
      if (q.id !== localId) {
        p.px = p.ix ?? q.x; p.pz = p.iz ?? q.z; p.pyaw = p.iyaw ?? q.yaw; p.at = now;
        p.x = q.x; p.z = q.z; p.y = q.y; p.yaw = q.yaw; p.hold = q.ho; p.wkey = q.w; p.sprint = !!q.sp; p.walkPh = q.ph; p.moved = q.mv; p.lightOn = !!q.lt; p.swingT = q.sw; p.shotT = q.st;
      } else { if (p.tpSeen !== undefined && p.tpSeen !== q.tp) { p.x = q.x; p.z = q.z; p.teleported = true; } p.tpSeen = q.tp; }
    }
    for (const id of [...this.players.keys()]) if (!pseen.has(id)) this.players.delete(id);
    this.nades = s.n.map(a => ({ x: a[0], y: a[1], z: a[2] }));
    this.fires = s.f.map(a => ({ x: a[0], z: a[1], r: a[2], t: a[3] }));
    for (const a of s.q) {
      const q = this.npcs.find(n => n.id === a[0]); if (!q) continue;
      Object.assign(q, { x: a[1], z: a[2], yaw: a[3], state: a[4], step: a[5], accepted: !!a[6], ready: !!a[7], done: !!a[8], kills: a[9], hp: a[10], fed: a[11], moving: a[12], leader: a[13], y: a[14] || 0, pose: a[15] ? 'sleep' : 'stand', anim: a[16] || null });
      q.ph = (q.ph || 0) + (q.moving ? 0.7 : 0);
    }
    if (s.s) {
      let changed = false;
      const have = new Map(this.structs.map(t => [t.id, t])), keep = new Set();
      for (const a of s.s) {
        keep.add(a[0]);
        let t = have.get(a[0]);
        if (!t) { t = { id: a[0], type: a[1], x: a[2], z: a[3], rot: a[4], lv: a[11] || 0, cols: [] }; this.structs.push(t); this.structCols(t, true); changed = true; }
        const wasOpen = t.open;
        Object.assign(t, { hp: a[5], maxHp: a[6], open: !!a[7], fuel: a[8], water: a[9], items: a[10] });
        if (PIECES[t.type].door && wasOpen !== t.open) { for (const c of t.cols) c.off = t.open; changed = true; }
      }
      for (const t of this.structs) if (!keep.has(t.id)) { for (const c of t.cols || []) { const i = this.M.colliders.indexOf(c); if (i >= 0) this.M.colliders.splice(i, 1); } changed = true; }
      this.structs = this.structs.filter(t => keep.has(t.id));
      this.bed = this.structs.find(t => t.id === s.bed) || null;
      const gens = this.structs.filter(g => g.type === 'generator' && g.fuel > 0);
      for (const t of this.structs) if (PIECES[t.type].light) t.lit = gens.some(g => Math.hypot(g.x - t.x, g.z - t.z) < 45);
      this.bags = s.b.map(a => ({ id: a[0], kind: 'bag', bag: true, x: a[1], z: a[2], deathBag: !!a[3], items: [] }));
      const cs = new Map(s.c.map(a => [a[0], a]));
      for (const c of this.M.containers) { const a = cs.get(c.id); if (a) { c.empty = !!a[1]; c.refillAt = a[2]; c.locked = !!a[3]; } else { c.empty = false; c.refillAt = 0; } }
      s.m.forEach((a, i) => { const m = this.movables[i]; if (m && (Math.abs(m.x - a[0]) > 0.05 || Math.abs(m.z - a[1]) > 0.05)) { this.setMovable(m, a[0], a[1]); changed = true; } });
      if (changed) this.nav.rebuild();
    }
  }
}
export { SKILL_BRANCHES, MELEE, RECIPES, PIECES, ITEMS, NPCS, UNREACHABLE };
