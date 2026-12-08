// Keyboard + mouse for PC. The mouse drives a virtual cursor: with pointer lock (click the game) it moves by the mouse's
// motion times the sensitivity setting and can never leave the window; without pointer lock it simply follows the real
// cursor. The character always aims at that cursor. Keys use physical codes (KeyW…), so AZERTY etc. keep WASD positions.
export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.set = settings;
    this.keys = new Set(); this.hit = new Set();
    this.mx = innerWidth / 2; this.my = innerHeight / 2;
    this.btn = [false, false, false]; this.btnHit = [false, false, false]; this.wheel = 0;
    this.dragX = 0; this.locked = false; this.enabled = false; this.onUnlock = null; this.lockFailed = false;
    const GAME_KEYS = new Set(['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash']);
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (this.enabled && GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.hit.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.btn = [false, false, false]; });
    addEventListener('mousemove', (e) => {
      if (this.locked) {
        const s = this.set.sens || 1;
        this.mx = Math.max(0, Math.min(innerWidth - 1, this.mx + e.movementX * s));
        this.my = Math.max(0, Math.min(innerHeight - 1, this.my + e.movementY * s));
        if (this.btn[1]) this.dragX += e.movementX * s;
      } else {
        if (this.btn[1]) this.dragX += e.clientX - this.mx;
        this.mx = e.clientX; this.my = e.clientY;
      }
    });
    addEventListener('mousedown', (e) => {
      if (e.button > 2) return;
      if (this.enabled && e.target === canvas && !this.locked) this.lock();
      this.btn[e.button] = true; if (this.enabled) this.btnHit[e.button] = true;
      if (e.button === 1 && this.enabled) e.preventDefault();
    });
    addEventListener('mouseup', (e) => { if (e.button <= 2) this.btn[e.button] = false; });
    addEventListener('wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => { if (this.enabled || e.target === canvas) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      document.body.classList.toggle('locked', this.locked);
      if (was && !this.locked && this.onUnlock) this.onUnlock();
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
  }
  lock() {
    if (this.locked || !this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (p && p.catch) p.catch(() => { this.lockFailed = true; });
    } catch (e) { this.lockFailed = true; }
  }
  unlock() { if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } } }
  down(code) { return this.keys.has(code); }
  pressed(code) { return this.hit.has(code); }
  // call at the end of every frame
  endFrame() { this.hit.clear(); this.btnHit = [false, false, false]; this.wheel = 0; this.dragX = 0; }
  // movement keys -> {x: strafe right, y: forward}
  moveAxis() {
    let x = 0, y = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) y += 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
}
