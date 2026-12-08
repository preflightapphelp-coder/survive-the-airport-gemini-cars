// Survive the Airport: one survival game in progress, solo or online co-op (2-4 players). Controls for looting,
// fighting with whatever you carry, building, crafting, talking to survivors, sleeping and reviving; turns survival
// events into effects, sounds and HUD toasts; autosaves to localStorage (the host saves for everyone).
// Co-op is host-authoritative, on the same channel code as Rounds co-op: the host runs the one shared world; every
// action that changes it goes through act(), which the host runs itself and a guest sends to the host. The host
// sends everyone snapshots of the shared world, and each guest their own private state (suitcase, hunger, skills).
import { Session } from './session.js';
import { SurvivalWorld, skillStats, DAY_LEN, NIGHT_LEN, CYCLE, newPlayer } from './survival.js';
import { rayZombie, PLAYER_R, MUZZLE_Y, ZOMBIE_R, turnTo } from './world.js';
import { WEAPONS } from './defs.js';
import { ITEMS, MELEE, PIECES, PIECE_ORDER, RECIPES, CONTAINER_NAMES, SKILLS, NPCS } from './items.js';
import { zoneAt } from './map.js';

export const SAVE_KEY = 'sta:save';
const WALK = 9.5, SPRINT = 1.55, GRAV = 34, REACH = 3.4, NET_IN_HZ = 12, SNAP_HZ = 10, ME_HZ = 4;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

export function hasSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 3 ? d : null; } catch (e) { return null; } }
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }

