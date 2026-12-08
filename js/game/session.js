// One game in progress: the World (authoritative for solo and the co-op host, a replica for a guest), the local
// player's controls, interactions and buying, turning world events into effects/sounds/HUD, and the co-op messages.
import { World, newPlayer, rayZombie, PLAYER_R, MUZZLE_Y, ZOMBIE_R } from './world.js';
import { WEAPONS, PERKS, perkStats, magSize, MAX_NADES, GRENADE_PRICE, AMMO_CRATE_PRICE, WEAPON_ORDER } from './defs.js';
import { zoneAt } from './map.js';
import { openChannel } from './net.js';

const WALK = 9.5, SPRINT = 1.55, GRAV = 34;
const NET_IN_HZ = 12, NET_SNAP_HZ = 12;

export class Session {
  // mode: 'solo' | 'host' | 'guest'
  constructor(app, { mode = 'solo', room = null, local = false, name, av, id, intro = null }) {
    this.app = app; this.mode = mode; this.room = room; this.localNet = local;
    this.M = app.map; this.nav = app.nav; this.cam = app.cam; this.inp = app.input; this.snd = app.sound; this.view = app.view; this.hud = app.hud;
    this.authority = mode !== 'guest';
    this.resetMap();
    this.world = this.makeWorld ? this.makeWorld() : new World(this.M, this.nav, { authority: this.authority });
    this.myId = id; this.name = name; this.av = av;
    this.me = newPlayer(id, name, av, true);
    if (this.authority) this.world.addPlayer(this.me, 0);
    else { this.world.players.set(id, this.me); this.me.x = this.M.start[1][0]; this.me.z = this.M.start[1][1]; }
    this.cam.follow(this.me.x, 0, this.me.z, 1, true);
    this.cam.yaw = 0;
    this.fireBuf = 0; this.inter = null; this.store = null; this.pending = []; this.netT = 0; this.snapT = 0; this.lastSnap = performance.now();
    this.outbox = []; this.acts = []; this.guests = new Map(); this.zoneName = null; this.ended = false; this.paused = false; this.stamLock = false;
    this.aimPt = [0, MUZZLE_Y, -10];
    if (intro && this.authority) this.storyStart(intro);
    if (mode !== 'solo') this.connect();
  }
  // the opening cutscene hands over here: at the foot of the slide, round 1 already on, the swarm close by
  storyStart(intro) {
    const P = this.me, W = this.world;
    P.x = intro.x; P.z = intro.z; P.yaw = intro.yaw; this.cam.follow(P.x, 0, P.z, 1, true);
    this.lockT = intro.lock || 0; this.aimPt = [P.x + Math.sin(P.yaw) * 10, MUZZLE_Y, P.z + Math.cos(P.yaw) * 10];
    W.startRound(1);
    const pts = [[36, -42, 0], [54, -47, 3], [33, -29, 2], [57, -33, 5], [40, -54, 4], [77, -15, 1], [78, -7, 0], [74, -20, 4]];
    for (const [x, z, look] of pts) W.spawnAt(x, z, { look, yaw: Math.atan2(P.x - x, P.z - z) });
    W.toSpawn = Math.max(2, W.toSpawn - pts.length);
    const ps = this.M.myPlane.state; ps.front = 1; ps.rear = 1; ps.slide = 1;
  }
  resetMap() {
    for (const d of this.M.doors) { d.open = false; d.t = 0; d.col.off = false; }
    this.nav.rebuild();
  }

