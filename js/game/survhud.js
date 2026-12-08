// Survive the Airport HUD: deliberately minimal on screen (a dot crosshair, a thin stamina bar bottom-left, a little
// ammo text bottom-right, prompts and toasts), with everything else in pull-out panels: the boarding pass (B), the
// suitcase inventory (Tab), crafting (C), building (X), the skill tree (K), the map (M), survivor dialogue and chests.
import { Hud } from './hud.js';
import { ITEMS, MELEE, RECIPES, PIECES, PIECE_ORDER, SKILLS, SKILL_BRANCHES, xpForLevel, ROLE_INFO, CONTAINER_NAMES } from './items.js';
import { skillStats, DAY_LEN, CYCLE } from './survival.js';
import { WEAPONS } from './defs.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => Math.max(0, Math.min(100, Math.round(v))) + '%';
const bar = (label, v, max, cls) => `<div class="pbarrow ${cls}"><span>${label}</span><div class="pb"><i style="width:${pct(v / max * 100)}"></i></div><b>${Math.round(v)}</b></div>`;
const KEYS = { inv: 'Tab', craft: 'C', skills: 'K', map: 'M', pass: 'B' };

export class SurvHud extends Hud {
  constructor(app) {
    super(app);
    // the survival screen has its own copies of the shared bits the base HUD drives
    Object.assign(this.el, {
      prompt: $('sPrompt'), ptxt: $('sPromptTxt'), pbar: $('sPromptBar'), pfill: $('sPromptFill'), toasts: $('sToasts'), zone: $('sZone'), vig: $('sVig'),
    });
    this.s = { root: $('shud'), stam: $('sStam'), ammo: $('sAmmo'), hot: $('sHot'), tip: $('sTip'), loot: $('sLoot'), xp: $('sXp'), panel: $('sPanel'), banner: $('sBanner'),
      track: $('sTrack'), marks: $('sMarks'), warn: $('sWarn'), sleep: $('sSleep'), pass: $('sPass'), down: $('sDown'), net: $('sNet') };
    this.hoverUid = null; this.hotT = 0; this.L2 = {};
  }
  show(on) {
    this.s.root.classList.toggle('hidden', !on); this.el.cursor.classList.toggle('hidden', !on); this.el.cursor.classList.toggle('dotmode', on);
    if (!on) { this.s.panel.classList.add('hidden'); this.s.pass.classList.add('hidden'); this.el.labels.innerHTML = ''; this.s.marks.innerHTML = ''; }
  }
  netStatus(st, mode, room) {
    const n = this.s.net; if (!mode || mode === 'solo') { n.classList.add('hidden'); return; }
    this.netMode = mode; this.netRoom = room; this.netSt = st; n.classList.remove('hidden'); n.classList.toggle('warn', st !== 'joined');
  }
  stip(html) { const t = this.s.tip; t.innerHTML = html; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); clearTimeout(this.tipTO); this.tipTO = setTimeout(() => t.classList.remove('show'), 7000); }
  holdName(n) { this.hotT = 2.5; this.L2.hot = null; this.holdLbl = n; }
  banner(title, sub) { const b = this.s.banner; b.innerHTML = `<div class="bt">${esc(title)}</div><div class="bs">${esc(sub)}</div>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  sleep(on) { this.s.sleep.classList.toggle('on', on); }
  xp(n) { const d = document.createElement('div'); d.className = 'xpop'; d.textContent = '+' + n + ' XP'; this.s.xp.appendChild(d); setTimeout(() => d.remove(), 1400); while (this.s.xp.children.length > 4) this.s.xp.firstChild.remove(); }
  lootList(items) {
    for (const [id, n] of items) {
      const D = ITEMS[id], d = document.createElement('div'); d.className = 'lrow' + (['gun', 'melee', 'quest', 'bag'].includes(D.kind) ? ' rare' : '');
      d.innerHTML = `<span class="li">${D.icon}</span>${esc(D.name)}${n > 1 ? ` <b>×${n}</b>` : ''}`;
      this.s.loot.appendChild(d); setTimeout(() => d.classList.add('out'), 3200); setTimeout(() => d.remove(), 3700);
    }
    while (this.s.loot.children.length > 8) this.s.loot.firstChild.remove();
  }
  rewardLine(R) {
    const parts = []; if (R.xp) parts.push(`+${R.xp} XP`); for (const [id, n] of R.items || []) parts.push(`${ITEMS[id].icon} ${ITEMS[id].name}${n > 1 ? ' ×' + n : ''}`); if (R.recipes) parts.push('new recipe: ' + R.recipes.map(r => ITEMS[RECIPES.find(q => q.id === r).out[0]].name).join(', '));
    if (parts.length) this.toast('Reward: ' + parts.join(' · '), 'good');
  }
  // ---------------------------------------------------------------- panels
  openUi(id, ses) {
    const p = this.s.panel;
    this.s.pass.classList.toggle('hidden', id !== 'pass');
    if (!id || id === 'pass') { p.classList.add('hidden'); p.className = 'spanel hidden'; this.hoverUid = null; if (id === 'pass') this.renderPass(ses); return; }
    p.className = 'spanel ' + id; this.refresh(ses);
  }
  refresh(ses) {
    if (!ses || !ses.ui) return;
    const id = ses.ui, p = this.s.panel;
    if (id === 'pass') return this.renderPass(ses);
    const html = this['ui_' + id] ? this['ui_' + id](ses) : '';
    p.innerHTML = html; p.classList.remove('hidden');
    if (id === 'map') this.drawMap(ses);
    this.panelSig = this.sig(ses);
  }
  sig(ses) { const P = ses.me, W = ses.world; return [ses.ui, P.inv.map(i => i.uid + ':' + i.n + ':' + (i.mag ?? '')).join(','), P.hotbar.join(','), P.spts, P.level, ses.uiData && ses.uiData.items ? ses.uiData.items.map(e => e.id + e.n).join() : '', ses.uiData && ses.uiData.step, ses.uiData && ses.uiData.state, ses.uiData && ses.uiData.ready, ses.build && ses.build.i, ses.craftJob ? 1 : 0, W.structs.length].join('|'); }
  act(ses, a) {
    const [k, x, y] = a.split(':');
    if (k === 'close') ses.setUi(null);
    else if (k === 'craft') { const R = RECIPES.find(q => q.id === x); if (R) ses.startCraft(R); }
    else if (k === 'learn') ses.learn(x, +y);
    else if (k === 'talk') ses.talkAction(x);
    else if (k === 'chest') ses.moveChest(x === '1', +y);
    else if (k === 'piece') { if (ses.build) { ses.build.i = +x; this.refresh(ses); } }
    else if (k === 'respawn') ses.respawnChoice(x);
    else if (k === 'use') { const it = ses.me.inv.find(i => i.uid === +x); if (it) ses.useItem(it); }
    else if (k === 'pin') { ses.missionPin = x; this.refresh(ses); }
    this.refresh(ses);
  }
  slotHtml(it, i, P) {
    if (!it) return `<div class="slot empty"></div>`;
    const D = ITEMS[it.id], hb = P.hotbar.indexOf(it.uid);
    return `<div class="slot k-${D.kind}" data-uid="${it.uid}" data-act="use:${it.uid}"><span class="ic">${D.icon}</span>${it.n > 1 ? `<span class="n">${it.n}</span>` : ''}${it.mag !== undefined ? `<span class="n">${it.mag}</span>` : ''}${hb >= 0 ? `<span class="hb">${hb + 1}</span>` : ''}</div>`;
  }
  ui_inv(ses) {
    const P = ses.me, W = ses.world, n = W.slots(P), wt = W.weight(P), mw = W.maxWeight(P);
    let cells = ''; for (let i = 0; i < n; i++) cells += this.slotHtml(P.inv[i], i, P);
    const hot = P.hotbar.map((u, i) => { const it = u && P.inv.find(q => q.uid === u); return `<div class="hslot ${i === P.sel ? 'on' : ''}"><b>${i + 1}</b>${it ? ITEMS[it.id].icon : ''}</div>`; }).join('');
    return `<div class="suitcase"><div class="handle"></div><div class="lid"><span>${esc(P.name || 'Survivor')}</span><span class="tagp">MFZ · ${P.packs ? `+${P.packs} backpack${P.packs > 1 ? 's' : ''}` : 'carry-on'}</span></div>
      <div class="grid g${n}">${cells}</div>
      <div class="sfoot"><div class="wt ${wt > mw ? 'over' : ''}">Weight ${wt.toFixed(1)} / ${mw} kg${wt > mw ? ' · too heavy, you are slow' : ''}</div><div class="hots">${hot}</div></div>
      <div id="slabel" class="slabel">Hover an item</div>
      <div class="keys"><kbd>E</kbd> use / eat <kbd>G</kbd> drop <kbd>F</kbd> give to a survivor <kbd>1</kbd>–<kbd>6</kbd> put on hotbar <kbd>Tab</kbd> close</div></div>`;
  }
  itemLabel(it) {
    const D = ITEMS[it.id], u = D.use || {}, bits = [];
    if (u.hunger > 0) bits.push(`+${u.hunger} food`); if (u.thirst > 0) bits.push(`+${u.thirst} water`); if (u.heal) bits.push(`heals ${u.heal}`); if (u.hp < 0) bits.push('makes you sick');
    if (D.melee) { const M = MELEE[D.melee]; if (M) bits.push(`${M.dmg} melee damage`); }
    if (D.gun) bits.push(`${WEAPONS[D.gun].dmg} dmg · ${ITEMS[D.ammo].name}`);
    if (D.kind === 'mat') bits.push('material'); if (D.kind === 'quest') bits.push('someone is looking for this');
    if (D.throw) bits.push(D.throw === 'noise' ? 'throw to lure zombies' : D.throw === 'fire' ? 'thrown: sets an area on fire' : 'thrown: explodes');
    return `<b>${D.icon} ${esc(D.name)}</b>${it.n > 1 ? ' ×' + it.n : ''} · ${(D.w * it.n).toFixed(1)} kg${bits.length ? ' · ' + bits.join(' · ') : ''}`;
  }
  ui_craft(ses) {
    const P = ses.me, W = ses.world;
    const rows = RECIPES.map(R => {
      const st = W.recipeState(P, R), out = ITEMS[R.out[0]];
      const need = R.need.map(([id, n]) => `<span class="${W.count(P, id) >= n ? 'has' : 'miss'}">${ITEMS[id].icon} ${n} ${esc(ITEMS[id].name)}</span>`).join(' ');
      const where = [R.bench ? 'workbench' : '', R.fire ? 'campfire' : '', R.tool ? ITEMS[R.tool].name.toLowerCase() : '', R.skill ? 'Engineer' : ''].filter(Boolean).join(', ');
      return `<button class="crow ${st.ok ? '' : 'poor'}" data-act="craft:${R.id}"><span class="ci">${out.icon}</span><span class="cn">${esc(out.name)}${R.out[1] > 1 ? ' ×' + R.out[1] : ''}${where ? `<i>${where}</i>` : ''}</span><span class="cneed">${need}</span><span class="cw">${st.ok ? 'Craft' : esc(st.why)}</span></button>`;
    }).join('');
    const job = ses.craftJob ? `<div class="cjob">Crafting ${esc(ITEMS[ses.craftJob.R.out[0]].name)}… <div class="pb"><i style="width:${pct(ses.craftJob.t / ses.craftJob.T * 100)}"></i></div></div>` : '';
    return `<div class="phead"><span>Crafting</span><span class="pk">C to close</span></div>${job}<div class="clist">${rows}</div>`;
  }
  ui_skills(ses) {
    const P = ses.me, W = ses.world;
    const cols = SKILL_BRANCHES.map(b => {
      const B = SKILLS[b];
      return `<div class="scol" style="--pc:${B.col}"><div class="sbt">${B.name}</div>${B.list.map((s, i) => {
        const r = P.skills[s.id] || 0, can = W.canLearn(P, b, i), locked = i > 0 && !(P.skills[B.list[i - 1].id] > 0);
        return `<button class="snode ${r ? 'has' : ''} ${can ? 'can' : ''} ${locked ? 'locked' : ''}" data-act="learn:${b}:${i}"><span class="sic">${s.icon}</span><span class="snm">${esc(s.name)}</span><span class="srk">${r}/${s.max}</span><span class="sds">${esc(s.desc(Math.max(1, r)))}</span></button>`;
      }).join('<div class="slink"></div>')}</div>`;
    }).join('');
    return `<div class="phead"><span>Skills · level ${P.level}</span><span class="pk">${P.spts} point${P.spts === 1 ? '' : 's'} to spend · K to close</span></div>
      <div class="xpbar"><i style="width:${pct(P.xp / xpForLevel(P.level) * 100)}"></i><span>${P.xp} / ${xpForLevel(P.level)} XP to level ${P.level + 1}</span></div><div class="scols">${cols}</div>`;
  }
  ui_talk(ses) {
    const q = ses.uiData, W = ses.world, P = ses.me, m = W.activeMission(q), next = q.def.missions[q.step];
    let say = q.def.hello, btns = '';
    if (q.state === 'base') { say = `${q.def.join} <i>(${ROLE_INFO[q.def.role]})</i>${q.fed ? '' : '<br><b class="bad">I’m starving. Put food and water in a chest at the base.</b>'}`; }
    else if (m) {
      say = q.ready ? 'You did it! Thank you.' : m.say;
      if (!q.ready && (m.type === 'fetch' || m.type === 'find' || m.type === 'power')) btns += `<button class="tbtn" data-act="talk:hand">Hand it over / report</button>`;
    } else if (next && q.state !== 'hidden') { say = q.step === 0 ? q.def.hello + ' ' + next.say : next.say; btns += `<button class="tbtn good" data-act="talk:accept">Accept: ${esc(next.text)}</button>`; }
    else if (next) { say = q.def.hello + ' ' + next.say; btns += `<button class="tbtn good" data-act="talk:accept">Accept: ${esc(next.text)}</button>`; }
    else if (q.done && q.state !== 'base' && q.state !== 'tobase') { say = 'I owe you my life. ' + q.def.join; btns += `<button class="tbtn good" data-act="talk:join">${W.bed ? 'Come to my base' : 'Come to my base (build a bed first)'}</button>`; }
    const track = m ? `<div class="tmis">Current job: ${esc(m.text)}${m.type === 'clear' ? ` · ${q.kills}/${m.n}` : ''}</div>` : '';
    return `<div class="tbox"><div class="tname">${esc(q.def.name)} <span>${esc(q.def.title)}</span>${q.state === 'base' ? ` <em>· ${esc(q.def.role)} at your base${q.hp < 100 ? ` · hurt (${Math.round(q.hp)}%) — give a bandage with F` : ''}</em>` : ''}</div>
      <div class="tsay">“${say}”</div>${track}<div class="tbtns">${btns}<button class="tbtn" data-act="talk:bye">Leave (Esc)</button></div></div>`;
  }
  ui_chest(ses) {
    const P = ses.me, s = ses.uiData;
    const L = (arr, side) => arr.map((e, i) => { const D = ITEMS[e.id]; return `<button class="crow" data-act="chest:${side}:${i}"><span class="ci">${D.icon}</span><span class="cn">${esc(D.name)}</span><span class="cw">×${e.n}</span></button>`; }).join('') || '<div class="empty">Empty</div>';
    return `<div class="phead"><span>Storage chest</span><span class="pk">Click to move a stack · Esc to close</span></div>
      <div class="chest2"><div><h4>Your suitcase</h4>${L(P.inv, 0)}</div><div><h4>Chest (${s.items.length}/30)</h4>${L(s.items, 1)}</div></div>
      <div class="fine">Survivors at your base eat from chests within 30 m of your bed.</div>`;
  }
  ui_build(ses) {
    const P = ses.me, W = ses.world, B = ses.build;
    const cells = PIECE_ORDER.map((k, i) => {
      const D = PIECES[k], cost = W.pieceCost(P, k), can = cost.every(([id, n]) => W.count(P, id) >= n) && (!D.skill || skillStats(P).engineer);
      return `<button class="bcell ${B && B.i === i ? 'on' : ''} ${can ? '' : 'poor'}" data-act="piece:${i}"><b>${i < 10 ? (i + 1) % 10 : ''}</b><span>${esc(D.name)}</span><i>${D.skill && !skillStats(P).engineer ? 'Engineer skill' : cost.map(([id, n]) => ITEMS[id].icon + n).join(' ')}</i></button>`;
    }).join('');
    const up = B && W.levelFor(P, PIECE_ORDER[B.i]);
    return `<div class="bbar">${cells}</div><div class="bkeys">${(P.y || 0) > 1.5 ? `<b class="good">${up ? 'Building up here (level 2)' : 'This piece only goes on the ground'}</b> · ` : ''}<kbd>Wheel</kbd>/<kbd>1</kbd>–<kbd>0</kbd> piece · <kbd>R</kbd> rotate · <kbd>Left click</kbd> place · <kbd>Right click</kbd>/<kbd>X</kbd> done <span id="bwhy"></span></div>`;
  }
  ui_dead(ses) {
    const d = ses.uiData || {}, W = ses.world;
    return `<div class="dead"><div class="dt">YOU DIED</div><div class="ds">Day ${W.day} · level ${ses.me.level}</div>
      <div class="fine">Everything you carried is in a red bag where you fell.</div>
      ${d.bed ? `<button class="big red" data-act="respawn:bed">Wake up at the bed</button>` : d.mates ? `<button class="big red" data-act="respawn:bed">Come to next to your friends</button>` : `<div class="fine">You had no bed, so there is nowhere to wake up.</div>`}
      ${ses.mode === 'guest' ? `<button class="big" data-act="respawn:new">Leave the game</button>` : ses.mode === 'host' && (d.bed || d.mates) ? '' : `<button class="big" data-act="respawn:new">${d.bed ? 'Give up — start a new game' : 'Start a new game'}</button>`}</div>`;
  }
  ui_map(ses) { return `<div class="phead"><span>Airport map</span><span class="pk">M to close</span></div><canvas id="bigMap" width="1100" height="720"></canvas><div class="mlegend"><span class="lg you">You</span><span class="lg bed">Bed</span><span class="lg npc">Survivor</span><span class="lg job">Job</span><span class="lg d3">Dangerous</span><span class="lg d2">Risky</span><span class="lg d1">Calm</span></div>`; }
  drawMap(ses) {
    const cv = document.getElementById('bigMap'); if (!cv) return;
    const c = cv.getContext('2d'), M = ses.M, B = M.bounds, W = ses.world, P = ses.me;
    const k = Math.min(cv.width / (B.x1 - B.x0), cv.height / (B.z1 - B.z0)), ox = (cv.width - (B.x1 - B.x0) * k) / 2, oz = (cv.height - (B.z1 - B.z0) * k) / 2;
    const X = (x) => ox + (x - B.x0) * k, Z = (z) => oz + (z - B.z0) * k;
    c.fillStyle = '#1B1E1A'; c.fillRect(0, 0, cv.width, cv.height);
    const dc = ['', 'rgba(90,140,90,0.28)', 'rgba(200,150,60,0.28)', 'rgba(200,60,50,0.3)'];
    for (const z of [...M.zones].reverse()) for (const r of z.rects) { c.fillStyle = dc[z.danger || 1]; c.fillRect(X(r[0]), Z(r[1]), (r[2] - r[0]) * k, (r[3] - r[1]) * k); }
    c.fillStyle = 'rgba(225,220,205,0.6)';
    for (const o of M.colliders) { if (o.off || o.movable) continue; c.fillRect(X(o.x0), Z(o.z0), Math.max(1, (o.x1 - o.x0) * k), Math.max(1, (o.z1 - o.z0) * k)); }
    c.font = '700 12px system-ui'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,250,235,0.9)';
    const seen = new Set();
    for (const z of M.zones) { if (seen.has(z.name)) continue; seen.add(z.name); const r = z.rects[0]; c.fillText(z.name, X((r[0] + r[2]) / 2), Z((r[1] + r[3]) / 2)); }
    for (const s of W.structs) { c.fillStyle = '#8FD07A'; c.fillRect(X(s.x) - 2, Z(s.z) - 2, 4, 4); }
    if (W.bed) { c.fillStyle = '#4FA8FF'; c.beginPath(); c.arc(X(W.bed.x), Z(W.bed.z), 7, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText('BED', X(W.bed.x), Z(W.bed.z) - 10); }
    for (const q of W.npcs) { if (q.state === 'hidden' || q.state === 'dead') continue; c.fillStyle = '#F2C230'; c.beginPath(); c.arc(X(q.x), Z(q.z), 5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(q.def.name, X(q.x), Z(q.z) - 8); }
    for (const q of W.npcs) { const t = W.missionTarget(q); if (!t || !q.accepted) continue; c.strokeStyle = '#FF7A3A'; c.lineWidth = 3; c.beginPath(); c.arc(X(t[0]), Z(t[1]), 10, 0, 7); c.stroke(); }
    for (const b of W.bags) if (b.deathBag) { c.fillStyle = '#E8473A'; c.fillRect(X(b.x) - 4, Z(b.z) - 4, 8, 8); }
    c.save(); c.translate(X(P.x), Z(P.z)); c.rotate(-P.yaw); c.fillStyle = '#5FD0FF'; c.beginPath(); c.moveTo(0, 10); c.lineTo(6, -6); c.lineTo(-6, -6); c.closePath(); c.fill(); c.restore();
    // north arrow
    c.fillStyle = '#fff'; c.fillText('N ↑', cv.width - 24, 20);
  }
  renderPass(ses) {
    const P = ses.me, W = ses.world, S = skillStats(P), h = W.hour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    const daysSurvived = W.day - 1 + Math.min(1, W.clock / CYCLE);
    this.s.pass.innerHTML = `<div class="bp"><div class="bpl">
      <div class="bph"><span class="air">MEADOWFIELD AIR</span><span>BOARDING PASS</span></div>
      <div class="bpn"><small>PASSENGER</small>${esc((P.name || 'Survivor').toUpperCase())}</div>
      <div class="bpg"><div><small>FLIGHT</small>MF 1227</div><div><small>SEAT</small>23C</div><div><small>TIME</small>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${W.night ? '☾' : '☀'}</div><div><small>LEVEL</small>${P.level}</div></div>
      ${bar('Health', P.hp, S.maxHp, 'hp')}${bar('Hunger', P.hunger, 100, 'hu')}${bar('Thirst', P.thirst, 100, 'th')}${bar('Stamina', P.stamina * 100, 100, 'st')}
      <div class="bpx">${P.armor > 0 ? `Armor ${Math.round(P.armor)} · ` : ''}Flashlight ${Math.round(P.battery)}% · ${W.weight(P).toFixed(1)}/${W.maxWeight(P)} kg${P.spts ? ` · <b>${P.spts} skill point${P.spts > 1 ? 's' : ''} (K)</b>` : ''}</div>
      </div><div class="bpr"><small>DAYS SURVIVED</small><div class="bpd">${daysSurvived.toFixed(1)}</div><small>DAY ${W.day}</small><div class="bc">${'▌▍▎▏▌▍▌▎▍▌▏▍▌▎'.repeat(2)}</div></div></div>`;
  }
  // ---------------------------------------------------------------- per frame
  update(ses, dt) {
    const P = ses.me, W = ses.world, E = this.el, s = this.s, inp = ses.inp, L = this.L2;
    const set = (k, v, fn) => { if (L[k] !== v) { L[k] = v; fn(v); } };
    // stamina: thin bar bottom-left (fades when full)
    set('st', Math.round(P.stamina * 100), v => { s.stam.firstElementChild.style.width = v + '%'; s.stam.classList.toggle('full', v >= 100); s.stam.classList.toggle('tired', !!ses.stamLock); });
    // ammo / what you hold: small text bottom-right
    const hk = ses.heldKind();
    let am = '';
    if (hk.kind === 'gun') am = `${hk.it.mag} <i>/ ${W.count(P, hk.D.ammo)}</i>${P.reloadT > 0 ? ' · reloading' : ''}`;
    else if (hk.kind === 'throw') am = `${ITEMS[hk.it.id].icon} ${W.count(P, hk.it.id)}`;
    set('am', am, v => { s.ammo.innerHTML = v; s.ammo.classList.toggle('hidden', !v); });
    // hotbar: shows when you switch, then fades
    this.hotT = Math.max(0, this.hotT - dt);
    const hotSig = P.hotbar.join() + P.sel + (this.hotT > 0) + P.inv.map(i => i.n).join();
    set('hot', hotSig, () => {
      s.hot.innerHTML = P.hotbar.map((u, i) => { const it = u && P.inv.find(q => q.uid === u); return `<div class="hs ${i === P.sel ? 'on' : ''}"><b>${i + 1}</b>${it ? ITEMS[it.id].icon : ''}${it && it.n > 1 ? `<i>${it.n}</i>` : ''}</div>`; }).join('') + `<div class="hn">${esc(this.holdLbl || '')}</div>`;
      s.hot.classList.toggle('show', this.hotT > 0 || ses.ui === 'inv');
    });
    // warnings only when something is wrong
    const w = [];
    if (P.hunger < 20) w.push(`<span class="${P.hunger <= 0 ? 'crit' : ''}">🍽 ${P.hunger <= 0 ? 'Starving' : 'Hungry'}</span>`);
    if (P.thirst < 20) w.push(`<span class="${P.thirst <= 0 ? 'crit' : ''}">💧 ${P.thirst <= 0 ? 'Dehydrated' : 'Thirsty'}</span>`);
    if (W.weight(P) > W.maxWeight(P)) w.push('<span>🧳 Overloaded</span>');
    if (P.lightOn && P.battery < 15) w.push('<span>🔦 Battery low</span>');
    set('warn', w.join(''), v => s.warn.innerHTML = v);
    const hpPct = P.hp / (P.maxHp || skillStats(P).maxHp);
    E.vig.classList.toggle('low', !P.dead && hpPct < 0.35);
    // mission tracker (top right): the pinned job, else the first open one
    const W2 = W, act = W2.npcs.filter(q => W2.activeMission(q));
    const pin = act.find(q => q.id === ses.missionPin) || act[0];
    const tr = pin ? (() => { const m = W2.activeMission(pin); return `<div class="tw">${esc(pin.def.name)}</div><div>${pin.ready ? 'Go back to ' + esc(pin.def.name) : esc(m.text)}${m.type === 'clear' && !pin.ready ? ` (${pin.kills}/${m.n})` : ''}</div>`; })() : '';
    set('trk', tr, v => { s.track.innerHTML = v; s.track.classList.toggle('hidden', !v); });
    // markers: the job target, survivors with work for you, your bed
    let mk = '';
    const mark = (x, z, cls, label) => {
      const p = ses.cam.screen(x, 4.5, z), d = Math.hypot(x - P.x, z - P.z);
      let sx = p.x, sy = p.y, edge = false;
      if (!p.vis || sx < 30 || sy < 30 || sx > innerWidth - 30 || sy > innerHeight - 30) {
        // off screen: pin to the edge in the right direction
        const c = ses.cam.screen(P.x, 0, P.z); let dx = p.vis ? sx - c.x : -(sx - c.x), dy = p.vis ? sy - c.y : -(sy - c.y); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const t = Math.min((innerWidth / 2 - 40) / Math.abs(dx || 1e-6), (innerHeight / 2 - 40) / Math.abs(dy || 1e-6)); sx = innerWidth / 2 + dx * t; sy = innerHeight / 2 + dy * t; edge = true;
      }
      mk += `<div class="mk ${cls} ${edge ? 'edge' : ''}" style="transform:translate(${sx.toFixed(0)}px,${sy.toFixed(0)}px)"><b>${label}</b><i>${Math.round(d)} m</i></div>`;
    };
    if (pin) { const t = W2.missionTarget(pin); if (t) mark(t[0], t[1], 'job', '◆'); }
    for (const q of W2.npcs) { if (q.state === 'dead' || q.state === 'base' || q.state === 'tobase') continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 70 && (q.state === 'hidden' || (!q.accepted && q.def.missions[q.step]) || q.ready || (q.done && W2.bed))) mark(q.x, q.z, 'npc', q.state === 'hidden' ? '?' : '!'); }
    if (W2.bed && Math.hypot(W2.bed.x - P.x, W2.bed.z - P.z) > 40) mark(W2.bed.x, W2.bed.z, 'bed', '⌂');
    for (const b of W2.bags) if (b.deathBag) mark(b.x, b.z, 'bag', '✚');
    if (mk !== L.mk) { s.marks.innerHTML = mk; L.mk = mk; }
    // co-op: room chip, teammates' name tags, the "down" veil
    if (this.netMode) set('net', `${this.netMode === 'host' ? 'Hosting' : 'Room'} ${this.netRoom} · ${W.players.size} player${W.players.size > 1 ? 's' : ''}${this.netSt === 'joined' ? '' : this.netSt === 'connecting' ? ' · connecting…' : ' · offline, retrying…'}`, v => s.net.textContent = v);
    let tags = '';
    for (const q of W.players.values()) {
      if (q === P || q.dead) continue;
      const p = ses.cam.screen(q.x, 5.4, q.z); if (!p.vis) continue;
      const x = Math.max(20, Math.min(innerWidth - 20, p.x)), y = Math.max(20, Math.min(innerHeight - 20, p.y)), hp = Math.max(0, Math.min(1, q.hp / (q.maxHp || 100)));
      tags += `<div class="tag ${q.down ? 'down' : ''}" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px)">${q.down ? `✚ REVIVE ${esc(q.name)} ${Math.max(0, Math.ceil(q.bleed || 0))}s` : esc(q.name)}${q.down ? (q.revT > 0 ? `<div class="tb"><i style="width:${Math.round(q.revT * 100)}%"></i></div>` : '') : `<div class="tb hpb"><i style="width:${Math.round(hp * 100)}%"></i></div>`}</div>`;
    }
    if (tags !== L.tags) { E.labels.innerHTML = tags; L.tags = tags; }
    set('dn', P.down ? `DOWN — ${W.players.size > 1 ? 'a teammate can revive you with E' : 'hold on'} (${Math.max(0, Math.ceil(P.bleed || 0))}s)` + (P.revT > 0 ? ` · being revived ${Math.round(P.revT * 100)}%` : '') : '', v => { s.down.textContent = v; s.down.classList.toggle('hidden', !v); });
    // cursor: a single dot
    E.cursor.classList.toggle('hidden', this.app.screen !== null);
    E.cursor.style.transform = `translate(${inp.mx}px, ${inp.my}px)`;
    E.cursor.style.setProperty('--gap', '0px');
    E.cursor.classList.toggle('onz', !!ses.aimOnZombie); E.cursor.classList.toggle('head', false);
    E.cursor.classList.toggle('menu', !!(ses.ui && ses.ui !== 'pass' && ses.ui !== 'build'));
    // open panels follow the game (chest contents, craft progress, the pass ticking)
    if (ses.ui === 'pass') { this.passT = (this.passT || 0) - dt; if (this.passT <= 0) { this.passT = 0.25; this.renderPass(ses); } }
    else if (ses.ui === 'map') { this.mapT = (this.mapT || 0) - dt; if (this.mapT <= 0) { this.mapT = 0.5; this.drawMap(ses); } }
    else if (ses.ui && ses.ui !== 'dead') {
      if (this.sig(ses) !== this.panelSig || (ses.ui === 'craft' && ses.craftJob)) this.refresh(ses);
      if (ses.ui === 'build' && ses.build && ses.build.g) { const wy = document.getElementById('bwhy'); if (wy) { const t = ses.build.g.ok ? '' : ' · ' + (ses.build.g.why || ''); if (wy.textContent !== t) wy.textContent = t; } }
    }
    if (ses.ui === 'inv') { const lb = document.getElementById('slabel'); const it = this.hoverUid && P.inv.find(i => i.uid === this.hoverUid); const t = it ? this.itemLabel(it) : 'Hover an item'; if (lb && lb.innerHTML !== t) lb.innerHTML = t; }
  }
}
