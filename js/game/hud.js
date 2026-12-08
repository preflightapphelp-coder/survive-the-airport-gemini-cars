// The PC HUD (DOM over the canvas): round counter, health and stamina, points with +popups, perks, ammo, grenades,
// minimap, interact prompts, crosshair (the virtual cursor) with hitmarkers, toasts, the store and the perk cards.
import { WEAPONS, WEAPON_ORDER, PERKS, perkStats, magSize, GRENADE_PRICE, AMMO_CRATE_PRICE, MAX_NADES } from './defs.js';
import { esc, roman } from './session.js';
import { BOUNDS } from './map.js';

const $ = (id) => document.getElementById(id);
export class Hud {
  constructor(app) {
    this.app = app; this.perkOpen = false; this.spread = 0; this.last = {}; this.roundShown = 0;
    this.el = {
      hud: $('hud'), pts: $('pts'), pops: $('pops'), perks: $('perkIcons'), round: $('roundNum'), hpFill: $('hpFill'), hpTxt: $('hpTxt'), stFill: $('stFill'),
      wName: $('wName'), mag: $('wMag'), res: $('wRes'), slots: $('wSlots'), nades: $('nades'), prompt: $('prompt'), ptxt: $('promptTxt'), pbar: $('promptBar'), pfill: $('promptFill'),
      toasts: $('toasts'), zone: $('zoneToast'), cursor: $('cursor'), hit: $('hitmark'), vig: $('vignette'), down: $('downVeil'), downTxt: $('downTxt'),
      big: $('roundBig'), mini: $('mini'), labels: $('labels'), store: $('store'), perkPick: $('perkPick'), net: $('netChip'), reload: $('reloadTip'), left: $('zLeft'),
      phase: $('phaseTxt'),
    };
    this.mctx = this.el.mini.getContext('2d');
  }
  show(on) { this.el.hud.classList.toggle('hidden', !on); this.el.cursor.classList.toggle('hidden', !on); if (!on) { this.closeStore(); this.closePerks(); this.el.labels.innerHTML = ''; } }
  netStatus(st, mode, room) {
    const n = this.el.net; if (mode === 'solo') { n.classList.add('hidden'); return; }
    n.classList.remove('hidden');
    n.textContent = (mode === 'host' ? 'Hosting ' : 'Room ') + room + (st === 'joined' ? '' : st === 'connecting' ? ' · connecting…' : ' · offline, retrying…');
    n.classList.toggle('warn', st !== 'joined');
  }
  toast(msg, kind = '') {
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.innerHTML = esc(msg);
    this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100);
  }
  zone(name) { const z = this.el.zone; z.textContent = name; z.classList.remove('show'); void z.offsetWidth; z.classList.add('show'); }
  setPrompt(html, prog) {
    const p = this.el.prompt;
    if (!html) { if (this.last.prompt) { p.classList.add('hidden'); this.last.prompt = null; } return; }
    if (this.last.prompt !== html) { this.el.ptxt.innerHTML = html; p.classList.remove('hidden'); this.last.prompt = html; }
    this.el.pbar.classList.toggle('hidden', prog === null || prog === undefined);
    if (prog !== null && prog !== undefined) this.el.pfill.style.width = Math.round(Math.min(1, prog) * 100) + '%';
  }
  spreadKick(k) { this.spread = Math.min(1.5, this.spread + 0.25 + k * 0.4); }
  hitmarker(head, kill) {
    const h = this.el.hit; h.className = 'hitmark ' + (kill ? 'kill' : head ? 'head' : ''); void h.offsetWidth; h.classList.add('on');
  }
  killTick() { }
  points(n) {
    if (!n) return;
    const d = document.createElement('div'); d.className = 'pop' + (n >= 100 ? ' big' : ''); d.textContent = '+' + n;
    d.style.left = (Math.random() * 40) + 'px';
    this.el.pops.appendChild(d); setTimeout(() => d.remove(), 1100);
    while (this.el.pops.children.length > 10) this.el.pops.firstChild.remove();
  }
  hurt() { const v = this.el.vig; v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit'); }
  round(n, big) {
    this.el.round.textContent = n; this.roundShown = n;
    if (big) { const b = this.el.big; b.innerHTML = `<div class="rl">ROUND</div><div class="rn">${n}</div>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); this.el.round.classList.remove('pulse'); void this.el.round.offsetWidth; this.el.round.classList.add('pulse'); }
  }
  roundEnd(n) { this.toast(`Round ${n} survived`, 'good'); }

  // ---------------------------------------------------------------- store
  renderStore(s, P, ses) {
    const el = this.el.store; el.classList.remove('hidden');
    const rows = WEAPON_ORDER.map((k, i) => {
      const W = WEAPONS[k], own = P.weapons.find(w => w.key === k), price = own ? W.ammoPrice : W.price, can = P.points >= price;
      return `<button class="srow ${can ? '' : 'poor'}" data-i="${i}" data-k="${k}" data-own="${own ? 1 : 0}"><span class="sk">${i + 1}</span><span class="sn">${W.name}${own ? ' <i>ammo</i>' : ''}</span><span class="ss">${W.pellets ? W.pellets + '×' : ''}${W.dmg} dmg · ${W.rpm} rpm · ${W.mag} mag</span><span class="sp">${price}</span></button>`;
    });
    rows.push(`<button class="srow ${P.points >= GRENADE_PRICE && P.nades < MAX_NADES ? '' : 'poor'}" data-i="6" data-k="nades"><span class="sk">7</span><span class="sn">Frag grenades ×2</span><span class="ss">You carry ${P.nades}/${MAX_NADES} · throw with G</span><span class="sp">${GRENADE_PRICE}</span></button>`);
    rows.push(`<button class="srow ${P.points >= AMMO_CRATE_PRICE ? '' : 'poor'}" data-i="7" data-k="crate"><span class="sk">8</span><span class="sn">Ammo crate</span><span class="ss">Refill every gun you carry</span><span class="sp">${AMMO_CRATE_PRICE}</span></button>`);
    el.innerHTML = `<div class="shead"><div class="st">${esc(s.name)}</div><div class="spts">${P.points} pts</div></div><div class="ssub">Click an item or press its number. You carry 2 guns: buying a third swaps out the one in your hands. Press E to close.</div>${rows.join('')}`;
    el.querySelectorAll('.srow').forEach(b => b.onclick = () => this.storeBuy(b.dataset.k, b.dataset.own === '1', ses));
    this.storeSes = ses;
  }
  storeBuy(k, own, ses) {
    if (k === 'nades' || k === 'crate') ses.buy({ kind: 'store', item: k });
    else ses.buy({ kind: 'store', item: k, has: own });
  }
  storeKey(i) { const b = this.el.store.querySelector(`.srow[data-i="${i}"]`); if (b) b.click(); }
  closeStore() { this.el.store.classList.add('hidden'); this.storeSes = null; }

  // ---------------------------------------------------------------- perks
  showPerks(cards, P, cb) {
    this.perkOpen = true; const el = this.el.perkPick; el.classList.remove('hidden');
    el.innerHTML = `<div class="ptitle">Choose a perk</div><div class="psub">Round ${this.app.ses ? this.app.ses.world.round : ''} survived. Pick one — perks stack.</div><div class="cards">${cards.map((k, i) => {
      const D = PERKS[k], lvl = (P.perks[k] || 0) + 1;
      return `<button class="card" data-k="${k}" style="--pc:${D.col}"><div class="cicon">${D.icon}</div><div class="cname">${D.name}</div><div class="clvl">${lvl > 1 ? 'Upgrade to ' + roman(lvl) : 'New'}</div><div class="cdesc">${esc(D.desc(lvl))}</div><div class="ckey">${i + 1}</div></button>`;
    }).join('')}</div>`;
    el.querySelectorAll('.card').forEach(b => b.onclick = () => { if (!this.perkOpen) return; cb(b.dataset.k); });
    this.perkCb = cb; this.perkCards = cards;
  }
  perkKey(i) { if (this.perkOpen && this.perkCards && this.perkCards[i]) this.perkCb(this.perkCards[i]); }
  closePerks() { this.perkOpen = false; this.el.perkPick.classList.add('hidden'); }

  // ---------------------------------------------------------------- per frame
  update(ses, dt) {
    const P = ses.me, W = ses.world, S = perkStats(P.perks), L = this.last, E = this.el, inp = ses.inp;
    const set = (k, v, fn) => { if (L[k] !== v) { L[k] = v; fn(v); } };
    set('pts', P.points, v => E.pts.textContent = v);
    set('round', W.round, v => { E.round.textContent = v || ''; });
    const hpPct = Math.max(0, Math.min(1, P.hp / S.maxHp));
    set('hp', Math.round(hpPct * 200), () => { E.hpFill.style.width = (hpPct * 100) + '%'; E.hpFill.classList.toggle('low', hpPct < 0.35); });
    set('hpt', Math.ceil(P.hp) + '/' + S.maxHp, v => E.hpTxt.textContent = v);
    set('st', Math.round(P.stamina * 100), v => { E.stFill.style.width = v + '%'; E.stFill.classList.toggle('tired', ses.stamLock); });
    const w = P.weapons[P.cur], WD = WEAPONS[w.key], msz = magSize(w.key, P.perks);
    set('wn', WD.name, v => E.wName.textContent = v);
    set('mag', w.mag + '/' + msz, () => { E.mag.textContent = w.mag; E.mag.classList.toggle('low', w.mag <= Math.ceil(msz * 0.25)); });
    set('res', w.res, v => E.res.textContent = v);
    set('slots', P.weapons.map(q => q.key).join(',') + P.cur, () => { E.slots.innerHTML = P.weapons.map((q, i) => `<span class="slot ${i === P.cur ? 'on' : ''}"><b>${i + 1}</b> ${WEAPONS[q.key].short}</span>`).join(''); });
    set('nd', P.nades, v => E.nades.innerHTML = '<span class="nico"></span>'.repeat(v) + `<span class="nk">G</span>`);
    set('pk', JSON.stringify(P.perks) + (P.selfRev || 0), () => {
      E.perks.innerHTML = Object.keys(P.perks).filter(k => P.perks[k] > 0 && PERKS[k]).map(k => `<span class="pk" style="--pc:${PERKS[k].col}" title="${PERKS[k].name}">${PERKS[k].icon}${P.perks[k] > 1 ? `<i>${P.perks[k]}</i>` : ''}</span>`).join('');
    });
    set('rl', P.reloadT > 0 ? 'Reloading…' : w.mag === 0 && w.res > 0 ? 'Press R to reload' : w.mag === 0 && w.res === 0 ? 'No ammo' : (w.mag <= Math.ceil(msz * 0.25) && w.res > 0 ? 'Reload (R)' : ''), v => { E.reload.textContent = v; E.reload.classList.toggle('hidden', !v); });
    const alive = W.zombies.filter(z => !z.dead).length;
    let ph = '';
    if (W.phase === 'pre') ph = `Get ready… ${Math.ceil(Math.max(0, W.phaseT))}`;
    else if (W.phase === 'break') ph = `Next round in ${Math.ceil(Math.max(0, W.phaseT))}`;
    else if (W.phase === 'perk') ph = 'Choosing perks…';
    else if (W.phase === 'active') ph = `${alive + W.toSpawn} zombies left`;
    set('ph', ph, v => E.phase.textContent = v);
    // down veil
    const down = P.down || P.dead;
    set('down', down ? (P.dead ? 'dead' : 'down') : '', v => E.down.classList.toggle('hidden', !v));
    if (down) set('dt', P.dead ? (P.downs ? 'You bled out — back next round' : 'You will spawn at the start of the next round') : P.selfReviving ? 'Quick Revive — getting up…' : `DOWN — a teammate can revive you (${Math.max(0, Math.ceil(P.bleed))}s)`, v => E.downTxt.textContent = v);
    E.vig.classList.toggle('low', !down && hpPct < 0.35);
    // crosshair: follows the virtual cursor; the ring opens with spread and movement
    this.spread = Math.max(0, this.spread - dt * 3);
    const base = (P.ads ? WD.adsSpread : WD.spread) * (P.moved > 0.2 ? 1.3 : 1);
    const dist = Math.max(8, Math.hypot(ses.aimPt[0] - P.x, ses.aimPt[2] - P.z));
    const px = Math.min(70, 6 + base * dist * (innerHeight / (2 * Math.tan(ses.cam.fov / 2) * ses.cam.dist * ses.cam.zoom)) + this.spread * 14);
    E.cursor.classList.toggle('hidden', this.app.screen !== null);
    E.cursor.style.transform = `translate(${inp.mx}px, ${inp.my}px)`;
    E.cursor.style.setProperty('--gap', px.toFixed(1) + 'px');
    E.cursor.classList.toggle('onz', !!ses.aimOnZombie); E.cursor.classList.toggle('head', !!(ses.aimOnZombie && ses.aimOnZombie.head));
    E.cursor.classList.toggle('menu', !!ses.store || this.perkOpen);
    // name tags / revive markers for teammates
    let tags = '';
    for (const q of W.players.values()) {
      if (q === P || q.dead) continue;
      const s = ses.cam.screen(q.x, 5.2, q.z); if (!s.vis) continue;
      const x = Math.max(20, Math.min(innerWidth - 20, s.x)), y = Math.max(20, Math.min(innerHeight - 20, s.y));
      tags += `<div class="tag ${q.down ? 'down' : ''}" style="transform:translate(${x}px,${y}px)">${q.down ? `✚ REVIVE ${esc(q.name)} ${Math.max(0, Math.ceil(q.bleed))}s` : esc(q.name)}${q.down && q.revT > 0 ? `<div class="tb"><i style="width:${Math.round(q.revT * 100)}%"></i></div>` : ''}</div>`;
    }
    if (tags !== L.tags) { E.labels.innerHTML = tags; L.tags = tags; }
    this.drawMini(ses);
  }
  drawMini(ses) {
    const c = this.mctx, Wd = this.el.mini.width, H = this.el.mini.height, P = ses.me, M = ses.M, R = 130, k = (Wd / 2) / R;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, Wd, H);
    c.save(); c.beginPath(); c.arc(Wd / 2, H / 2, Wd / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(12,14,12,0.78)'; c.fillRect(0, 0, Wd, H);
    c.translate(Wd / 2, H / 2); c.rotate(ses.cam.yaw); c.scale(k, k); c.translate(-P.x, -P.z);
    for (const Z of M.zones) for (const r of Z.rects) { c.fillStyle = Z.active ? 'rgba(120,140,110,0.38)' : 'rgba(80,40,40,0.35)'; c.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); }
    c.fillStyle = 'rgba(230,225,210,0.55)';
    for (const o of M.colliders) { if (o.off || o.door || o.x1 < P.x - R * 1.5 || o.x0 > P.x + R * 1.5 || o.z1 < P.z - R * 1.5 || o.z0 > P.z + R * 1.5) continue; c.fillRect(o.x0, o.z0, Math.max(0.8, o.x1 - o.x0), Math.max(0.8, o.z1 - o.z0)); }
    for (const d of M.doors) { if (d.open) continue; c.fillStyle = '#E8473A'; c.fillRect(d.x0 - 1, d.z0 - 1, d.x1 - d.x0 + 2, d.z1 - d.z0 + 2); }
    c.fillStyle = '#F2C230'; for (const w of M.wallbuys) { c.beginPath(); c.arc(w.x, w.z, 3, 0, 7); c.fill(); }
    c.fillStyle = '#58D06A'; for (const s of M.stores) { c.fillRect(s.x - 4, s.z - 4, 8, 8); }
    c.fillStyle = '#FF3B30'; for (const z of ses.world.zombies) { if (z.dead) continue; c.beginPath(); c.arc(z.x, z.z, 2.2, 0, 7); c.fill(); }
    for (const q of ses.world.players.values()) {
      if (q.dead) continue;
      c.save(); c.translate(q.x, q.z); c.rotate(-q.yaw);
      c.fillStyle = q === P ? '#5FD0FF' : q.down ? '#FF9A3A' : '#7CFF8A';
      c.beginPath(); c.moveTo(0, 7); c.lineTo(4.5, -4); c.lineTo(-4.5, -4); c.closePath(); c.fill(); c.restore();
    }
    c.restore();
    c.strokeStyle = 'rgba(220,210,190,0.5)'; c.lineWidth = 2; c.beginPath(); c.arc(Wd / 2, H / 2, Wd / 2 - 2, 0, Math.PI * 2); c.stroke();
    c.fillStyle = 'rgba(240,230,210,0.85)'; c.font = '700 11px system-ui'; c.textAlign = 'center';
    c.fillText('N', Wd / 2 + Math.sin(ses.cam.yaw) * (Wd / 2 - 10), H / 2 - Math.cos(ses.cam.yaw) * (H / 2 - 10) + 4);
  }
}
void BOUNDS;
