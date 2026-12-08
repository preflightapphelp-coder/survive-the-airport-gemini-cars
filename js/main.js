// Survive the Airport (was Meadowfield Zombies): boot, menus, settings, the frame loop. Two modes on two maps: the
// open-world survival game on the huge airport (main mode) and the classic round-based co-op shooter ("Rounds"). Built on the Meadowfield engine (WebGL2 renderer, mesh
// builder, low-poly models, audio approach, co-op channel); the airport-builder / management sim is not part of this game.
import { Renderer } from './engine/renderer.js';
import { buildMap } from './game/map.js';
import { Nav } from './game/nav.js';
import { View } from './game/view.js';
import { ShooterCam } from './game/camera.js';
import { Input } from './game/input.js';
import { Sound } from './game/audio.js';
import { Hud } from './game/hud.js';
import { Session, esc } from './game/session.js';
import { World } from './game/world.js';
import { randomAv, cleanAv } from './render/avatar.js';
import { makeRoom, cleanRoom } from './game/net.js';
import { Cutscene, T_HANDOFF } from './game/cutscene.js';
import { perspective, lookAt, mul, invert } from './engine/math.js';
import { AIR } from './game/airliner.js';
import { SurvSession, hasSave, clearSave } from './game/survsession.js';
import { SurvHud } from './game/survhud.js';

const SETTINGS_KEY = 'mfz:settings', PROFILE_KEY = 'mfz:profile', BEST_KEY = 'mfz:best', INTRO_KEY = 'mfz:introSeen';
const $ = (id) => document.getElementById(id);
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? { ...d, ...v } : d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const uid = () => 'p' + Math.random().toString(36).slice(2, 9);