  // ------------------------------------------------------------------ networking
  connect() {
    this.chan = openChannel(this.room, this.localNet, (ev, p) => this.onNet(ev, p), (st) => { this.netState = st; this.hud.netStatus(st, this.mode, this.room); });
    if (this.mode === 'guest') {
      this.helloT = 0; this.welcomed = false;
    }
  }
  send(ev, p) { if (this.chan) this.chan.send(ev, p); }
  // guests batch their actions (shots, melee, grenades, buys, perk picks) into the next 'in' message
  act(ev, p) { if (this.mode === 'guest') this.acts.push([ev, p]); else this.send(ev, p); }
  onNet(ev, p) {
    if (this.ended) return;
    if (this.mode === 'host') {
      const P = p && p.id ? this.world.players.get(p.id) : null;
      if (ev === 'hello') {
        if (!P) {
          if (this.world.players.size >= 4) { this.send('full', { to: p.id }); return; }
          const np = newPlayer(p.id, String(p.name || 'Survivor').slice(0, 16), p.av, false);
          this.world.addPlayer(np, this.world.players.size);
          this.hud.toast(`${np.name} joined`, 'good');
        }
        const G = this.guests.get(p.id) || {}; G.seen = performance.now(); this.guests.set(p.id, G);
        this.send('welcome', { to: p.id, x: this.world.players.get(p.id).x, z: this.world.players.get(p.id).z });
        return;
      }
      if (!P) return;
      const G = this.guests.get(p.id); if (G) G.seen = performance.now();
      if (ev === 'in') {
        if (!P.down && !P.dead) { P.x = +p.x || 0; P.z = +p.z || 0; P.y = +p.y || 0; }
        P.yaw = +p.yaw || 0; P.wkey = WEAPONS[p.w] ? p.w : 'pistol'; P.sprint = !!p.sp; P.ads = !!p.ads; P.walkPh = +p.ph || 0; P.moved = +p.mv || 0; P.useHeld = !!p.use; P.shotT = 0;
        if (Array.isArray(p.acts)) for (const a of p.acts.slice(0, 40)) if (Array.isArray(a) && a[1] && typeof a[0] === 'string' && a[0] !== 'in' && a[0] !== 'hello') this.onNet(a[0], { ...a[1], id: p.id });
      } else if (ev === 'shot') {
        if (P.down || P.dead || !Array.isArray(p.d)) return;
        P.wkey = WEAPONS[p.w] ? p.w : P.wkey;
        this.world.resolveShot(P, p.o, p.d.slice(0, 12), P.wkey);
      } else if (ev === 'melee') { if (!P.down && !P.dead) { P.yaw = +p.yaw || P.yaw; this.world.melee(P); } }
      else if (ev === 'nade') { if (!P.down && !P.dead && P.nades > 0) { P.nades--; this.world.throwNade(P, p.o, p.v); } }
      else if (ev === 'buy') {
        const r = this.world.buy(P, p.what || {});
        if (!r.ok) this.send('deny', { to: p.id, why: r.why });
      } else if (ev === 'pick') this.world.pickPerk(p.id, p.key);
      else if (ev === 'bye' && !p.host) { this.world.players.delete(p.id); this.guests.delete(p.id); this.hud.toast(`${P.name} left`); this.world.checkOver(); }
    } else if (this.mode === 'guest') {
      if (ev === 'welcome' && p.to === this.myId) {
        if (p.mode === 'survival') { this.app.joinSurvivalGuest(this.myId); return; }
        if (!this.welcomed) { this.welcomed = true; this.me.x = p.x; this.me.z = p.z; this.cam.follow(p.x, 0, p.z, 1, true); this.hud.toast('Joined the host’s game', 'good'); this.app.onJoined && this.app.onJoined(); }
      } else if (ev === 'full' && p.to === this.myId) { this.app.leave('That room is full (4 players).'); }
      else if (ev === 'deny' && p.to === this.myId) { this.snd.denied(); this.hud.toast(p.why || 'Can’t buy that', 'bad'); }
      else if (ev === 'snap') {
        this.lastSnap = performance.now();
        if (!this.welcomed) return;
        const wasOver = this.world.over;
        this.world.applySnap(p.s, this.myId);
        for (const e of p.ev || []) this.onEvent(e, true);
        if (!wasOver && this.world.over) this.onEvent({ k: 'over', stats: this.world.stats }, false);
      } else if (ev === 'reset') { this.app.restartGuest(); }
      else if (ev === 'bye' && p.host) { this.app.leave('The host ended the game.'); }
    }
  }
  netTick(dt) {
    if (this.mode === 'guest') {
      if (!this.welcomed) { this.helloT -= dt; if (this.helloT <= 0) { this.helloT = 1; this.send('hello', { id: this.myId, name: this.name, av: this.av }); } }
      this.netT -= dt;
      if (this.netT <= 0 && this.welcomed) {
        this.netT = 1 / NET_IN_HZ; const P = this.me;
        this.send('in', { id: this.myId, x: r2(P.x), z: r2(P.z), y: r2(P.y), yaw: r2(P.yaw), w: P.wkey, sp: P.sprint ? 1 : 0, ads: P.ads ? 1 : 0, ph: r2(P.walkPh), mv: r2(P.moved), use: P.useHeld ? 1 : 0, acts: this.acts.splice(0) });
      }
      if (this.welcomed && performance.now() - this.lastSnap > 8000) this.app.leave('Lost the connection to the host.');
      else if (!this.welcomed && performance.now() - this.lastSnap > 120000) this.app.leave('Could not reach that room. Check the code and that the host is in the game.');
    } else if (this.mode === 'host') {
      this.snapT -= dt;
      if (this.snapT <= 0) {
        this.snapT = 1 / NET_SNAP_HZ;
        this.send('snap', { s: this.world.snap(), ev: this.outbox.splice(0) });
      }
      const now = performance.now();
      for (const [id, G] of this.guests) if (now - G.seen > 12000) { const P = this.world.players.get(id); this.guests.delete(id); this.world.players.delete(id); if (P) this.hud.toast(`${P.name} lost connection`); this.world.checkOver(); }
    }
  }
  close(silent = false) {
    this.ended = true;
    if (this.chan) {
      if (!silent) { try { this.send('bye', this.mode === 'host' ? { host: true } : { id: this.myId }); } catch (e) { } }
      const ch = this.chan; setTimeout(() => ch.close(), 150);
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    const W = this.world;
    this.clock = (this.clock || 0) + dt;
    const paused = this.paused && this.mode === 'solo';
    if (!paused) {
      if (!W.over) this.control(dt);
      if (this.authority) { W.paused = false; W.update(dt); }
      else this.guestReplicaTick(dt);
    }
    // events -> effects (and to the network outbox for guests)
    const evs = W.ev.splice(0);
    for (const e of evs) { this.onEvent(e, false); if (this.mode === 'host') this.outbox.push(e); }
    if (this.mode !== 'solo') this.netTick(dt);
    // camera: follow the player with a little lead toward the aim, more when aiming down sights
    const P = this.me, ads = P.ads && !P.down;
    const lead = ads ? (WEAPONS[P.wkey].scope ? 0.42 : 0.22) : 0.1, maxL = ads ? (WEAPONS[P.wkey].scope ? 34 : 12) : 6;
    let lx = (this.aimPt[0] - P.x) * lead, lz = (this.aimPt[2] - P.z) * lead; const ll = Math.hypot(lx, lz); if (ll > maxL) { lx *= maxL / ll; lz *= maxL / ll; }
    this.leadX = (this.leadX || 0) + (lx - (this.leadX || 0)) * Math.min(1, dt * 4); this.leadZ = (this.leadZ || 0) + (lz - (this.leadZ || 0)) * Math.min(1, dt * 4);
    this.cam.follow(P.x + this.leadX, 0, P.z + this.leadZ, dt);
    const zt = ads ? (WEAPONS[P.wkey].scope ? 1.12 : 0.92) : 1;
    this.cam.zoom += (zt * (this.app.settings.camDist || 1) - this.cam.zoom) * Math.min(1, dt * 5);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 3);
    this.snd.listener = { x: P.x, z: P.z, yaw: this.cam.yaw };
    // music intensity follows the round
    this.snd.setIntensity(W.phase === 'active' ? Math.min(1, 0.3 + W.zombies.filter(z => !z.dead).length / 20) : 0);
  }
  // guests: move replica zombies' animation clocks forward between snapshots
  guestReplicaTick(dt) { for (const z of this.world.zombies) { z.t = (z.t || 0) + dt; } }

