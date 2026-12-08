// Over-the-shoulder-from-above shooter camera: perspective, a fixed compass heading (north up by default; hold the middle
// mouse button to turn it), smooth follow. Movement is defined in this camera's frame: W = away from the camera
// (up the screen), S = toward it, A/D = screen left/right — never tied to the way the character is facing.
import { perspective, lookAt, mul, invert } from '../engine/math.js';

export class ShooterCam {
  constructor() {
    this.yaw = 0;             // 0: the camera sits south of the player looking north (-z)
    this.pitch = 0.92;        // ~53° down (tilted back a little: you see further ahead)
    this.dist = 36; this.fov = 50 * Math.PI / 180;
    this.tx = 0; this.ty = 0; this.tz = 0; this.w = 1; this.h = 1;
    this.shake = 0; this.zoom = 1;
  }
  setSize(w, h) { this.w = w; this.h = h; }
  // unit vectors on the ground for "forward" (up the screen) and "right"
  forward() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  right() { return [Math.cos(this.yaw), -Math.sin(this.yaw)]; }
  follow(x, y, z, dt, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 9);
    this.tx += (x - this.tx) * k; this.ty += (y - this.ty) * k; this.tz += (z - this.tz) * k;
  }
  compute(t = 0) {
    const D = this.dist * this.zoom, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let sx = 0, sz = 0;
    if (this.shake > 0.001) { sx = Math.sin(t * 73) * this.shake * 0.5; sz = Math.cos(t * 61) * this.shake * 0.5; }
    const tgt = [this.tx + sx, this.ty + 1.5, this.tz + sz];
    this.eye = [tgt[0] + Math.sin(this.yaw) * cp * D, tgt[1] + sp * D, tgt[2] + Math.cos(this.yaw) * cp * D];
    this.view = lookAt(this.eye, tgt, [0, 1, 0]);
    this.proj = perspective(this.fov, this.w / this.h, 2, 900);
    this.vp = mul(this.proj, this.view);
    this.ivp = invert(this.vp);
  }
  // world ray under a screen point
  ray(sx, sy) {
    const nx = (sx / this.w) * 2 - 1, ny = 1 - (sy / this.h) * 2, m = this.ivp;
    const un = (z) => { const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; };
    const a = un(-1), b = un(1), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
    return { o: a, d: [d[0] / l, d[1] / l, d[2] / l] };
  }
  // where a ray meets the horizontal plane y = h
  plane(ray, h) {
    if (Math.abs(ray.d[1]) < 1e-6) return null;
    const t = (h - ray.o[1]) / ray.d[1]; if (t < 0) return null;
    return [ray.o[0] + ray.d[0] * t, h, ray.o[2] + ray.d[2] * t];
  }
  screen(x, y, z) {
    const m = this.vp;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    return { x: (cx / cw * 0.5 + 0.5) * this.w, y: (1 - (cy / cw * 0.5 + 0.5)) * this.h, vis: cw > 0 };
  }
}