class App {
  constructor() {
    this.settings = load(SETTINGS_KEY, { master: 0.8, music: 0.5, sfx: 0.85, sens: 1, camDist: 1, shadows: true, fps: false, intro: true });
    this.profile = load(PROFILE_KEY, { name: '', av: null });
    if (!this.profile.av) { this.profile.av = randomAv('A'); save(PROFILE_KEY, this.profile); }
    this.canvas = $('gl');
    try { this.R = new Renderer(this.canvas); }
    catch (e) { return this.fatal('Meadowfield Zombies needs WebGL2.\nPlease use a current desktop Chrome, Edge, Firefox or Safari.\n\n' + (e.message || e)); }
    this.sets = {};
    this.cam = new ShooterCam();
    this.input = new Input(this.canvas, this.settings); this.sound = new Sound(this.settings);
    this.roundsHud = new Hud(this); this.survHud = new SurvHud(this);
    this.use('rounds');
    this.ses = null; this.screen = 'menu'; this.prevScreen = 'menu'; this.expectUnlock = false;
    this.input.onUnlock = () => { if (this.expectUnlock) { this.expectUnlock = false; return; } if (this.cine && !this.ses) { if (document.hasFocus()) this.cine.skip(); return; } if (this.ses && !this.ses.world.over && this.screen === null) this.pause(); };
    this.wireMenus();
    this.resize(); addEventListener('resize', () => this.resize());
    this.last = performance.now(); this.frames = 0; this.fpsT = 0;
    requestAnimationFrame((t) => this.frame(t));
    // co-op host in a background tab / minimized window: the browser stops drawing frames, but the game must go on for
    // the guests. A timer keeps the simulation and the snapshots running (pages playing audio are not timer-throttled).
    this.lastSim = performance.now();
    setInterval(() => {
      const now = performance.now();
      if (!this.ses || this.ses.mode !== 'host' || now - this.lastFrame < 200) return;
      const dt = Math.min(0.1, (now - this.lastSim) / 1000); this.lastSim = now;
      try { this.ses.update(dt); } catch (e) { console.error(e); }
      this.input.endFrame();
    }, 50);
    window.__mfz = this;   // handy for debugging / automated tests
  }
  // the two maps (the survival airport is big: it is built the first time it is needed)
  getSet(name) {
    let S = this.sets[name];
    if (!S) {
      const map = buildMap({ survival: name === 'survival' }), nav = new Nav(map), view = new View(this.R, map);
      S = this.sets[name] = { map, nav, view, menuWorld: new World(map, nav, { authority: false }) };
    }
    return S;
  }
  use(name) {
    const S = this.getSet(name);
    if (this.setName !== name) { this.setName = name; this.map = S.map; this.nav = S.nav; this.view = S.view; this.menuWorld = S.menuWorld; this.view.activate(); }
    this.hud = name === 'survival' ? this.survHud : this.roundsHud;
  }
  fatal(msg) { const f = $('fatal'); f.textContent = msg; f.classList.remove('hidden'); }
  resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.R.resize(innerWidth, innerHeight, dpr); this.cam.setSize(innerWidth, innerHeight);
  }

  // ------------------------------------------------------------------ menus
  show(id) {
    for (const s of ['menu', 'coop', 'settings', 'controls', 'pause', 'over', 'confirmNew']) $(s).classList.toggle('hidden', s !== id);
    if (id === 'menu') this.updateMenu();
    if (id === 'coop') { const sv = hasSave(); $('hostSurvSub').textContent = sv ? `continue day ${sv.day}` : 'new airport'; }
    if (id && id !== this.screen && ['settings', 'controls'].includes(id)) this.prevScreen = this.screen;
    this.screen = id;
    document.body.classList.toggle('playing', !id && !!this.ses);
    this.input.enabled = !id && !!this.ses;
    if (id) { this.expectUnlock = !!document.pointerLockElement; this.input.unlock(); }
  }
  wireMenus() {
    const S = this.settings;
    $('nameIn').value = this.profile.name || '';
    $('nameIn').oninput = () => { this.profile.name = $('nameIn').value.trim().slice(0, 16); save(PROFILE_KEY, this.profile); };
    $('lookBtn').onclick = () => { this.profile.av = randomAv('A'); save(PROFILE_KEY, this.profile); this.sound.click(); const b = $('lookBtn'); b.textContent = '✓ New look'; clearTimeout(this.lookT); this.lookT = setTimeout(() => b.textContent = '🎲 Look', 1100); };
    $('soloBtn').onclick = () => this.start('solo');
    $('coopBtn').onclick = () => this.show('coop');
    $('contBtn').onclick = () => this.loading(() => this.continueSurvival());
    $('newBtn').onclick = () => { if (hasSave()) { const d = hasSave(); $('confirmTxt').textContent = `You have a survival game in progress (day ${d.day}, level ${d.player.level}). A new game replaces it.`; this.show('confirmNew'); } else this.loading(() => this.newSurvival()); };
    $('confirmYes').onclick = () => this.loading(() => this.newSurvival());
    $('setBtn').onclick = () => this.show('settings');
    $('ctlBtn').onclick = () => this.show('controls');
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => this.show(this.screen === 'coop' || this.screen === 'confirmNew' ? 'menu' : (this.prevScreen || 'menu')));
    $('hostBtn').onclick = () => this.start('host', { room: makeRoom(), local: $('localChk').checked });
    $('hostSurvBtn').onclick = () => this.loading(() => this.hostSurvival(), $('hostSurvBtn'));
    $('joinBtn').onclick = () => {
      const code = cleanRoom($('codeIn').value);
      if (code.length < 5) { $('coopNote').textContent = 'Enter the 5-letter room code from the host’s screen.'; return; }
      this.start('guest', { room: code, local: $('localChk').checked });
    };
    $('codeIn').onkeydown = (e) => { if (e.key === 'Enter') $('joinBtn').click(); };
    // settings
    const rng = (id, key, fmt) => {
      const el = $(id), out = el.parentElement.querySelector('output');
      el.value = S[key]; out.textContent = fmt(S[key]);
      el.oninput = () => { S[key] = +el.value; out.textContent = fmt(S[key]); save(SETTINGS_KEY, S); this.sound.apply(); };
    };
    const pct = (v) => Math.round(v * 100) + '%';
    rng('sMaster', 'master', pct); rng('sMusic', 'music', pct); rng('sSfx', 'sfx', pct);
    rng('sSens', 'sens', (v) => v.toFixed(2) + '×'); rng('sCam', 'camDist', (v) => v.toFixed(2) + '×');
    $('sIntro').checked = S.intro !== false; $('sIntro').onchange = () => { S.intro = $('sIntro').checked; save(SETTINGS_KEY, S); };
    $('sShadows').checked = !!S.shadows; $('sShadows').onchange = () => { S.shadows = $('sShadows').checked; save(SETTINGS_KEY, S); };
    $('sFps').checked = !!S.fps; $('sFps').onchange = () => { S.fps = $('sFps').checked; save(SETTINGS_KEY, S); $('fps').classList.toggle('hidden', !S.fps); };
    $('fps').classList.toggle('hidden', !S.fps);
    // pause / game over
    $('resumeBtn').onclick = () => this.resume();
    $('pSetBtn').onclick = () => this.show('settings');
    $('pCtlBtn').onclick = () => this.show('controls');
    $('quitBtn').onclick = () => this.quit();
    $('restartBtn').onclick = () => this.restart();
    $('menuBtn').onclick = () => this.quit();
    this.updateMenu();   // Continue shows straight away when there is a saved game (fix: it only appeared after quitting)
  }
  updateBest() {
    const b = load(BEST_KEY, { round: 0 }).round, sv = hasSave();
    $('bestTxt').textContent = [sv ? `Survival: day ${sv.day}, level ${sv.player.level}` : '', b ? `Rounds best: round ${b}` : ''].filter(Boolean).join(' · ');
  }
  updateMenu() { $('contBtn').classList.toggle('hidden', !hasSave()); $('newBtn').classList.toggle('red', !hasSave()); this.updateBest(); }
  // building the big map takes a moment the first time: say so, then do it
  loading(fn, btn) {
    if (this.sets.survival) return fn();
    const bs = btn ? [btn] : [$('newBtn'), $('contBtn')], old = bs.map(b => b.innerHTML);
    if (!btn) this.show('menu');
    bs.forEach(b => { b.textContent = 'Loading the airport…'; b.disabled = true; });
    setTimeout(() => { try { this.getSet('survival'); } finally { bs.forEach((b, i) => { b.innerHTML = old[i]; b.disabled = false; }); } fn(); }, 40);
  }

  // ------------------------------------------------------------------ survival
  // co-op survival: the host's save is the shared world (continued if there is one); guests keep their own things
  hostSurvival() {
    if (this.ses) this.ses.close(true);
    this.ses = null; this.use('survival'); this.sound.unlock();
    this.mode = 'survival'; this.opts = { coop: 'host', room: makeRoom(), local: $('localChk').checked };
    const d = hasSave();
    if (d) return this.startSurvival(null, d);
    if (this.settings.intro !== false) return this.startCinematic();
    this.startSurvival(null, null);
  }
  // a guest joined a room whose host plays Survival: switch to the survival airport and join it there
  joinSurvivalGuest(id) {
    setTimeout(() => {
      if (!this.ses || this.ses.survival) return;
      const o = this.opts; this.ses.close(true); this.ses = null;
      this.getSet('survival'); this.use('survival');
      this.mode = 'survival'; this.opts = { coop: 'guest', room: o.room, local: !!o.local };
      const name = (this.profile.name || '').trim() || 'Survivor';
      this.ses = new SurvSession(this, { mode: 'guest', room: o.room, local: !!o.local, name, av: cleanAv(this.profile.av), id });
      this.roundsHud.show(false); this.hud.show(true); this.show(null); this.input.endFrame(); this.input.lock(); this.sound.startMusic();
    }, 0);
  }
  newSurvival() {
    if (this.ses) this.ses.close(true);
    this.ses = null; clearSave();
    this.use('survival'); this.sound.unlock(); this.mode = 'survival'; this.opts = {};
    if (this.settings.intro !== false) return this.startCinematic();
    this.startSurvival(null, null);
  }
  continueSurvival() {
    const d = hasSave(); if (!d) return this.newSurvival();
    if (this.ses) this.ses.close(true);
    this.use('survival'); this.sound.unlock(); this.mode = 'survival'; this.opts = {};
    this.startSurvival(null, d);
  }
  startSurvival(intro, load) {
    if (this.cine && !intro) { this.cine.finish(); this.cine = null; }
    const name = (this.profile.name || '').trim() || 'Survivor';
    const o = this.opts || {};
    this.ses = new SurvSession(this, { mode: o.coop || 'solo', room: o.room, local: !!o.local, name, av: cleanAv(this.profile.av), id: uid(), intro, load });
    this.roundsHud.show(false); this.hud.show(true);
    this.show(null); this.input.endFrame(); this.input.btn = [false, false, false];
    this.input.lock(); this.sound.startMusic();
  }

  // ------------------------------------------------------------------ sessions
  start(mode, opts = {}, silent = false, noIntro = false) {
    if (this.ses) this.ses.close(silent);
    this.ses = null; this.use('rounds'); this.survHud.show(false);
    this.sound.unlock();
    this.mode = mode; this.opts = opts;
    // the opening cutscene belongs to the survival story; Rounds is the classic arcade mode and starts straight away
    if (this.cine) { this.cine.finish(); this.cine = null; }
    const name = (this.profile.name || '').trim() || 'Survivor';
    this.ses = new Session(this, { mode, room: opts.room, local: !!opts.local, name, av: cleanAv(this.profile.av), id: uid() });
    this.hud.show(true); this.hud.netStatus('connecting', mode, opts.room);
    this.hud.round(0, false);
    this.show(null);
    this.input.endFrame(); this.input.btn = [false, false, false];
    this.input.lock();
    this.sound.startMusic();
    if (mode === 'host') this.hud.toast(`Room code ${opts.room}: share it with your friends`, 'good');
    if (mode === 'guest') this.hud.toast(`Joining room ${opts.room}…`);
  }
  onJoined() { }
  // ------------------------------------------------------------------ the opening cutscene
  startCinematic() {
    this.ses = null; this.blend = null; this.hud.show(false); this.sound.stopMusic();
    this.show(null); document.body.classList.add('cinema');
    let seen = false; try { seen = !!localStorage.getItem(INTRO_KEY); } catch (e) { }
    this.cine = new Cutscene(this, { canSkip: seen, onHandoff: (v) => this.handoff(v) });
    this.input.endFrame(); this.input.lock();   // keep the mouse captured through to the hand-off
  }
  handoff(view) {
    try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { }
    const skipped = this.cine.skipped, mode = this.mode, opts = this.opts;
    const lx = AIR.slideEnd[0] - 0.4, lz = AIR.slideEnd[2], P = this.map.myPlane;
    const x = P.x - lx, z = P.z - lz;   // plane parked facing north: local -> world
    const name = (this.profile.name || '').trim() || 'Survivor';
    const intro = { x, z, yaw: Math.PI / 2, lock: skipped ? 0.2 : 1.8 };
    if (mode === 'survival') {
      document.body.classList.remove('cinema');
      this.startSurvival(intro, null);
      const h = $('shud'); h.classList.remove('fadein'); void h.offsetWidth; h.classList.add('fadein');
      this.blend = skipped || !view ? null : { t: 0, dur: 1.8, from: view };
      if (skipped) this.cine.finish();
      this.hud.toast('Get away from the plane!', 'bad');
      return;
    }
    this.ses = new Session(this, { mode, room: opts.room, local: !!opts.local, name, av: cleanAv(this.profile.av), id: uid(), intro });
    document.body.classList.remove('cinema');
    this.hud.show(true); const h = $('hud'); h.classList.remove('fadein'); void h.offsetWidth; h.classList.add('fadein');
    this.hud.netStatus('connecting', mode, opts.room);
    this.show(null); this.input.endFrame();
    this.blend = skipped || !view ? null : { t: 0, dur: 1.8, from: view };
    if (skipped) this.cine.finish();
    this.sound.startMusic();
    this.hud.toast('Get away from the plane!', 'bad');
    if (mode === 'host') this.hud.toast(`Room code ${opts.room}: share it with your friends`, 'good');
  }
  pause() {
    if (!this.ses || this.ses.world.over) return;
    this.ses.paused = true; this.pausedAt = performance.now(); this.show('pause');
    if (this.ses.survival) this.ses.save();
    $('pauseNote').textContent = this.ses.mode === 'solo' ? '' : 'Co-op keeps running while you are in this menu.' + (this.ses.mode === 'host' && this.ses.survival ? ' Quitting ends the game for everyone (the world is saved).' : '');
  }
  resume() {
    if (!this.ses) return;
    this.ses.paused = false; this.show(null); this.input.lock(); this.last = performance.now();
  }
  quit() {
    if (this.cine) { this.cine.finish(); this.cine = null; this.sound.cineStop(0.2); document.body.classList.remove('cinema'); }
    this.blend = null;
    if (this.ses) this.ses.close();
    this.ses = null; this.roundsHud.show(false); this.survHud.show(false); this.sound.stopMusic();
    this.use('rounds'); this.show('menu');
  }
  leave(msg) { this.quit(); if (msg) { $('coopNote').textContent = msg; this.show('coop'); } }
  restart() {
    const m = this.mode, o = this.opts;
    if (m === 'guest') { this.hud.toast('Waiting for the host to restart…'); return; }
    if (m === 'host' && this.ses) this.ses.send('reset', {});
    this.start(m, o, m === 'host', true);
  }
  restartGuest() { this.start('guest', this.opts, true, true); }
  gameOver(stats) {
    if (!stats) return;
    const best = load(BEST_KEY, { round: 0 });
    const isBest = stats.round > (best.round || 0);
    if (isBest) save(BEST_KEY, { round: stats.round, at: Date.now() });
    $('overRound').innerHTML = `You survived to <b>round ${stats.round}</b>`;
    $('overStats').innerHTML = `<div class="row h"><span>Player</span><span>Kills</span><span>Heads</span><span>Points</span><span>Downs</span></div>` +
      stats.players.map(p => `<div class="row"><span>${esc(p.name)}</span><span>${p.kills}</span><span>${p.heads}</span><span>${p.points}</span><span>${p.downs}</span></div>`).join('');
    $('overBest').textContent = isBest ? 'New best round!' : `Best: round ${Math.max(best.round || 0, stats.round)}`;
    $('restartBtn').classList.toggle('hidden', this.mode === 'guest');
    setTimeout(() => { if (this.ses && this.ses.world.over) this.show('over'); }, 1800);
  }

  // hand-off: pull the camera out of the survivor's eyes into the normal game camera
  blendCam(dt) {
    const B = this.blend, c = this.cam; B.t += dt;
    const u = Math.min(1, B.t / B.dur), k = u * u * (3 - 2 * u), L = (a, b) => a + (b - a) * k;
    const eT = [c.tx, c.ty + 1.5, c.tz], f = B.from;
    const eye = [0, 1, 2].map(i => L(f.eye[i], c.eye[i])), tgt = [0, 1, 2].map(i => L(f.target[i], eT[i]));
    // lift the path a little so the camera arcs up and out instead of going through the slide
    eye[1] += Math.sin(k * Math.PI) * 6;
    c.vp = mul(perspective(L(f.fov, c.fov), c.w / c.h, L(0.12, 2), L(5200, 900)), lookAt(eye, tgt, [0, 1, 0]));
    c.ivp = invert(c.vp);
    if (u >= 1) { this.blend = null; if (this.cine) this.cine.finish(); }
  }
  // ------------------------------------------------------------------ frame
  frame(t) {
    requestAnimationFrame((tt) => this.frame(tt));
    const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000)); this.last = t;
    if ((window.devicePixelRatio || 1) !== this.dpr0) { this.dpr0 = window.devicePixelRatio || 1; this.resize(); }   // moved to another monitor / zoomed this.lastFrame = performance.now(); this.lastSim = this.lastFrame;
    const inp = this.input;
    try {
      if (this.cine && !this.ses) {   // the opening cutscene
        if (inp.pressed('Escape')) { this.cine.skip(); inp.hit.delete('Escape'); }
        this.cine.update(dt);
        if (!this.ses) { this.cine.draw(dt); $('clickTo').classList.add('hidden'); }
        else this.cam.compute(t / 1000);
      }
      if (this.ses) {
        if (this.cine) { this.cine.update(dt); if (this.cine.done && !this.blend) this.cine = null; }
        const ses = this.ses;
        if (inp.pressed('Escape') && performance.now() - (this.pausedAt || 0) > 350) {
          if (this.screen === null && !ses.store && !(ses.survival && ses.ui)) this.pause();
          else if (this.screen === 'pause') this.resume();
        }
        if (this.screen === null) {
          // the virtual cursor clicks the store rows / perk cards while the mouse is captured
          const overlay = ses.store || this.hud.perkOpen;
          if (overlay) {
            const el = document.elementFromPoint(inp.mx, inp.my), btn = el && el.closest('.srow, .card');
            document.querySelectorAll('.hov').forEach(b => { if (b !== btn) b.classList.remove('hov'); });
            if (btn) btn.classList.add('hov');
            if (inp.btnHit[0] && btn && inp.locked) btn.click();
            for (let i = 0; i < 8; i++) if (inp.pressed('Digit' + (i + 1))) { if (ses.store) this.hud.storeKey(i); else this.hud.perkKey(i); }
          }
          const me = ses.me;
          if (ses.survival) {   // survival panels: the virtual cursor hovers and clicks their buttons and items
            ses.overUi = false; this.hud.hoverUid = null;
            if (ses.ui && ses.ui !== 'pass') {
              const el = document.elementFromPoint(inp.mx, inp.my), btn = el && el.closest('[data-act]'), slot = el && el.closest('[data-uid]');
              document.querySelectorAll('.hov').forEach(b => { if (b !== btn) b.classList.remove('hov'); });
              if (btn) { btn.classList.add('hov'); ses.overUi = true; }
              if (slot) this.hud.hoverUid = +slot.dataset.uid;
              else if (el && el.closest('.spanel')) ses.overUi = true;
              if (inp.btnHit[0] && btn) { inp.btnHit[0] = false; this.hud.act(ses, btn.dataset.act); }
            }
          } else {
            if (me.offer && !me.picked && !this.hud.perkOpen) this.hud.showPerks(me.offer, me, (k) => ses.pickPerk(k));
            if (this.hud.perkOpen && (me.picked || !me.offer)) this.hud.closePerks();
          }
        }
        ses.update(dt);
        if (this.ses === ses) {
          // the camera is settled once, before anything (HUD markers, the frame) reads it
          this.cam.compute(t / 1000);
          if (this.blend) this.blendCam(dt);
          this.hud.update(ses, dt);
          const o = ses.survival ? ses.drawOpts() : { shadows: this.settings.shadows };
          if (ses.survival) o.shadows = o.shadows && this.settings.shadows;
          o.hideMe = !!(this.blend && this.blend.t < 0.55);
          this.view.draw(ses.world, this.cam, ses.myId, dt, o);
          $('clickTo').classList.toggle('hidden', !(this.screen === null && !inp.locked && !inp.lockFailed));
        }
      } else if (!this.cine) {
        // menu backdrop: a slow drift over the dusk apron
        this.cam.yaw = Math.sin(t / 9000) * 0.5; this.cam.zoom = 1.6;
        this.cam.follow(Math.sin(t / 7000) * 40, 0, -20 + Math.cos(t / 9000) * 20, dt);
        this.cam.compute(t / 1000);
        this.view.draw(this.menuWorld, this.cam, null, dt, { menu: true, shadows: this.settings.shadows });
        $('clickTo').classList.add('hidden');
      }
    } catch (e) {
      console.error(e);
      if (!this.crashed) { this.crashed = true; this.fatal('Something went wrong:\n' + (e && e.stack || e)); }
    }
    inp.endFrame();
    if (this.settings.fps) { this.frames++; this.fpsT += dt; if (this.fpsT > 0.5) { $('fps').textContent = Math.round(this.frames / this.fpsT) + ' fps · ' + this.R.stats.draws + ' draws'; this.frames = 0; this.fpsT = 0; } }
  }
}

new App();
try {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => { try { navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { } });
} catch (e) { }