export class SurvSession extends Session {
  constructor(app, o) {
    super(app, { mode: o.mode || 'solo', room: o.room, local: !!o.local, name: o.name, av: o.av, id: o.id, survival: true });
    const W = this.world, P = this.me;
    this.survival = true; this.ui = null; this.build = null; this.searchT = 0; this.searchOn = null; this.craftJob = null;
    this.saveT = 20; this.hotbarT = 3; this.tips = []; this.missionPin = null; this.sleepFade = 0; this.meT = 0; this.slowT = 0;
    W.setupPlayer(P);
    if (this.mode === 'guest') {   // a guest's world is a copy filled in by the host
      P.x = W.M.myPlane.x - 20; P.z = W.M.myPlane.z + 12; this.cam.follow(P.x, 0, P.z, 1, true);
      this.hud.toast('Joining the host’s airport…');
    } else if (o.load) {
      W.load(o.load, P);
      if (P.dead) { P.dead = false; if (!W.respawn(P)) { P.x = W.M.myPlane.x - 20; P.z = W.M.myPlane.z + 12; P.hp = 60; } }
      this.cam.follow(P.x, 0, P.z, 1, true);
      this.hud.toast(`Day ${W.day} — welcome back`, 'good');
    } else {
      const s = o.intro || { x: W.M.myPlane.x - 20, z: W.M.myPlane.z + 12, yaw: Math.PI / 2, lock: 0.2 };
      P.x = s.x; P.z = s.z; P.yaw = s.yaw; this.lockT = s.lock || 0;
      this.cam.follow(P.x, 0, P.z, 1, true);
      const ps = W.M.myPlane.state; ps.front = 1; ps.rear = 1; ps.slide = 1;
      // the swarm from the plane, already after you
      const pts = [[36, -42, 0], [54, -47, 3], [33, -29, 2], [57, -33, 5], [40, -54, 4], [79, -15, 1]];
      for (const [x, z, look] of pts) { const zz = W.makeZombie(x, z, { state: 'chase', look, type: 'walker' }); zz.yaw = Math.atan2(P.x - x, P.z - z); }
      if (o.intro) {   // you grabbed the fire axe off the galley wall on the way out
        W.addItem(P, 'axe', 1); const ax = P.inv.find(i => i.id === 'axe');
        P.hotbar = P.hotbar.map(u => (u === ax.uid ? null : u)); P.hotbar[0] = ax.uid; P.sel = 0;
        const fl = P.inv.find(i => i.id === 'flashlight'); if (fl && !P.hotbar.includes(fl.uid)) P.hotbar[P.hotbar.indexOf(null)] = fl.uid;
      }
      this.tips = [
        [2.5, 'Run! Get away from the plane — <b>Shift</b> sprints'],
        [9, o.intro ? 'You grabbed the <b>fire axe</b>: <b>left click</b> to swing it' : 'Fight with <b>left click</b>. You have fists for now: find a weapon'],
        [17, 'Hold <b>E</b> at bags, lockers and shelves (they sparkle) to loot them'],
        [27, '<b>Tab</b> opens your suitcase · <b>1–6</b> pick what you hold'],
        [38, 'Watch your hunger and thirst on your boarding pass: <b>B</b>'],
        [50, 'Night comes after 20 minutes. Build a base with <b>X</b>, craft with <b>C</b>'],
        [64, 'A bed sets where you wake up if you die. Survivors hide around the airport — <b>E</b> to talk'],
      ];
      this.save();
    }
    this.aimPt = [P.x + Math.sin(P.yaw) * 10, MUZZLE_Y, P.z + Math.cos(P.yaw) * 10];
    P.stamina = 1; this.view.fx.p.length = 0;
    if (this.mode === 'host') this.hud.toast(`Room code ${this.room}: friends join with Co-op → Join`, 'good');
  }
  makeWorld() { return new SurvivalWorld(this.M, this.nav, { authority: this.mode !== 'guest' }); }
  resetMap() { const ps = this.M.myPlane && this.M.myPlane.state; if (ps) { ps.front = 1; ps.rear = 1; ps.slide = 1; } }
  get coop() { return this.mode !== 'solo'; }
  // ------------------------------------------------------------------ saving (solo and host; a guest's world lives on the host)
  save() {
    if (this.mode === 'guest' || this.ended) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.world.serialize(this.me))); this.savedAt = performance.now(); } catch (e) { }
  }
  close(silent = false) { if (!this.ended) this.save(); super.close(silent); }

  // ------------------------------------------------------------------ actions: the host runs them, a guest sends them
  act(a, ...v) {
    if (this.authority) return this.doAct(this.me, a, v);
    this.acts.push(['act', { a, v }]);
  }
  deny(P, why) { this.world.emit({ k: 'deny', pid: P.id, why }); }
  note(P, msg, kind = '') { this.world.emit({ k: 'note', pid: P.id, msg, kind }); }
  doAct(P, a, v) {
    const W = this.world, it = (uid) => P.inv.find(i => i.uid === uid), st = (id) => W.structs.find(s => s.id === id), npc = (id) => W.npcs.find(q => q.id === id);
    if (P.dead && a !== 'respawn') return;
    if (P.down && !['respawn'].includes(a)) return;
    switch (a) {
      case 'shot': { const [uid, o, dirs] = v, x = it(uid), D = x && ITEMS[x.id]; if (!D || !D.gun || x.mag <= 0 || !Array.isArray(dirs)) return; x.mag--; P.shotT = 0.09; W.resolveShot(P, o, dirs.slice(0, 12), D.gun); W.noise(P.x, P.z, D.gun === 'pistol' ? 55 : 80); return; }
      case 'reload': { const x = it(v[0]), D = x && ITEMS[x.id]; if (!D || !D.gun) return; const take = Math.min(WEAPONS[D.gun].mag - x.mag, W.count(P, D.ammo)); if (take > 0) { W.removeItem(P, D.ammo, take); x.mag += take; } return; }
      case 'melee': { const M = MELEE[v[0]] || MELEE.fists; P.yaw = +v[1] || P.yaw; P.swingT = 0.35; W.meleeWith(P, M); return; }
      case 'throw': { const [uid, o, vel] = v, x = it(uid), D = x && ITEMS[x.id]; if (!D || !D.throw) return; P.swingT = 0.35; W.throwItem(P, D.throw, o, vel); x.n--; if (x.n <= 0) W.dropStack(P, x); return; }
      case 'use': {
        const x = it(v[0]); if (!x) return; const D = ITEMS[x.id];
        if (!D.use) return this.deny(P, `${D.name} can’t be used like that`);
        if (D.use.pack && P.packs >= 2) return this.deny(P, 'You already wear two bags');
        if (D.use.armor && P.armor >= D.use.armor) return this.deny(P, 'Your armor is already in good shape');
        if (!W.use(P, x)) this.deny(P, D.use.battery ? 'The flashlight batteries are still fresh' : 'Can’t use that right now');
        return;
      }
      case 'light': {
        if (!W.count(P, 'flashlight')) return this.deny(P, 'No flashlight');
        if (v[0] && P.battery <= 0) { const b = P.inv.find(i => i.id === 'battery'); if (!b) return this.deny(P, 'Flashlight batteries are dead — find batteries'); W.use(P, b); this.note(P, 'Fresh batteries', 'good'); }
        P.lightOn = !!v[0]; return;
      }
      case 'drop': {
        const x = it(v[0]); if (!x) return; W.dropStack(P, x);
        const e = { id: x.id, n: x.n, ...(x.mag !== undefined ? { mag: x.mag } : {}) }, b = W.bags.find(q => Math.hypot(q.x - P.x, q.z - P.z) < 2 && !q.deathBag);
        if (b) b.items.push(e); else W.dropBag(P.x + Math.sin(P.yaw) * 1.5, P.z + Math.cos(P.yaw) * 1.5, [e]);
        W.sver++; this.note(P, `Dropped ${ITEMS[x.id].name}${x.n > 1 ? ' ×' + x.n : ''}`); return;
      }
      case 'give': {
        const x = it(v[0]); if (!x) return; const D = ITEMS[x.id];
        const mate = W.nearestPlayer(P.x, P.z, (q) => q !== P && !q.dead), md = mate ? Math.hypot(mate.x - P.x, mate.z - P.z) : 1e9;
        const q = W.npcs.filter(n => n.state !== 'hidden' && n.state !== 'dead').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0], qd = q ? Math.hypot(q.x - P.x, q.z - P.z) : 1e9;
        if (mate && md < 4.5 && md <= qd) {   // hand a stack to a teammate
          const left = W.addItem(mate, x.id, x.n, x.mag !== undefined ? { mag: x.mag } : null);
          if (left === x.n) return this.deny(P, `${mate.name}’s suitcase is full`);
          const gave = x.n - left; x.n = left; if (x.n <= 0) W.dropStack(P, x);
          W.emit({ k: 'gave', pid: P.id, to: mate.id, toName: mate.name, fromName: P.name, id: x.id, n: gave }); return;
        }
        if (!q || qd > 5) return this.deny(P, 'Nobody close enough to give it to');
        if (D.kind === 'food' || D.kind === 'drink') { q.fed = 1; x.n--; if (x.n <= 0) W.dropStack(P, x); this.note(P, `${q.def.name}: “Thank you…”`, 'good'); W.xp(P, 4, 'give'); }
        else if (D.kind === 'med' && q.hp < 100) { q.hp = 100; x.n--; if (x.n <= 0) W.dropStack(P, x); this.note(P, `${q.def.name} is patched up`, 'good'); }
        else this.deny(P, `${q.def.name} doesn’t need that. Talk to them (E) to hand over mission items.`);
        return;
      }
      case 'hot': { const [uid, i] = v; if (!it(uid) || i < 0 || i > 5) return; P.hotbar = P.hotbar.map(u => (u === uid ? null : u)); P.hotbar[i] = uid; return; }
      case 'craft': { const R = RECIPES.find(q => q.id === v[0]); if (!R) return; const s = W.recipeState(P, R); if (!s.ok) return this.deny(P, s.why); W.craft(P, R); return; }
      case 'place': { const [type, x, z, rot, lv] = v; if (!PIECES[type]) return; const r = W.place(P, type, +x, +z, (+rot) & 3, false, lv === undefined ? null : (lv ? 1 : 0)); if (!r.ok) this.deny(P, r.why); else W.sver++; return; }
      case 'learn': W.learn(P, v[0], +v[1]); return;
      case 'chest': {
        const s = st(v[0]); if (!s || !s.items || Math.hypot(s.x - P.x, s.z - P.z) > 6) return;
        const idx = +v[2];
        if (v[1]) { const e = s.items[idx]; if (!e) return; const left = W.addItem(P, e.id, e.n, e.mag !== undefined ? { mag: e.mag } : null); if (left === e.n) return this.deny(P, 'Your suitcase is full'); if (left) e.n = left; else s.items.splice(idx, 1); }
        else { const x = P.inv[idx]; if (!x) return; if (s.items.length >= 30) return this.deny(P, 'The chest is full'); W.dropStack(P, x); const ex = ITEMS[x.id].st > 1 && s.items.find(e => e.id === x.id); if (ex) ex.n += x.n; else s.items.push({ id: x.id, n: x.n, ...(x.mag !== undefined ? { mag: x.mag } : {}) }); }
        W.sver++; return;
      }
      case 'search': {
        const c = W.bags.find(b => b.id === v[0]) || this.M.containers.find(q => q.id === v[0]); if (!c || Math.hypot(c.x - P.x, c.z - P.z) > REACH + 2) return;
        const can = W.canSearch(P, c); if (!can.ok) return this.deny(P, can.why);
        W.search(P, c); if (!c.bag) W.noise(c.x, c.z, 9); W.sver++; return;
      }
      case 'repair': {
        const s = st(v[0]); if (!s) return;
        if (!W.count(P, 'hammer')) return this.deny(P, 'You need a hammer to repair');
        if (!W.removeItem(P, 'scrap', 1)) return this.deny(P, 'You need scrap metal to repair');
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.4); W.xp(P, 3, 'repair'); W.emit({ k: 'door2', x: s.x, z: s.z }); return;
      }
      case 'talk': { const q = npc(v[0]); if (!q || Math.hypot(q.x - P.x, q.z - P.z) > 6) return; const R = W.talk(P, q); if (R) W.emit({ k: 'reward', pid: P.id, R }); W.sver++; return; }
      case 'talkAct': {
        const q = npc(v[0]), x = v[1]; if (!q) return;
        if (x === 'accept') { W.accept(q, P); W.emit({ k: 'pinned', pid: P.id, q: q.id }); }
        else if (x === 'join') { if (!W.join(q)) this.deny(P, W.bed ? 'They aren’t ready to leave' : 'Build a bed first — your base is where your bed is'); }
        else if (x === 'hand') { const R = W.talk(P, q); if (R) W.emit({ k: 'reward', pid: P.id, R }); else this.deny(P, 'You don’t have what they asked for yet'); }
        W.sver++; return;
      }
      case 'breaker': { const r = W.flipBreaker(P); if (!r.ok) this.deny(P, r.why); return; }
      case 'door': { const s = st(v[0]); if (s && PIECES[s.type].door) { W.toggleDoor(s); W.sver++; } return; }
      case 'bed': {
        const s = st(v[0]); if (!s) return; W.bed = s; W.sver++;
        const c = W.canSleep(P);
        if (c.ok) { W.emit({ k: 'sleepStart' }); this.sleepAt = 0.9; this.sleeper = P.id; }
        else this.note(P, 'Bed set as your respawn point. ' + c.why);
        return;
      }
      case 'water': { const s = st(v[0]); if (s && s.water > 0) { const left = W.addItem(P, 'dirtywater', 1); if (!left) { s.water--; this.note(P, 'Rainwater (dirty — purify it or boil it)'); W.sver++; } else this.deny(P, 'Your suitcase is full'); } return; }
      case 'gen': { const s = st(v[0]); if (!s) return; if (W.removeItem(P, 'fuel', 1)) { s.fuel += CYCLE; this.note(P, 'Generator fuelled for a day', 'good'); W.emit({ k: 'door2', x: s.x, z: s.z }); W.sver++; } else this.deny(P, 'You need a jet fuel can'); return; }
      case 'wood': { const s = st(v[0]); if (!s) return; if (W.removeItem(P, 'wood', 1)) { s.fuel = Math.min(CYCLE * 1.5, s.fuel + CYCLE / 3); W.emit({ k: 'fireUp', x: s.x, z: s.z }); W.sver++; } else this.deny(P, 'You need a wood plank'); return; }
      case 'respawn': {
        if (!P.dead) return;
        if (v[0] === 'bed') { if (!W.respawn(P)) this.deny(P, 'There is nowhere to wake up'); }
        return;
      }
    }
  }

  // ------------------------------------------------------------------ networking
  onNet(ev, p) {
    if (this.ended) return;
    const W = this.world;
    if (this.mode === 'host') {
      let P = p && p.id ? W.players.get(p.id) : null;
      if (ev === 'hello') {
        if (!P) {
          if (W.players.size >= 4) { this.send('full', { to: p.id }); return; }
          const name = String(p.name || 'Survivor').slice(0, 16);
          P = newPlayer(p.id, name, p.av, false); W.setupPlayer(P);
          const saved = W.savedPlayers[name];
          if (saved) { Object.assign(P, saved, { name, av: p.av, dead: false, down: false, lightOn: false }); if (P.hp <= 0) P.hp = 50; }
          if (!saved || Math.hypot(P.x - this.me.x, P.z - this.me.z) > 400) { P.x = this.me.x + 3; P.z = this.me.z + 2; }
          this.nav.collide(P, PLAYER_R); P.tpN = 1;
          W.players.set(P.id, P);
          this.hud.toast(`${name} joined${saved ? ' (welcome back)' : ''}`, 'good');
          this.slowT = 0;
        }
        const G = this.guests.get(p.id) || {}; G.seen = performance.now(); this.guests.set(p.id, G);
        this.send('welcome', { to: p.id, mode: 'survival', x: P.x, z: P.z });
        this.sendMe(P);
        return;
      }
      if (!P) return;
      const G = this.guests.get(p.id); if (G) G.seen = performance.now();
      if (ev === 'in') {
        if (!P.down && !P.dead) {
          const nx = +p.x || 0, nz = +p.z || 0, dx = nx - P.x, dz = nz - P.z;
          if (Math.hypot(dx, dz) < 6) { P.x = nx; P.z = nz; W.pushMovables(P, dx, dz); } else { P.x = nx; P.z = nz; }
          P.y = +p.y || 0;
        }
        P.yaw = +p.yaw || 0; P.sprint = !!p.sp; P.walkPh = +p.ph || 0; P.moved = +p.mv || 0; P.useHeld = !!p.use;
        P.hold = typeof p.ho === 'string' ? p.ho : null; P.wkey = WEAPONS[p.w] ? p.w : 'pistol';
        if (Array.isArray(p.acts)) for (const a of p.acts.slice(0, 40)) if (Array.isArray(a) && a[0] === 'act' && a[1]) { try { this.doAct(P, String(a[1].a), Array.isArray(a[1].v) ? a[1].v : []); } catch (e) { console.warn(e); } }
      } else if (ev === 'bye' && !p.host) {
        W.stash(P); W.players.delete(p.id); this.guests.delete(p.id); this.hud.toast(`${P.name} left`); this.save();
      }
    } else if (this.mode === 'guest') {
      if (ev === 'welcome' && p.to === this.myId) {
        if (!this.welcomed) { this.welcomed = true; this.me.x = p.x; this.me.z = p.z; this.cam.follow(p.x, 0, p.z, 1, true); this.hud.toast('Joined the host’s airport', 'good'); }
      } else if (ev === 'full' && p.to === this.myId) this.app.leave('That room is full (4 players).');
      else if (ev === 'snap') {
        this.lastSnap = performance.now();
        if (!this.welcomed) return;
        W.applySnapS(p.s, this.myId);
        if (this.me.teleported) { this.me.teleported = false; this.cam.follow(this.me.x, 0, this.me.z, 1, true); }
        for (const e of p.ev || []) this.onEvent(e, true);
      } else if (ev === 'me' && p.to === this.myId) {
        const P = this.me, d = p.d;
        for (const k of ['inv', 'hotbar', 'hunger', 'thirst', 'xp', 'level', 'spts', 'skills', 'packs', 'battery', 'armor', 'recipes', 'lightOn']) if (d[k] !== undefined) P[k] = d[k];
        this.hud.refresh(this);
      } else if (ev === 'bye' && p.host) this.app.leave('The host ended the game.');
    }
  }
  sendMe(P) {
    this.send('me', { to: P.id, d: { inv: P.inv, hotbar: P.hotbar, hunger: r2(P.hunger), thirst: r2(P.thirst), xp: P.xp, level: P.level, spts: P.spts, skills: P.skills, packs: P.packs, battery: Math.round(P.battery), armor: Math.round(P.armor), recipes: P.recipes, lightOn: !!P.lightOn } });
  }
  netTick(dt) {
    const W = this.world;
    if (this.mode === 'guest') {
      if (!this.welcomed) { this.helloT = (this.helloT || 0) - dt; if (this.helloT <= 0) { this.helloT = 1; this.send('hello', { id: this.myId, name: this.name, av: this.av }); } }
      this.netT -= dt;
      if (this.netT <= 0 && this.welcomed) {
        this.netT = 1 / NET_IN_HZ; const P = this.me;
        this.send('in', { id: this.myId, x: r2(P.x), z: r2(P.z), y: r2(P.y), yaw: r2(P.yaw), sp: P.sprint ? 1 : 0, ph: r2(P.walkPh), mv: r2(P.moved), use: P.useHeld ? 1 : 0, ho: P.hold || null, w: P.wkey, acts: this.acts.splice(0) });
      }
      if (this.welcomed && performance.now() - this.lastSnap > 8000) this.app.leave('Lost the connection to the host.');
      else if (!this.welcomed && performance.now() - this.lastSnap > 120000) this.app.leave('Could not reach that room. Check the code and that the host is in the game.');
    } else if (this.mode === 'host') {
      this.snapT -= dt; this.slowT -= dt;
      if (this.snapT <= 0) {
        this.snapT = 1 / SNAP_HZ;
        const slow = this.slowT <= 0 || W.sver !== this.sentSver;
        if (slow) { this.slowT = 1; this.sentSver = W.sver; }
        this.send('snap', { s: W.snapS(slow), ev: this.outbox.splice(0) });
      }
      this.meT -= dt;
      if (this.meT <= 0) { this.meT = 1 / ME_HZ; for (const q of W.players.values()) if (q !== this.me) this.sendMe(q); }
      const now = performance.now();
      for (const [id, G] of this.guests) if (now - G.seen > 12000) { const P = W.players.get(id); this.guests.delete(id); if (P) { W.stash(P); W.players.delete(id); this.hud.toast(`${P.name} lost connection`); } }
    }
  }

  // ------------------------------------------------------------------ helpers
  held() { const P = this.me, u = P.hotbar[P.sel]; return u ? P.inv.find(i => i.uid === u) || null : null; }
  heldKind() { const it = this.held(); if (!it) return { kind: 'fists', melee: MELEE.fists, mkey: 'fists' }; const D = ITEMS[it.id]; return { it, D, kind: D.gun ? 'gun' : D.throw ? 'throw' : D.melee ? 'melee' : D.kind === 'light' ? 'light' : D.use ? 'use' : 'other', melee: D.melee ? MELEE[D.melee] : MELEE.fists, mkey: D.melee || 'fists' }; }
  syncHold() {
    const P = this.me, h = this.heldKind();
    if (h.kind === 'gun') { P.hold = null; P.wkey = h.D.gun; }
    else if (h.kind === 'fists' || h.kind === 'use' || h.kind === 'other') P.hold = 'fists';
    else P.hold = h.it.id === 'battery' ? 'fists' : h.it.id;
  }
  tip(html) { this.hud.stip(html); }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    const W = this.world, P = this.me;
    this.clock = (this.clock || 0) + dt;
    const paused = this.paused && this.mode === 'solo';
    if (!paused) {
      if (!P.dead && !P.down) this.control(dt); else { P.vx = P.vz = 0; P.useHeld = false; this.hud.setPrompt(null); }
      if (this.authority) {
        W.paused = false; W.update(dt * (this.sleepFade > 0 && this.mode === 'solo' ? 0 : 1));
        if (this.sleepAt > 0 && (this.sleepAt -= dt) <= 0) { const S = W.players.get(this.sleeper) || P, r = W.sleep(S); if (!r.ok) { W.emit({ k: 'sleepFail' }); this.deny(S, r.why); } this.save(); }
      } else this.replicaTick(dt);
      if (this.craftJob) { this.craftJob.t += dt; if (this.craftJob.t >= this.craftJob.T) { const R = this.craftJob.R; this.craftJob = null; this.act('craft', R.id); this.hud.refresh(this); } }
      this.saveT -= dt; if (this.saveT <= 0) { this.saveT = 30; this.save(); }
      while (this.tips.length && this.clock > this.tips[0][0]) this.tip(this.tips.shift()[1]);
    }
    const evs = this.authority ? W.ev.splice(0) : [];
    for (const e of evs) { this.onEvent(e, false); if (this.mode === 'host') this.outbox.push(e); }
    if (this.mode !== 'solo') this.netTick(dt);
    // camera
    const ads = P.ads && !P.dead && this.heldKind().kind === 'gun';
    const lead = ads ? 0.22 : 0.1, maxL = ads ? 12 : 6;
    let lx = (this.aimPt[0] - P.x) * lead, lz = (this.aimPt[2] - P.z) * lead; const ll = Math.hypot(lx, lz); if (ll > maxL) { lx *= maxL / ll; lz *= maxL / ll; }
    this.leadX = (this.leadX || 0) + (lx - (this.leadX || 0)) * Math.min(1, dt * 4); this.leadZ = (this.leadZ || 0) + (lz - (this.leadZ || 0)) * Math.min(1, dt * 4);
    this.cam.follow(P.x + this.leadX, 0, P.z + this.leadZ, dt);
    const zt = this.build ? 1.12 : ads ? 0.92 : 1;
    this.cam.zoom += (zt * (this.app.settings.camDist || 1) - this.cam.zoom) * Math.min(1, dt * 5);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 3);
    this.snd.listener = { x: P.x, z: P.z, yaw: this.cam.yaw };
    const hunting = W.zombies.filter(z => !z.dead && (this.authority ? (z.state === 'chase' || z.state === 'horde') : true) && Math.hypot(z.x - P.x, z.z - P.z) < (this.authority ? 50 : 30)).length;
    this.snd.setIntensity(Math.min(1, (W.night ? 0.25 : 0) + hunting / 10));
  }
  // guests: animation clocks between snapshots
  replicaTick(dt) { for (const z of this.world.zombies) z.t = (z.t || 0) + dt; for (const p of this.world.players.values()) if (p !== this.me) p.swingT = Math.max(0, (p.swingT || 0) - dt); }
  // the light of the moment: day, golden dusk, dark night with flashlights, campfires and flood lights
  lighting() {
    const W = this.world, P = this.me, day = W.daylight(), c = W.clock;
    const night = 1 - day, dusk = c < DAY_LEN ? Math.max(0, 1 - Math.abs(c - (DAY_LEN - 60)) / 140) + Math.max(0, 1 - c / 90) * 0.7 : Math.max(0, 1 - (c - DAY_LEN) / 50) * 0.6;
    const S = skillStats(P), eyes = S.nightEyes ? 0.35 : 0;
    const sunA = Math.PI * Math.min(1, c / DAY_LEN), sunDir = norm([-Math.cos(sunA) * 0.7, 0.25 + Math.sin(sunA) * 0.7, 0.42]);
    const L = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const nightK = Math.max(0, night - eyes * night);
    const light = {
      sunDir: night > 0.6 ? norm([0.3, 0.8, -0.4]) : sunDir,
      sunCol: L(L([1.0, 0.95, 0.86], [1.0, 0.62, 0.38], Math.min(1, dusk)), [0.16, 0.2, 0.32], nightK),
      skyAmb: L([0.5, 0.55, 0.62], [0.1, 0.12, 0.2], nightK), gndAmb: L([0.32, 0.31, 0.29], [0.06, 0.06, 0.08], nightK),
      skyTop: L(L([0.32, 0.55, 0.86], [0.2, 0.17, 0.36], Math.min(1, dusk)), [0.02, 0.025, 0.06], nightK),
      skyBot: L(L([0.72, 0.82, 0.92], [0.9, 0.5, 0.36], Math.min(1, dusk)), [0.05, 0.05, 0.1], nightK),
      fogCol: L(L([0.66, 0.72, 0.8], [0.55, 0.38, 0.36], Math.min(1, dusk)), [0.025, 0.03, 0.05], nightK),
      fogNear: 120 - nightK * 70, fogFar: 320 - nightK * 190,
      night: nightK * 0.9, lights: nightK * 0.8, dusk: Math.min(1, dusk) * (1 - nightK) * 0.9,
    };
    // lamp 0: your flashlight (or torch); lamp 1: the nearest fire / flood light / molotov / teammate's flashlight
    const lamps = new Float32Array(8), k = [0, 0];
    if (!P.dead && (P.lightOn || P.hold === 'torch')) { const off = P.hold === 'torch' ? 1.5 : 7; lamps[0] = P.x; lamps[1] = P.z; lamps[2] = Math.sin(P.yaw) * off; lamps[3] = Math.cos(P.yaw) * off; k[0] = (P.hold === 'torch' ? 0.8 : 1.05) * Math.max(0.25, nightK); }
    let best = null, bd = 90;
    for (const s of W.structs) { const D = PIECES[s.type]; if (!((D.fire && s.fuel > 0) || (D.light && s.lit))) continue; const d = Math.hypot(s.x - this.cam.tx, s.z - this.cam.tz); if (d < bd) { bd = d; best = s; } }
    for (const f of W.fires) { const d = Math.hypot(f.x - this.cam.tx, f.z - this.cam.tz); if (d < bd) { bd = d; best = f; } }
    for (const q of W.players.values()) { if (q === P || q.dead || !(q.lightOn || q.hold === 'torch')) continue; const d = Math.hypot(q.x - this.cam.tx, q.z - this.cam.tz); if (d < bd) { bd = d; best = { x: q.x, z: q.z, mate: q }; } }
    if (best) {
      const isLight = best.type === 'light', mate = best.mate, yaw = mate ? mate.yaw : (best.rot || 0) * Math.PI / 2, off = mate ? 7 : 6;
      lamps[4] = best.x; lamps[5] = best.z; lamps[6] = isLight || mate ? Math.sin(yaw) * off : 0; lamps[7] = isLight || mate ? Math.cos(yaw) * off : 0;
      k[1] = (isLight ? 1.3 : mate ? 1.0 : 0.95 + Math.sin(performance.now() / 70) * 0.08) * Math.max(0.3, nightK);
    }
    return { light, lamps: { data: lamps, k } };
  }
  drawOpts() {
    const { light, lamps } = this.lighting();
    return { light, lamps, surv: { me: this.me, ghost: this.build && this.build.g ? this.build.g : null }, shadows: this.app.settings.shadows && light.night < 0.7 };
  }

  // ------------------------------------------------------------------ the local player
  control(dt) {
    const P = this.me, inp = this.inp, cam = this.cam, W = this.world, S = skillStats(P);
    if (this.lockT > 0) { this.lockT -= dt; P.vx = P.vz = 0; P.moved = 0; return; }
    const ui = this.ui, frozen = ui && ui !== 'pass';
    P.shotT = Math.max(0, P.shotT - dt); P.meleeT = Math.max(0, P.meleeT - dt); P.swingT = Math.max(0, (P.swingT || 0) - dt);
    if (inp.btn[1] && inp.dragX) cam.yaw -= inp.dragX * 0.005;
    this.menuKeys();
    // ---- aim
    const ray = cam.ray(inp.mx, inp.my);
    let best = null;
    for (const z of W.zombies) { if (z.dead) continue; const h = rayZombie(ray.o, ray.d, z, 2000); if (h && (!best || h.t < best.t)) best = h; }
    let aim;
    if (best) aim = [ray.o[0] + ray.d[0] * best.t, ray.o[1] + ray.d[1] * best.t, ray.o[2] + ray.d[2] * best.t];
    else { const g = cam.plane(ray, 1.4) || [P.x + Math.sin(P.yaw) * 10, 1.4, P.z + Math.cos(P.yaw) * 10]; aim = [g[0], MUZZLE_Y + P.y, g[2]]; }
    this.aimPt = aim; this.ground = cam.plane(ray, 0); this.aimOnZombie = best;
    if (!frozen) { const ax = aim[0] - P.x, az = aim[2] - P.z; if (Math.hypot(ax, az) > 0.6) P.yaw = turnTo(P.yaw, Math.atan2(ax, az), dt * 30); }
    // ---- movement
    const mvIn = frozen ? { x: 0, y: 0 } : inp.moveAxis();
    const f = cam.forward(), r = cam.right();
    const wx = r[0] * mvIn.x + f[0] * mvIn.y, wz = r[1] * mvIn.x + f[1] * mvIn.y;
    const moving = Math.hypot(wx, wz) > 0.01;
    const hk = this.heldKind();
    P.ads = !frozen && !this.build && inp.btn[2] && hk.kind === 'gun';
    const wantSprint = !frozen && (inp.down('ShiftLeft') || inp.down('ShiftRight')) && moving && !P.ads;
    if (P.stamina <= 0.01) this.stamLock = true; if (this.stamLock && P.stamina > 0.3) this.stamLock = false;
    P.sprint = wantSprint && !this.stamLock;
    const hungry = P.hunger <= 0 || P.thirst <= 0;
    if (P.sprint) { P.stamina = Math.max(0, P.stamina - dt / (6 * S.stam)); this.stamRest = 0; }
    else { this.stamRest = (this.stamRest || 0) + dt; if (this.stamRest > 0.8) P.stamina = Math.min(1, P.stamina + dt * (hungry ? 0.1 : 0.22)); }
    const over = W.weight(P) > W.maxWeight(P), maxHp = P.maxHp || S.maxHp;
    const speed = WALK * (P.ads ? 0.6 : 1) * (P.sprint ? SPRINT : 1) * (over ? 0.55 : 1) * (P.hp < maxHp * 0.25 ? 0.85 : 1);
    const k = 1 - Math.exp(-dt * (moving ? 13 : 17));
    P.vx += (wx * speed - P.vx) * k; P.vz += (wz * speed - P.vz) * k;
    if (!moving && Math.hypot(P.vx, P.vz) < 0.15) { P.vx = 0; P.vz = 0; }
    const ox = P.x, oz = P.z;
    P.x += P.vx * dt; P.z += P.vz * dt;
    // the floor under you: the ground, a watch platform or upper floor (2.4 up), or somewhere on a flight of stairs
    const floorY = W.supportAt(P.x, P.z, P.y);
    if (!frozen && inp.pressed('Space') && P.y <= floorY + 0.001) P.vy = 10.5;
    if (P.vy > 0 || P.y > floorY + 0.02) { P.vy -= GRAV * dt; P.y = Math.max(floorY, P.y + P.vy * dt); if (P.y === floorY) P.vy = 0; }
    else { P.y = floorY; P.vy = 0; }
    if (this.authority && P.y < 0.5) W.pushMovables(P, P.x - ox, P.z - oz);
    this.nav.collide(P, PLAYER_R, true);
    for (const z of W.zombies) {
      if (z.dead || P.y > 1.2) continue;
      const qx = P.x - z.x, qz = P.z - z.z, d = Math.hypot(qx, qz), m = PLAYER_R + ZOMBIE_R * 0.9 * (z.scale || 1);
      if (d < m && d > 1e-4) { P.x += qx / d * (m - d) * 0.8; P.z += qz / d * (m - d) * 0.8; }
    }
    this.nav.collide(P, PLAYER_R, true);
    const sp = Math.hypot(P.vx, P.vz);
    P.moved = Math.min(1, sp / 6); P.walkPh += sp * dt * 0.42;
    if (this.authority && P.sprint && Math.random() < dt * 2) W.noise(P.x, P.z, 18);
    // ---- hotbar
    if (!frozen || ui === 'inv') {
      for (let i = 0; i < 6; i++) if (inp.pressed('Digit' + (i + 1)) && ui !== 'inv' && !this.build) this.select(i);
      if (!frozen && !this.build && inp.wheel) this.select((P.sel + (inp.wheel > 0 ? 1 : -1) + 6) % 6);
    }
    this.syncHold();
    if (inp.pressed('KeyL') && !frozen) this.toggleLight();
    if (this.build) this.buildControl(dt);
    else if (!frozen) this.useHeld(dt, hk, moving);
    this.inter = frozen ? null : this.findInteract();
    this.interactControl(dt);
    const Z = zoneAt(this.M, P.x, P.z);
    if (Z && Z.name !== this.zoneName) { this.zoneName = Z.name; this.hud.zone(Z.name + ['', '', ' · risky', ' · dangerous'][Z.danger || 1]); }
  }
  select(i) { const P = this.me; if (P.sel === i) return; P.sel = i; P.reloadT = 0; P.fireCd = 0.25; this.snd.click(); this.hotbarT = 2.5; const it = this.held(); this.hud.holdName(it ? ITEMS[it.id].name : 'Fists'); }
  toggleLight() {
    const P = this.me;
    if (!this.world.count(P, 'flashlight')) { this.hud.toast('No flashlight', 'bad'); this.snd.denied(); return; }
    const on = !P.lightOn; if (!this.authority) P.lightOn = on;   // a guest sees it at once; the host confirms
    this.act('light', on); this.snd.click();
  }
  // ---- attacking with whatever is in your hands
  useHeld(dt, hk, moving) {
    const P = this.me, inp = this.inp, W = this.world;
    if (inp.btnHit[0]) this.fireBuf = 0.14; else this.fireBuf = Math.max(0, (this.fireBuf || 0) - dt);
    P.fireCd = Math.max(0, P.fireCd - dt);
    if (hk.kind === 'gun') {
      const it = hk.it, WD = WEAPONS[hk.D.gun], ammoId = hk.D.ammo;
      if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { P.reloadT = 0; if (!this.authority) { const take = Math.min(WD.mag - it.mag, W.count(P, ammoId)); it.mag += take; } this.act('reload', it.uid); this.snd.reloadDone(); } }
      if (inp.pressed('KeyR')) this.reloadGun(it, WD, ammoId);
      const trigger = !P.sprint && (WD.auto ? inp.btn[0] : this.fireBuf > 0);
      if (trigger && P.fireCd <= 0 && P.reloadT <= 0) {
        if (it.mag > 0) {
          this.fireBuf = 0; P.fireCd = 60 / WD.rpm; P.shotT = 0.09;
          const o = [P.x, MUZZLE_Y + P.y, P.z];
          let d0 = [this.aimPt[0] - o[0], this.aimPt[1] - o[1], this.aimPt[2] - o[2]];
          if (Math.hypot(d0[0], d0[2]) < 1.5) d0 = [Math.sin(P.yaw), 0, Math.cos(P.yaw)];
          const l = Math.hypot(...d0); d0 = d0.map(v => v / l);
          const spread = (P.ads ? WD.adsSpread : WD.spread) * (moving ? 1.3 : 1);
          const dirs = []; for (let i = 0; i < (WD.pellets || 1); i++) dirs.push(jitter(d0, spread));
          this.cam.shake = Math.min(1.2, this.cam.shake + WD.shake * 0.35); this.hud.spreadKick(WD.shake);
          if (this.authority) this.act('shot', it.uid, o, dirs);
          else { it.mag--; this.act('shot', it.uid, o.map(r2), dirs.map(d => d.map(r3))); this.predictShot(o, dirs, hk.D.gun); }
          if (it.mag === 0 && W.count(P, ammoId)) setTimeout(() => { if (!this.ended && this.held() === it) this.reloadGun(it, WD, ammoId); }, 160);
        } else if (W.count(P, ammoId)) this.reloadGun(it, WD, ammoId);
        else if (inp.btnHit[0]) { this.snd.dry(); this.hud.toast(`No ${ITEMS[ammoId].name.toLowerCase()} — loot or craft some`, 'bad'); }
      }
      return;
    }
    if (hk.kind === 'throw') {
      if (this.fireBuf > 0 && P.fireCd <= 0) {
        const it = hk.it, aim = this.aimPt;
        const tx = aim[0] - P.x, tz = aim[2] - P.z, dist = Math.min(30, Math.max(4, Math.hypot(tx, tz))), ang = Math.atan2(tx, tz);
        const T = 0.45 + dist / 30 * 0.55, o = [P.x + Math.sin(ang) * 1.2, 3.2 + P.y, P.z + Math.cos(ang) * 1.2];
        const v = [Math.sin(ang) * dist / T, (0.3 - o[1]) / T + 0.5 * 38 * T, Math.cos(ang) * dist / T];
        P.fireCd = 0.7; P.swingT = 0.35; this.fireBuf = 0;
        this.act('throw', it.uid, o.map(r2), v.map(r2));
        if (!this.authority) this.snd.thrown();
      }
      return;
    }
    const Wm = hk.melee || MELEE.fists;
    if (((this.fireBuf > 0 && hk.kind !== 'use') || inp.pressed('KeyV')) && P.meleeT <= 0) {
      if (P.stamina < Wm.stam * 0.5) { this.hud.toast('Too tired to swing', 'bad'); this.fireBuf = 0; return; }
      P.stamina = Math.max(0, P.stamina - Wm.stam); this.stamRest = 0;
      P.meleeT = Wm.cd * (P.stamina < 0.15 ? 1.5 : 1); P.swingT = 0.35; this.fireBuf = 0;
      this.act('melee', hk.mkey, r2(P.yaw));
      if (!this.authority) this.snd.melee(false);
    }
    if (hk.kind === 'use' && this.fireBuf > 0) { this.fireBuf = 0; this.useItem(hk.it); }
  }
  reloadGun(it, WD, ammoId) {
    const P = this.me;
    if (P.reloadT > 0 || it.mag >= WD.mag) return;
    if (!this.world.count(P, ammoId)) { this.snd.dry(); this.hud.toast(`No ${ITEMS[ammoId].name.toLowerCase()}`, 'bad'); return; }
    P.reloadT = WD.reload * skillStats(P).reload; this.snd.reload(ITEMS[it.id].gun);
  }
  useItem(it) {
    const D = ITEMS[it.id];
    if (D.kind === 'light' && it.id === 'flashlight') return this.toggleLight();
    if (!D.use) { this.hud.toast(`${D.name} can’t be used like that`, 'bad'); return; }
    this.act('use', it.uid);
  }

  // ------------------------------------------------------------------ build mode (X)
  buildControl(dt) {
    const B = this.build, inp = this.inp, W = this.world, P = this.me;
    if (inp.wheel) { B.i = (B.i + (inp.wheel > 0 ? 1 : -1) + PIECE_ORDER.length) % PIECE_ORDER.length; this.snd.click(); this.hud.refresh(this); }
    for (let i = 0; i < 9; i++) if (inp.pressed('Digit' + (i + 1))) { B.i = i; this.hud.refresh(this); }
    if (inp.pressed('Digit0')) { B.i = 9; this.hud.refresh(this); }
    if (inp.pressed('KeyR')) { B.rot = (B.rot + 1) % 4; this.snd.click(); }
    const type = PIECE_ORDER[B.i], lv = W.levelFor(P, type), g = (lv ? this.cam.plane(this.cam.ray(this.inp.mx, this.inp.my), 2.4) : this.ground) || [P.x, 0, P.z];
    let gx = g[0], gz = g[2];
    const dx = gx - P.x, dz = gz - P.z, dl = Math.hypot(dx, dz); if (dl > 8.5) { gx = P.x + dx / dl * 8.5; gz = P.z + dz / dl * 8.5; }
    const D = PIECES[type], snap = D.w >= 4 ? 2 : 1;
    let x = Math.round(gx / snap) * snap, z = Math.round(gz / snap) * snap;
    if (D.w >= 4 && D.d < 2) { if (B.rot % 2 === 0) { x = Math.round(gx / 4) * 4 + 2; z = Math.round(gz / 4) * 4; } else { z = Math.round(gz / 4) * 4 + 2; x = Math.round(gx / 4) * 4; } }
    const c = W.canPlace(P, type, x, z, B.rot, lv);
    B.g = { type, x, z, rot: B.rot, ok: c.ok, why: c.why, lv };
    if (inp.btnHit[0] && !this.overUi) {
      if (c.ok) { this.act('place', type, x, z, B.rot, lv); this.snd.door(); this.view.fx.burst('dust', x, 0.5, z, 12, 4, 0.8, 4, 1); this.hud.refresh(this); }
      else { this.snd.denied(); this.hud.toast(c.why, 'bad'); }
    }
    if (inp.btnHit[2] || inp.pressed('Escape')) { this.setUi(null); this.build = null; this.inp.hit.delete('Escape'); this.hud.refresh(this); }
  }

  // ------------------------------------------------------------------ menus
  menuKeys() {
    const inp = this.inp, P = this.me;
    const tog = (code, id) => { if (inp.pressed(code)) { this.setUi(this.ui === id ? null : id); return true; } return false; };
    if (this.ui === 'dead') return;
    if (this.ui === 'talk' || this.ui === 'chest') { if (inp.pressed('Escape') || inp.pressed('Tab')) { inp.hit.delete('Escape'); this.setUi(null); } return; }
    if (inp.pressed('KeyX')) { this.build = this.build ? null : { i: 0, rot: 0 }; this.setUi(this.build ? 'build' : null); if (!this.build) this.ui = null; this.snd.click(); return; }
    if (tog('Tab', 'inv') || tog('KeyB', 'pass') || tog('KeyC', 'craft') || tog('KeyK', 'skills') || tog('KeyM', 'map')) { this.build = null; this.snd.click(); return; }
    if (this.ui && this.ui !== 'build' && inp.pressed('Escape')) { inp.hit.delete('Escape'); this.setUi(null); }
    if (this.ui === 'inv' && this.hud.hoverUid) {
      const it = P.inv.find(i => i.uid === this.hud.hoverUid);
      if (it) {
        if (inp.pressed('KeyE')) { inp.hit.delete('KeyE'); this.useItem(it); }
        else if (inp.pressed('KeyG')) this.dropItem(it);
        else if (inp.pressed('KeyF')) this.giveItem(it);
        else for (let i = 0; i < 6; i++) if (inp.pressed('Digit' + (i + 1))) { P.hotbar = P.hotbar.map(u => (u === it.uid ? null : u)); P.hotbar[i] = it.uid; this.act('hot', it.uid, i); this.snd.click(); this.hud.refresh(this); }
      }
    }
  }
  setUi(id, data) {
    if (id !== 'build') this.build = null;
    this.ui = id; this.uiData = data || null; this.hud.openUi(id, this);
  }
  dropItem(it) { this.act('drop', it.uid); this.snd.click(); }
  giveItem(it) { this.act('give', it.uid); this.snd.click(); }
  startCraft(R) {
    const st = this.world.recipeState(this.me, R);
    if (!st.ok) { this.snd.denied(); this.hud.toast(st.why, 'bad'); return; }
    if (this.craftJob) return;
    this.craftJob = { R, t: 0, T: (R.t || 2) * skillStats(this.me).craft }; this.snd.click();
  }
  learn(branch, idx) { if (this.world.canLearn(this.me, branch, idx)) { this.act('learn', branch, idx); this.snd.perk(); this.hud.refresh(this); this.save(); } else this.snd.denied(); }
  moveChest(fromChest, idx) { const s = this.uiData; if (!s || !s.items) return; this.act('chest', s.id, fromChest ? 1 : 0, idx); this.snd.click(); }
  // ------------------------------------------------------------------ interactions
  findInteract() {
    const P = this.me, W = this.world;
    let best = null, bd = 1e9;
    const consider = (d, o) => { if (d < bd) { bd = d; best = o; } };
    for (const q of W.players.values()) if (q !== P && q.down && Math.hypot(q.x - P.x, q.z - P.z) < 3.6) return { kind: 'revive', p: q };
    for (const q of W.npcs) { if (q.state === 'dead' || q.state === 'tobase') continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 4) consider(d - 1, { kind: 'npc', q }); }
    for (const s of W.structs) {
      const [x0, z0, x1, z1] = W.footprint(s.type, s.x, s.z, s.rot), nx = Math.max(x0, Math.min(P.x, x1)), nz = Math.max(z0, Math.min(P.z, z1)), d = Math.hypot(P.x - nx, P.z - nz);
      if (d > 2.6 || Math.abs((s.lv ? 2.4 : 0) - (P.y || 0)) > 1.8) continue;
      const D = PIECES[s.type];
      if (D.door || D.bed || D.chest || D.fire || D.bench || D.collector || D.gen) consider(d, { kind: 'struct', s });
      else if (s.hp < s.maxHp && skillStats(P).repair) consider(d + 0.5, { kind: 'repair', s });
    }
    for (const b of W.bags) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < 2.8) consider(d - 0.5, { kind: 'search', c: b }); }
    const br = this.M.places.breaker; if (br && Math.hypot(br[0] - P.x, br[1] - P.z) < 3.5) consider(Math.hypot(br[0] - P.x, br[1] - P.z), { kind: 'breaker' });
    if (!best || bd > 1) for (const c of this.M.containers) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < REACH) consider(d + 0.2, { kind: 'search', c }); }
    return best;
  }
  promptFor(it) {
    const W = this.world, P = this.me;
    if (it.kind === 'revive') return `Hold <b>E</b> to revive <b>${esc(it.p.name)}</b> (${Math.max(0, Math.ceil(it.p.bleed || 0))}s)`;
    if (it.kind === 'npc') { const q = it.q, m = W.activeMission(q); return `<b>E</b> Talk to <b>${esc(q.def.name)}</b>${q.state === 'hidden' ? '' : ' · ' + esc(q.def.title)}${m && q.ready ? ' <span class="good">· job done!</span>' : ''}`; }
    if (it.kind === 'breaker') return W.power ? 'The breaker is on' : '<b>E</b> Flip the main breaker';
    if (it.kind === 'repair') return `Hold <b>E</b> to repair the ${PIECES[it.s.type].name.toLowerCase()} (needs a hammer, uses 1 scrap)`;
    if (it.kind === 'search') {
      const c = it.c, name = c.bag ? (c.deathBag ? 'Dropped bag (someone died here)' : 'Dropped bag') : CONTAINER_NAMES[c.kind] || 'Container', can = W.canSearch(P, c);
      if (!can.ok) return `${esc(name)} · <span class="bad">${esc(can.why)}</span>`;
      return `Hold <b>E</b> to search · <b>${esc(name)}</b>${c.locked ? ' <span class="bad">(locked)</span>' : ''}`;
    }
    const s = it.s, D = PIECES[s.type];
    if (D.door) return `<b>E</b> ${s.open ? 'Close' : 'Open'} the door`;
    if (D.bed) return W.canSleep(P).ok ? '<b>E</b> Sleep until morning' : '<b>E</b> Bed · you wake up here if you die';
    if (D.chest) return `<b>E</b> Open the storage chest (${(s.items || []).length} stacks)`;
    if (D.fire) return s.fuel > 0 ? `<b>E</b> Cook · <b>F</b> add wood (${Math.ceil(s.fuel / 60)} min of fire left)` : '<b>F</b> Add wood to light the campfire';
    if (D.bench) return '<b>E</b> Use the workbench';
    if (D.collector) return s.water > 0 ? `<b>E</b> Take water (${s.water})` : 'Water collector · collecting rain…';
    if (D.gen) return `<b>E</b> ${s.fuel > 0 ? 'Add fuel' : 'Fuel the generator'} (${Math.ceil(s.fuel / CYCLE * 24)} h left)`;
    return D.name;
  }
  interactControl(dt) {
    const it = this.inter, inp = this.inp, P = this.me, W = this.world;
    let prog = null;
    P.useHeld = !!(it && it.kind === 'revive' && inp.down('KeyE'));
    if (it && it.kind === 'revive') prog = it.p.revT || 0;
    if (it && (it.kind === 'search' || it.kind === 'repair')) {
      const key = it.kind === 'search' ? it.c : it.s;
      const can = it.kind === 'search' ? W.canSearch(P, it.c) : { ok: true };
      if (inp.down('KeyE') && can.ok) {
        if (this.searchOn !== key) { this.searchOn = key; this.searchT = 0; }
        const T = it.kind === 'search' ? (it.c.bag ? 1 : W.searchTime(P, it.c)) : 2.5;
        this.searchT += dt; prog = this.searchT / T;
        if (Math.random() < dt * 3) this.snd.click();
        if (this.searchT >= T) {
          this.searchOn = null; this.searchT = 0;
          if (it.kind === 'search') { this.act('search', it.c.id); if (!this.authority) { if (!it.c.bag) { it.c.empty = true; it.c.refillAt = W.total + CYCLE * 2; } else W.bags = W.bags.filter(b => b !== it.c); } }
          else this.act('repair', it.s.id);
        }
      } else if (this.searchOn === key) { this.searchOn = null; this.searchT = 0; }
    } else { this.searchOn = null; this.searchT = 0; }
    if (it && inp.pressed('KeyE') && it.kind !== 'revive') this.interact(it);
    if (it && it.kind === 'struct' && PIECES[it.s.type].fire && inp.pressed('KeyF')) this.act('wood', it.s.id);
    this.hud.setPrompt(it ? this.promptFor(it) : null, prog);
  }
  interact(it) {
    if (it.kind === 'npc') { this.act('talk', it.q.id); this.setUi('talk', it.q); this.snd.click(); return; }
    if (it.kind === 'breaker') { this.act('breaker'); return; }
    if (it.kind !== 'struct') return;
    const s = it.s, D = PIECES[s.type];
    if (D.door) this.act('door', s.id);
    else if (D.bed) this.act('bed', s.id);
    else if (D.chest) this.setUi('chest', s);
    else if (D.fire) { if (s.fuel > 0) this.setUi('craft'); else this.hud.toast('Add wood with F to light it', 'bad'); }
    else if (D.bench) this.setUi('craft');
    else if (D.collector) this.act('water', s.id);
    else if (D.gen) this.act('gen', s.id);
  }
  talkAction(a) {
    const q = this.uiData; if (!q) return;
    if (a === 'bye') { this.setUi(null); return; }
    if (a === 'accept') this.missionPin = q.id;
    this.act('talkAct', q.id, a); this.snd.click();
  }
  respawnChoice(a) {
    const P = this.me;
    if (a === 'bed') { this.act('respawn', 'bed'); this.setUi(null); return; }
    if (this.mode === 'guest') { this.app.leave('You left the game.'); return; }
    clearSave(); this.app.newSurvival();
    void P;
  }

  // ------------------------------------------------------------------ events -> effects (survival ones; the rest go to Session)
  onEvent(e, remote) {
    const W = this.world, snd = this.snd, fx = this.view.fx, hud = this.hud, me = this.myId;
    const mine = !e.pid || e.pid === me;
    switch (e.k) {
      case 'looted': if (!mine) return; if (!e.items.length) { hud.toast('Nothing useful', ''); snd.click(); } else { hud.lootList(e.items); snd.buy(); } if (e.full) hud.toast('Suitcase full — the rest is in a bag on the floor', 'bad'); hud.refresh(this); return;
      case 'xp': if (mine) hud.xp(e.n); return;
      case 'levelup': if (mine) { snd.perk(); hud.toast(`Level ${e.level}! +1 skill point — press K`, 'good'); } return;
      case 'skill': case 'built': case 'bagdrop': case 'cooked': return;
      case 'deny': if (mine) { snd.denied(); hud.toast(e.why, 'bad'); } return;
      case 'note': if (mine) hud.toast(e.msg, e.kind || ''); return;
      case 'reward': if (mine) hud.rewardLine(e.R); return;
      case 'pinned': if (mine) this.missionPin = e.q; return;
      case 'gave': if (e.pid === me) { hud.toast(`Gave ${e.toName} ${ITEMS[e.id].name}${e.n > 1 ? ' ×' + e.n : ''}`, 'good'); snd.click(); } else if (e.to === me) { hud.toast(`${e.fromName} gave you ${ITEMS[e.id].name}${e.n > 1 ? ' ×' + e.n : ''}`, 'good'); snd.buy(); } return;
      case 'crafted': if (mine) { hud.toast(`Crafted ${ITEMS[e.id].name}${e.n > 1 ? ' ×' + e.n : ''}`, 'good'); snd.buy(); } return;
      case 'structHit': if (Math.random() < 0.4) { snd.melee(true); fx.burst('dust', e.x, 1.5, e.z, 5, 3, 0.5, 4); } return;
      case 'structGone': snd.boom(e.x, e.z); fx.burst('dust', e.x, 1.5, e.z, 30, 6, 1.2, 4, 2); if (e.why === 'broken') hud.toast(`A ${PIECES[e.type].name.toLowerCase()} was destroyed!`, 'bad'); return;
      case 'door2': snd.door(); return;
      case 'fireUp': snd.door(); fx.burst('ember', e.x, 1, e.z, 10, 3, 0.8); return;
      case 'used': { const D = ITEMS[e.id]; if (D.kind === 'med') fx.burst('heal', e.x ?? this.me.x, 2.5, e.z ?? this.me.z, 10, 2, 0.8, -1); if (mine) snd.buy(); return; }
      case 'battery': if (mine) { this.me.lightOn = false; hud.toast('The flashlight died — use batteries (Tab, E)', 'bad'); } return;
      case 'armorBroke': if (mine) hud.toast('Your armor fell apart', 'bad'); return;
      case 'nightfall': snd.roundStart(); hud.banner('NIGHT ' + e.day, 'They are coming. Find shelter or hold your base.'); hud.toast('Night falls — hordes roam until dawn', 'bad'); this.save(); return;
      case 'dawn': snd.roundEnd(); hud.banner('DAY ' + e.day, 'You made it through the night.'); this.save(); return;
      case 'sleepStart': this.sleepFade = 1; hud.sleep(true); return;
      case 'sleepFail': this.sleepFade = 0; hud.sleep(false); return;
      case 'slept': this.sleepFade = 0; hud.sleep(false); hud.toast(`You slept until morning. Day ${e.day}.`, 'good'); return;
      case 'horde': hud.toast(e.base ? 'A horde is heading for the base!' : 'You hear a horde nearby…', 'bad'); snd.sting && snd.sting(); return;
      case 'down':
        if (e.id === me) { snd.down(); hud.toast(W.players.size > 1 ? 'You are down! A teammate can revive you with E' : 'You are down!', 'bad'); }
        else hud.toast(`${e.name} is down — hold E next to them to revive`, 'bad');
        return;
      case 'revived': if (e.id === me) hud.toast(`${e.byName} got you back on your feet`, 'good'); else if (e.by === me) hud.toast(`You revived ${e.name}`, 'good'); else hud.toast(`${e.name} is back up`, 'good'); return;
      case 'pdeath':
        if (e.id === me) { snd.over(); hud.toast('You died', 'bad'); setTimeout(() => { if (!this.ended && this.me.dead) this.setUi('dead', { bed: !!W.bed, mates: W.standingPlayers ? W.plist.some(q => q !== this.me && !q.dead && !q.down) : false }); }, 1600); }
        else hud.toast(`${e.name} died — their things are in a red bag`, 'bad');
        return;
      case 'respawned': if (e.id === me) { this.setUi(null); this.cam.follow(this.me.x, 0, this.me.z, 1, true); hud.toast(W.bed ? 'You wake up at the bed. Your stuff is in a bag where you fell.' : 'You come to next to your friends. Your stuff is in a bag where you fell.', 'bad'); this.save(); } return;
      case 'met': hud.toast(`Found ${e.name}`, 'good'); return;
      case 'mission': hud.toast(`New job: ${e.text}`, 'good'); return;
      case 'missionReady': hud.toast(`${e.name}’s job is done — go back and talk to them`, 'good'); return;
      case 'missionDone': snd.perk(); hud.toast(`${e.name}: job complete!${e.pid !== me && e.by ? ' (' + e.by + ')' : ''}`, 'good'); this.save(); return;
      case 'joined': hud.toast(`${e.name} is heading to the base`, 'good'); this.save(); return;
      case 'npcDied': hud.toast(`${e.name} was killed`, 'bad'); return;
      case 'npcWoke': hud.toast(`${e.name} wakes up — zombies near the base!`, 'bad'); return;
      case 'npcHungry': hud.toast(`${e.name} went hungry — put food and water in a base chest`, 'bad'); return;
      case 'scavenged': hud.toast(`${e.name} brought back ${e.n} things to the chest`, 'good'); return;
      case 'needBed': if (mine) hud.toast('Build a bed first: that is your base', 'bad'); return;
      case 'power': snd.perk(); hud.toast('The lights hum back on at the maintenance hangar', 'good'); return;
      case 'fire': snd.boom(e.x, e.z); fx.burst('fire', e.x, 0.5, e.z, 30, 6, 0.8, 0, 3); return;
      case 'glass': snd.melee(true); fx.burst('spark', e.x, 0.5, e.z, 10, 6, 0.3, 20); return;
      case 'hurt': if (e.id === me) { snd.hurt(); hud.hurt(); this.cam.shake = Math.min(1.5, this.cam.shake + 0.6); fx.burst('blood', this.me.x, 2.4, this.me.z, 8, 5, 0.5, 26); } return;
      case 'melee': if (e.by !== me) { const p = W.players.get(e.by); if (p) p.swingT = 0.35; } if (e.by === me || !remote) snd.melee(e.hit); if (e.by === me && e.hit) hud.hitmarker(false, false); return;
      case 'shot': if (String(e.by).startsWith('npc:')) { for (const end of e.ends) fx.line(e.o, end, 0.06); snd.shot('pistol', e.o[0], e.o[2], false); return; } break;
    }
    super.onEvent(e, remote);
  }
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function jitter(d, s) {
  if (!s) return d.slice();
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  let ux = -d[2], uz = d[0]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
  const a = g() * s, b = g() * s * 0.6, v = [d[0] + ux * a, d[1] + b, d[2] + uz * a], l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}
export { DAY_LEN, NIGHT_LEN, CYCLE, SKILLS, NPCS, RECIPES };