  // ------------------------------------------------------------------ the local player
  control(dt) {
    const P = this.me, inp = this.inp, cam = this.cam, W = this.world, S = perkStats(P.perks);
    if (this.lockT > 0) { this.lockT -= dt; P.vx = P.vz = 0; P.moved = 0; return; }
    const menuOpen = !!this.store || this.hud.perkOpen;
    P.shotT = Math.max(0, P.shotT - dt); P.meleeT = Math.max(0, P.meleeT - dt);
    // turn the camera with the middle mouse button (W stays "away from the camera")
    if (inp.btn[1] && inp.dragX) cam.yaw -= inp.dragX * 0.005;
    if (inp.pressed('KeyQ') && inp.down('ShiftLeft')) cam.yaw = 0;
    // ---- aim: whatever is under the cursor (a zombie's head or body, else the floor at gun height)
    const ray = cam.ray(inp.mx, inp.my);
    let best = null;
    for (const z of W.zombies) { if (z.dead) continue; const h = rayZombie(ray.o, ray.d, z, 2000); if (h && (!best || h.t < best.t)) best = h; }
    let aim;
    if (best) aim = [ray.o[0] + ray.d[0] * best.t, ray.o[1] + ray.d[1] * best.t, ray.o[2] + ray.d[2] * best.t];
    else { const g = cam.plane(ray, 1.4) || [P.x + Math.sin(P.yaw) * 10, 1.4, P.z + Math.cos(P.yaw) * 10]; aim = [g[0], MUZZLE_Y + P.y, g[2]]; }
    this.aimPt = aim; this.aimOnZombie = best;
    if (P.down || P.dead) { P.useHeld = false; P.sprint = false; P.ads = false; P.moved = 0; this.inter = null; this.hud.setPrompt(null); return; }
    const ax = aim[0] - P.x, az = aim[2] - P.z;
    if (Math.hypot(ax, az) > 0.6) P.yaw = turnTo(P.yaw, Math.atan2(ax, az), dt * 30);
    // ---- movement in the camera frame: W = forward (up the screen), never relative to facing
    const mvIn = menuOpen ? { x: 0, y: 0 } : inp.moveAxis();
    const f = cam.forward(), r = cam.right();
    let wx = r[0] * mvIn.x + f[0] * mvIn.y, wz = r[1] * mvIn.x + f[1] * mvIn.y;
    const moving = Math.hypot(wx, wz) > 0.01;
    const wpn = P.weapons[P.cur], WD = WEAPONS[wpn.key];
    P.ads = !menuOpen && inp.btn[2];
    const wantSprint = !menuOpen && (inp.down('ShiftLeft') || inp.down('ShiftRight')) && moving && !P.ads && !inp.btn[0];
    if (P.stamina <= 0.01) this.stamLock = true; if (this.stamLock && P.stamina > 0.3) this.stamLock = false;
    P.sprint = wantSprint && !this.stamLock;
    if (P.sprint) { P.stamina = Math.max(0, P.stamina - dt / (4.2 * S.stamMult)); this.stamRest = 0; }
    else { this.stamRest = (this.stamRest || 0) + dt; if (this.stamRest > 0.8) P.stamina = Math.min(1, P.stamina + dt * 0.28); }
    let speed = WALK * WD.moveMult * (P.ads ? 0.6 : 1) * (P.sprint ? SPRINT * S.sprintMult : 1);
    const tx = wx * speed, tz = wz * speed;
    const k = 1 - Math.exp(-dt * (moving ? 13 : 17));
    P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k;
    if (!moving && Math.hypot(P.vx, P.vz) < 0.15) { P.vx = 0; P.vz = 0; }
    P.x += P.vx * dt; P.z += P.vz * dt;
    // jump (Space): a small hop
    if (!menuOpen && inp.pressed('Space') && P.y <= 0.001) P.vy = 10.5;
    if (P.y > 0 || P.vy > 0) { P.vy -= GRAV * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0; }
    // collide with the world and keep out of zombies
    this.nav.collide(P, PLAYER_R);
    for (const z of W.zombies) {
      if (z.dead || z.state === 'rise') continue;
      const ox = P.x - z.x, oz = P.z - z.z, d = Math.hypot(ox, oz), m = PLAYER_R + ZOMBIE_R * 0.9;
      if (d < m && d > 1e-4) { P.x += ox / d * (m - d) * 0.8; P.z += oz / d * (m - d) * 0.8; }
    }
    this.nav.collide(P, PLAYER_R);
    const sp = Math.hypot(P.vx, P.vz);
    P.moved = Math.min(1, sp / 6); P.walkPh += sp * dt * 0.42;
    if (sp > 1 && Math.floor(P.walkPh / Math.PI) !== Math.floor((P.walkPh - sp * dt * 0.42) / Math.PI)) { /* foot fall */ }
    // ---- weapons
    if (!menuOpen) {
      if (inp.pressed('Digit1')) this.switchTo(0);
      if (inp.pressed('Digit2')) this.switchTo(1);
      if (inp.wheel) this.switchTo((P.cur + (inp.wheel > 0 ? 1 : -1) + P.weapons.length) % P.weapons.length);
    }
    P.fireCd = Math.max(0, P.fireCd - dt);
    const msz = magSize(wpn.key, P.perks);
    if (P.reloadT > 0) {
      P.reloadT -= dt;
      if (P.reloadT <= 0) { const take = Math.min(msz - wpn.mag, wpn.res); wpn.mag += take; wpn.res -= take; P.reloadT = 0; this.snd.reloadDone(); }
    }
    if (!menuOpen && inp.pressed('KeyR')) this.reload();
    if (inp.btnHit[0]) this.fireBuf = 0.14; else this.fireBuf = Math.max(0, this.fireBuf - dt);
    const trigger = !menuOpen && !P.sprint && (WD.auto ? inp.btn[0] : this.fireBuf > 0);
    if (trigger && P.fireCd <= 0 && P.reloadT <= 0) {
      if (wpn.mag > 0) { this.fire(WD, wpn, S, moving); this.fireBuf = 0; }
      else if (wpn.res > 0) this.reload();
      else if (inp.btnHit[0]) { this.snd.dry(); this.hud.toast('Out of ammo — buy more at a wall-buy or the store', 'bad'); }
    }
    P.wkey = wpn.key;
    // melee (V) and grenades (G)
    if (!menuOpen && inp.pressed('KeyV') && P.meleeT <= 0) {
      P.meleeT = 0.65; P.shotT = 0.15;
      if (this.authority) this.world.melee(P); else { this.act('melee', { yaw: r2(P.yaw) }); this.snd.melee(false); }
    }
    if (!menuOpen && inp.pressed('KeyG')) {
      if (P.nades > 0) {
        const tx2 = aim[0] - P.x, tz2 = aim[2] - P.z, dist = Math.min(34, Math.max(4, Math.hypot(tx2, tz2))), ang = Math.atan2(tx2, tz2);
        const T = 0.45 + dist / 34 * 0.55, o = [P.x + Math.sin(ang) * 1.2, 3.2 + P.y, P.z + Math.cos(ang) * 1.2];
        const v = [Math.sin(ang) * dist / T, (0.3 - o[1]) / T + 0.5 * 38 * T, Math.cos(ang) * dist / T];
        if (this.authority) { P.nades--; this.world.throwNade(P, o, v); } else { this.act('nade', { o: o.map(r2), v: v.map(r2) }); P.nades--; this.snd.thrown(); }
      } else { this.snd.dry(); this.hud.toast('No grenades — the stores sell them', 'bad'); }
    }
    // ---- interact (E): doors, wall-buys, stores, reviving
    this.inter = menuOpen ? null : this.findInteract();
    P.useHeld = !!(this.inter && this.inter.kind === 'revive' && inp.down('KeyE'));
    if (this.inter && inp.pressed('KeyE')) this.interact(this.inter);
    else if (this.store && (inp.pressed('KeyE') || inp.pressed('Escape'))) this.closeStore();
    if (this.store) { const s = this.store; if (Math.hypot(P.x - s.x, P.z - s.z) > s.r + 3) this.closeStore(); }
    this.hud.setPrompt(this.inter ? this.promptText(this.inter) : null, this.inter && this.inter.kind === 'revive' ? this.inter.p.revT : null);
    // entering a new zone
    const Z = zoneAt(this.M, P.x, P.z);
    if (Z && Z.name !== this.zoneName) { if (this.zoneName) this.hud.zone(Z.name); this.zoneName = Z.name; }
  }
  switchTo(i) {
    const P = this.me; if (i === P.cur || !P.weapons[i]) return;
    P.cur = i; P.reloadT = 0; P.fireCd = 0.3; this.snd.click();
  }
  reload() {
    const P = this.me, w = P.weapons[P.cur], msz = magSize(w.key, P.perks);
    if (P.reloadT > 0 || w.mag >= msz || w.res <= 0) return;
    P.reloadT = WEAPONS[w.key].reload * perkStats(P.perks).reloadMult; this.snd.reload(w.key);
  }
  fire(WD, wpn, S, moving) {
    const P = this.me;
    wpn.mag--; P.fireCd = 60 / (WD.rpm * S.rateMult); P.shotT = 0.09;
    const o = [P.x, MUZZLE_Y + P.y, P.z];
    let d0 = [this.aimPt[0] - o[0], this.aimPt[1] - o[1], this.aimPt[2] - o[2]];
    if (Math.hypot(d0[0], d0[2]) < 1.5) d0 = [Math.sin(P.yaw), 0, Math.cos(P.yaw)];
    const l = Math.hypot(...d0); d0 = d0.map(v => v / l);
    const spread = (P.ads ? WD.adsSpread : WD.spread) * (moving ? 1.3 : 1) * (P.y > 0.2 ? 2 : 1);
    const dirs = [];
    for (let i = 0; i < (WD.pellets || 1); i++) dirs.push(jitter(d0, spread));
    this.cam.shake = Math.min(1.2, this.cam.shake + WD.shake * 0.35);
    this.hud.spreadKick(WD.shake);
    if (this.authority) this.world.resolveShot(P, o, dirs, wpn.key);
    else {
      this.act('shot', { o: o.map(r2), d: dirs.map(d => d.map(r3)), w: wpn.key });
      this.predictShot(o, dirs, wpn.key);
    }
    if (wpn.mag === 0 && wpn.res > 0) setTimeout(() => { if (!this.ended && this.me.weapons[this.me.cur] === wpn) this.reload(); }, 160);
  }
  // guests: show their own shot right away (tracers, blood, hit tick) against the replica; the host decides the damage
  predictShot(o, dirs, wkey) {
    const W = WEAPONS[wkey], ends = [], hits = [];
    for (const d of dirs) {
      const wallT = this.world.rayWalls(o, d, W.range);
      let bestT = wallT, hit = null;
      for (const z of this.world.zombies) { if (z.dead) continue; const h = rayZombie(o, d, z, bestT); if (h && h.t < bestT) { bestT = h.t; hit = h; } }
      const e = [o[0] + d[0] * bestT, o[1] + d[1] * bestT, o[2] + d[2] * bestT]; ends.push(e);
      if (hit) { hits.push({ x: e[0], y: e[1], z: e[2], head: hit.head, kill: false, pts: 0 }); hit.z.hitFlashT = performance.now(); }
    }
    this.onEvent({ k: 'shot', by: this.myId, o, ends, w: wkey, hits, predicted: true }, false);
  }

  // ------------------------------------------------------------------ interactions & buying
  findInteract() {
    const P = this.me, W = this.world;
    for (const q of W.players.values()) if (q !== P && q.down && Math.hypot(q.x - P.x, q.z - P.z) < 3.6) return { kind: 'revive', p: q };
    let best = null, bd = 1e9;
    for (const d of this.M.doors) {
      if (d.open || !d.zones.some(z => this.M.zones.find(q => q.id === z).active)) continue;
      const nx = Math.max(d.x0, Math.min(P.x, d.x1)), nz = Math.max(d.z0, Math.min(P.z, d.z1)), dist = Math.hypot(P.x - nx, P.z - nz);
      if (dist < 4.5 && dist < bd) { bd = dist; best = { kind: 'door', d }; }
    }
    for (const w of this.M.wallbuys) { const dist = Math.hypot(P.x - w.x, P.z - w.z); if (dist < 4.2 && dist < bd) { bd = dist; best = { kind: 'wall', w }; } }
    for (const s of this.M.stores) { const dist = Math.hypot(P.x - s.x, P.z - s.z); if (dist < s.r && dist < bd) { bd = dist; best = { kind: 'store', s }; } }
    return best;
  }
  promptText(it) {
    const P = this.me;
    if (it.kind === 'revive') return `Hold <b>E</b> to revive ${esc(it.p.name)}`;
    if (it.kind === 'door') return `Press <b>E</b> to open <b>${esc(it.d.name)}</b> — <span class="cost">${it.d.cost}</span>`;
    if (it.kind === 'store') return `Press <b>E</b> to shop at <b>${esc(it.s.name)}</b>`;
    const W = WEAPONS[it.w.wpn], has = P.weapons.some(w => w.key === it.w.wpn);
    return has ? `Press <b>E</b> to buy <b>${W.name}</b> ammo — <span class="cost">${W.ammoPrice}</span>` : `Press <b>E</b> to buy <b>${W.name}</b> — <span class="cost">${W.price}</span>`;
  }
  interact(it) {
    if (it.kind === 'door') this.buy({ kind: 'door', id: it.d.id });
    else if (it.kind === 'wall') this.buy({ kind: 'wall', wpn: it.w.wpn, has: this.me.weapons.some(w => w.key === it.w.wpn) });
    else if (it.kind === 'store') this.openStore(it.s);
  }
  buy(what) {
    const P = this.me;
    if (what.kind !== 'door' && what.has) {   // no point paying for ammo you already have full
      const w = P.weapons.find(q => q.key === (what.wpn || what.item));
      if (w && w.res >= WEAPONS[w.key].reserve && w.mag >= magSize(w.key, P.perks)) { this.hud.toast('Ammo is already full', 'bad'); this.snd.denied(); return; }
    }
    if (what.kind === 'store' && what.item === 'nades' && P.nades >= MAX_NADES) { this.hud.toast('Grenades are full', 'bad'); this.snd.denied(); return; }
    if (this.authority) {
      const r = this.world.buy(P, what);
      if (!r.ok) { this.snd.denied(); this.hud.toast(r.why, 'bad'); return; }
      if (what.kind !== 'door') this.grant(what);
    } else {
      const price = this.world.priceOf(P, what);
      if (price !== null && P.points < price) { this.snd.denied(); this.hud.toast('Not enough points', 'bad'); return; }
      this.pending.push(what); this.act('buy', { what });
    }
  }
  grant(what) {
    const P = this.me;
    if (what.kind === 'store' && what.item === 'crate') { for (const w of P.weapons) { w.mag = magSize(w.key, P.perks); w.res = WEAPONS[w.key].reserve; } this.hud.toast('All guns refilled', 'good'); }
    else if (what.kind === 'store' && what.item === 'nades') { if (!this.authority) P.nades = Math.min(MAX_NADES, P.nades + 2); this.hud.toast('+2 grenades', 'good'); }
    else {
      const key = what.kind === 'wall' ? what.wpn : what.item, W = WEAPONS[key];
      const have = P.weapons.findIndex(w => w.key === key);
      if (have >= 0) { const w = P.weapons[have]; w.mag = magSize(key, P.perks); w.res = W.reserve; this.hud.toast(`${W.name} ammo refilled`, 'good'); }
      else {
        const nw = { key, mag: magSize(key, P.perks), res: W.reserve };
        if (P.weapons.length < 2) { P.weapons.push(nw); P.cur = P.weapons.length - 1; }
        else { const old = P.weapons[P.cur]; P.weapons[P.cur] = nw; this.hud.toast(`Swapped out the ${WEAPONS[old.key].name}`); }
        P.reloadT = 0; P.fireCd = 0.4; this.hud.toast(`Bought the ${W.name}`, 'good');
      }
    }
    if (this.store) this.hud.renderStore(this.store, P, this);
  }
  openStore(s) { this.store = s; this.hud.renderStore(s, this.me, this); this.snd.click(); }
  closeStore() { this.store = null; this.hud.closeStore(); }
  pickPerk(key) {
    if (this.authority) this.world.pickPerk(this.myId, key);
    else { this.act('pick', { key }); this.me.picked = true; this.me.offer = null; this.snd.perk(); }
    this.hud.closePerks();
  }

  // ------------------------------------------------------------------ events -> effects
  onEvent(e, remote) {
    const fx = this.view.fx, snd = this.snd, me = this.myId, W = this.world;
    switch (e.k) {
      case 'shot': {
        if (remote && e.by === me) {   // my own shot came back from the host: only the hit feedback is new
          for (const h of e.hits || []) if (h.kill || h.pts) { if (h.pts) this.hud.points(h.pts); }
          break;
        }
        const P = W.players.get(e.by), isMe = e.by === me;
        const yaw = P ? P.yaw : 0, px = P ? P.x : e.o[0], pz = P ? P.z : e.o[2];
        const mz = [px + Math.sin(yaw) * 2.9 + Math.cos(yaw) * 0.3, e.o[1] + 0.05, pz + Math.cos(yaw) * 2.9 - Math.sin(yaw) * 0.3];
        for (const end of e.ends) fx.line(mz, end, 0.06);
        fx.add('muzzle', mz[0], mz[1], mz[2], 0, 0, 0, 0.05);
        fx.burst('spark', mz[0], mz[1], mz[2], 3, 6, 0.08);
        snd.shot(e.w, px, pz, isMe);
        if (!isMe && P) P.shotT = 0.09;
        for (const end of e.ends) if (!(e.hits || []).some(h => Math.abs(h.x - end[0]) < 0.01 && Math.abs(h.z - end[2]) < 0.01)) fx.burst('spark', end[0], end[1], end[2], 4, 5, 0.18, 20);
        for (const h of e.hits || []) {
          fx.burst('blood', h.x, h.y, h.z, h.head ? 14 : 7, h.head ? 7 : 5, 0.5, 26);
          if (h.head) fx.burst('gore', h.x, h.y, h.z, 6, 5, 0.6, 30);
          if (isMe) { this.hud.hitmarker(h.head, h.kill); snd.hitmark(h.head); if (h.pts) this.hud.points(h.pts); }
        }
        break;
      }
      case 'kill': {
        snd.zdeath(e.x, e.z); fx.decal(e.x + (Math.random() - 0.5), e.z + (Math.random() - 0.5), 1.4 + Math.random());
        if (e.head) { fx.burst('gore', e.x, 3, e.z, 18, 8, 0.8, 30); snd.splat(e.x, e.z); }
        if (e.by === me) { this.hud.killTick(e.head, e.melee); if (e.pts && e.via !== 'shot') this.hud.points(e.pts); }
        break;
      }
      case 'melee': { const isMe = e.by === me; if (isMe || !remote) snd.melee(e.hit); if (isMe && e.hit) this.hud.hitmarker(false, false); break; }
      case 'spawn': fx.burst('dust', e.x, 0.4, e.z, 16, 4, 0.9, 6, 2); snd.rise(e.x, e.z); break;
      case 'groan': snd.groan(e.x, e.z, e.r); break;
      case 'zatk': snd.zattack(e.x, e.z); break;
      case 'hurt': if (e.id === me) { snd.hurt(); this.hud.hurt(); this.cam.shake = Math.min(1.5, this.cam.shake + 0.7); fx.burst('blood', this.me.x, 2.4, this.me.z, 8, 5, 0.5, 26); } break;
      case 'down': if (e.id === me) { snd.down(); this.hud.toast(e.self ? 'Quick Revive! Getting back up…' : 'You are down! Hold on for a teammate', 'bad'); } else { const p = W.players.get(e.id); if (p) this.hud.toast(`${p.name} is down — hold E next to them to revive`, 'bad'); } break;
      case 'revived': if (e.id === me) this.hud.toast('Back on your feet', 'good'); else { const p = W.players.get(e.id); if (p) this.hud.toast(`${p.name} is back up`, 'good'); } break;
      case 'bleedout': { const p = W.players.get(e.id); if (e.id === me) this.hud.toast('You bled out. You will be back next round.', 'bad'); else if (p) this.hud.toast(`${p.name} bled out`, 'bad'); break; }
      case 'respawn': if (e.id === me) { this.me.x = e.x; this.me.z = e.z; this.me.weapons = [{ key: 'pistol', mag: WEAPONS.pistol.mag, res: WEAPONS.pistol.reserve }]; this.me.cur = 0; this.cam.follow(e.x, 0, e.z, 1, true); } break;
      case 'round': snd.roundStart(); this.hud.round(e.n, true); break;
      case 'roundEnd': snd.roundEnd(); this.hud.roundEnd(e.n); break;
      case 'offer': if (e.id === me) { this.me.offer = e.cards; this.me.picked = false; this.hud.showPerks(e.cards, this.me, (k) => this.pickPerk(k)); } break;
      case 'perk': if (e.id === me) { snd.perk(); this.hud.toast(`${PERKS[e.key].name} ${roman(e.lvl)}`, 'good'); } break;
      case 'buy': if (e.id === me) { snd.buy(); if (!this.authority) { const i = this.pending.findIndex(w => JSON.stringify(w) === JSON.stringify(e.what)); if (i >= 0) this.pending.splice(i, 1); this.grant(e.what); } } break;
      case 'door': snd.door(); { const d = this.M.doors.find(q => q.id === e.id); if (d) fx.burst('dust', d.cx, 1, d.cz, 30, 6, 1.2, 4, 2); } if (e.by === me) snd.buy(); break;
      case 'zone': this.hud.toast(`New area open: ${e.name}`, 'good'); break;
      case 'nade': if (e.by !== me || this.authority) snd.thrown(); break;
      case 'boom': fx.burst('boom', e.x, 1.5, e.z, e.kind === 'nade' ? 26 : 10, e.kind === 'nade' ? 14 : 8, 0.35, 0, 3); fx.burst('spark', e.x, 1, e.z, 20, 18, 0.5, 30); fx.burst('smoke', e.x, 1.5, e.z, 12, 4, 1.8, -1); snd.boom(e.x, e.z); { const d = Math.hypot(e.x - this.me.x, e.z - this.me.z); this.cam.shake = Math.min(2, this.cam.shake + Math.max(0, 1.6 - d / 30)); } break;
      case 'over': snd.over(); this.app.gameOver(e.stats || W.stats); break;
      case 'phase': break;
    }
  }
}

function turnTo(a, b, k) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); }
function jitter(d, s) {
  if (!s) return d.slice();
  // random direction inside a cone around d (gaussian-ish)
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  let ux = -d[2], uz = d[0]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;   // horizontal perpendicular
  const a = g() * s, b = g() * s * 0.6;
  const v = [d[0] + ux * a, d[1] + b, d[2] + uz * a], l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V'][n] || String(n);
