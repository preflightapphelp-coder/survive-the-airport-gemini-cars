// Survive the Airport: low-poly models for the survival mode. Buildable pieces (local space: centred on the origin,
// length along x, depth along z), hand-held tools and melee weapons (pointing along +z from the grip), dropped bags,
// pushable baggage carts and seat rows.
import { MB } from '../engine/mesh.js';

const WOOD = '#9A7148', WOOD2 = '#7E5A37', DARK = '#3C3A38', METAL = '#8C9096', RUST = '#8A5A3A', NAIL = '#C9CCD0';

export function pieceMesh(type) {
  const m = new MB();
  const planks = (w, h, d, y0 = 0, gap = 0.04, col = WOOD) => {   // horizontal planks stacked up to height h
    const n = Math.max(2, Math.round(h / 0.55)), ph = h / n;
    for (let i = 0; i < n; i++) m.box(((i * 37) % 5 - 2) * 0.04, y0 + i * ph, 0, w + ((i * 13) % 3) * 0.1, ph - gap, d, i % 2 ? WOOD : WOOD2);
    m.box(-w / 2 + 0.35, y0, d / 2 + 0.02, 0.22, h, 0.12, col === WOOD ? WOOD2 : col); m.box(w / 2 - 0.35, y0, d / 2 + 0.02, 0.22, h, 0.12, WOOD2);
    m.box(-w / 2 + 0.35, y0, -d / 2 - 0.02, 0.22, h, 0.12, WOOD2); m.box(w / 2 - 0.35, y0, -d / 2 - 0.02, 0.22, h, 0.12, WOOD2);
  };
  switch (type) {
    case 'wall': planks(4, 4.2, 0.5); m.box(0, 4.1, 0, 4.1, 0.15, 0.6, WOOD2); break;
    case 'doorway':
      m.box(-1.5, 0, 0, 1, 4.2, 0.5, WOOD); m.box(1.5, 0, 0, 1, 4.2, 0.5, WOOD); m.box(0, 3.4, 0, 2.1, 0.8, 0.5, WOOD2);
      for (const x of [-1.5, 1.5]) for (let y = 0.4; y < 4; y += 0.7) m.box(x, y, 0, 1.02, 0.08, 0.52, WOOD2);
      break;
    case 'door':
      m.box(-1.5, 0, 0, 1, 4.2, 0.5, WOOD); m.box(1.5, 0, 0, 1, 4.2, 0.5, WOOD); m.box(0, 3.4, 0, 2.1, 0.8, 0.5, WOOD2);
      break;   // the leaf is drawn separately (it swings)
    case 'barricade':
      for (let i = 0; i < 5; i++) m.box(-1.6 + i * 0.8, 0, 0, 0.7, 1.3 + (i % 2) * 0.4, 1.0, i % 2 ? METAL : RUST, { rz: (i % 3 - 1) * 0.08 });
      m.box(0, 1.2, 0, 4, 0.25, 1.1, WOOD2, { rz: 0.05 }); m.box(0, 1.9, 0, 3.6, 0.6, 0.9, DARK, { rz: -0.04 });
      m.box(-1.2, 0, 0, 0.3, 2.6, 0.3, RUST, { rz: 0.3 }); m.box(1.2, 0, 0, 0.3, 2.6, 0.3, RUST, { rz: -0.3 });
      break;
    case 'boards':
      for (let i = 0; i < 4; i++) m.box(0, 0.2 + i * 0.52, 0, 4.1, 0.38, 0.12, i % 2 ? WOOD : WOOD2, { rz: (i % 2 ? 0.06 : -0.05) });
      m.box(-1.7, 0, -0.1, 0.18, 2.2, 0.18, WOOD2); m.box(1.7, 0, -0.1, 0.18, 2.2, 0.18, WOOD2);
      for (let i = 0; i < 4; i++) for (const x of [-1.7, 1.7]) m.box(x, 0.35 + i * 0.52, 0.07, 0.08, 0.08, 0.05, NAIL);
      break;
    case 'spikes':
      m.box(0, 0, 0, 4, 0.18, 2, WOOD2);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) m.cyl(-1.6 + i * 0.8, 0.18, -0.6 + j * 0.6, 0.18, 0.7, NAIL, { top: 0, seg: 6 });
      break;
    case 'floor': for (let i = 0; i < 6; i++) m.box(0, 0, -1.67 + i * 0.67, 4, 0.15, 0.62, i % 2 ? WOOD : WOOD2); break;
    case 'platform':
      for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) m.box(x, 0, z, 0.35, 2.4, 0.35, WOOD2);
      for (let i = 0; i < 6; i++) m.box(0, 2.25, -1.67 + i * 0.67, 4, 0.15, 0.62, i % 2 ? WOOD : WOOD2);
      m.box(0, 2.4, -1.9, 4, 0.9, 0.12, WOOD); m.box(-1.9, 2.4, 0, 0.12, 0.9, 4, WOOD); m.box(1.9, 2.4, 0, 0.12, 0.9, 4, WOOD);
      m.box(0, 0.4, 0, 3.6, 0.15, 0.15, WOOD2, { ry: 0.78 }); m.box(0, 1.1, 0, 3.6, 0.15, 0.15, WOOD2, { ry: -0.78 });
      for (let i = 0; i < 5; i++) m.box(0, 0.25 + i * 0.42, 1.95, 1.4, 0.1, 0.25, WOOD);   // ladder rungs
      break;
    case 'stairs':   // rising along +z from the ground (local z -2.5) to deck height (z +2.5)
      for (let i = 0; i < 6; i++) { const y = 0.4 * i, z = -2.5 + 0.83 * i; m.box(0, y, z + 0.41, 2.2, 0.4, 0.83, i % 2 ? WOOD : WOOD2); }
      for (const x of [-1.15, 1.15]) { m.box(x, 0, 0, 0.14, 0.3, 5, WOOD2, { rx: -0.45 }); m.box(x, 1.3, 0.2, 0.1, 0.1, 5.2, WOOD, { rx: -0.45 }); for (const z of [-1.8, 0, 1.8]) m.box(x, 0, z, 0.1, 1.3 + (z + 2.5) * 0.48, 0.1, WOOD2); }
      break;
    case 'campfire':
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; m.sph(Math.cos(a) * 0.75, 0.15, Math.sin(a) * 0.75, 0.42, 0.3, 0.36, '#7D7A74'); }
      for (let i = 0; i < 4; i++) m.box(0, 0.1, 0, 1.3, 0.2, 0.2, '#4E3420', { ry: i * 0.8 });
      m.disc(0, 0, 0.55, 0.05, '#1E1814', 10);
      break;
    case 'bed':
      m.box(0, 0, 0, 2.2, 0.45, 4, WOOD2); m.box(0, 0.45, 0, 2.0, 0.35, 3.8, '#5C7FA8'); m.box(0, 0.8, -1.4, 1.5, 0.25, 0.8, '#E8E4DA');
      m.box(0, 0.8, 0.5, 2.02, 0.12, 2.6, '#8E3B3B'); m.box(0, 0.45, -2, 2.2, 1.0, 0.15, WOOD);
      break;
    case 'chest':
      m.box(0, 0, 0, 2.4, 1.1, 1.4, WOOD); m.box(0, 1.1, 0, 2.5, 0.3, 1.5, WOOD2);
      m.box(0, 0.2, 0.71, 2.42, 0.12, 0.04, METAL); m.box(0, 0.85, 0.71, 2.42, 0.12, 0.04, METAL); m.box(0, 0.95, 0.74, 0.3, 0.35, 0.06, '#C9A640');
      break;
    case 'collector':
      for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) m.box(x, 0, z, 0.15, 2.0, 0.15, WOOD2);
      m.cyl(0, 0, 0, 1.4, 1.5, '#4A6FA5'); m.cyl(0, 1.5, 0, 1.45, 0.08, '#36507A');
      m.cyl(0, 2.0, 0, 2.2, 0.5, '#D9D4C8', { top: 0.15, seg: 12 }); m.cyl(0, 2.0, 0, 2.25, 0.06, '#B8B2A4');
      break;
    case 'workbench':
      m.box(0, 1.35, 0, 3.2, 0.25, 1.6, WOOD); for (const [x, z] of [[-1.45, -0.65], [1.45, -0.65], [-1.45, 0.65], [1.45, 0.65]]) m.box(x, 0, z, 0.2, 1.35, 0.2, WOOD2);
      m.box(0, 0.4, 0, 3, 0.12, 1.4, WOOD2); m.box(-0.9, 1.6, 0.1, 0.8, 0.2, 0.4, METAL); m.box(0.8, 1.6, -0.2, 0.15, 0.1, 0.9, RUST, { ry: 0.4 });
      m.box(1.2, 1.6, 0.4, 0.5, 0.35, 0.4, '#C23B2E'); m.box(-1.4, 1.6, -0.5, 0.3, 0.5, 0.3, '#4A6FA5');
      break;
    case 'generator':
      m.box(0, 0, 0, 2.2, 0.15, 1.6, DARK); m.box(0, 0.15, 0, 1.9, 1.2, 1.3, '#C9A12E'); m.box(0, 1.35, 0, 1.6, 0.3, 1.1, '#3A3A3C');
      m.cyl(-0.55, 0.4, 0.66, 0.5, 0.1, DARK, { axis: 'z' }); m.box(0.6, 0.9, 0.66, 0.4, 0.25, 0.05, '#2E2E30');
      m.box(0.6, 0.95, 0.69, 0.08, 0.08, 0.03, '#4BE37A', { emi: 1.2 });
      for (const x of [-1, 1]) m.box(x, 0.15, 0, 0.08, 1.3, 1.4, DARK);
      break;
    case 'light':
      m.box(0, 0, 0, 1, 0.15, 1, DARK); m.box(0, 0.15, 0, 0.18, 3.9, 0.18, METAL);
      m.box(0, 3.9, 0, 0.9, 0.5, 0.5, '#2E2E30', { rx: -0.35 }); m.box(0, 4.0, 0.22, 0.75, 0.35, 0.05, '#FFF6D8', { emi: 1.4, rx: -0.35 });
      break;
  }
  return m;
}
export function doorLeafMesh() {
  const m = new MB();
  for (let i = 0; i < 4; i++) m.box(-1 + 0.25 + i * 0.5, 0, 0, 0.46, 3.4, 0.25, i % 2 ? WOOD : WOOD2);
  m.box(0, 0.6, 0.14, 2, 0.25, 0.08, WOOD2); m.box(0, 2.6, 0.14, 2, 0.25, 0.08, WOOD2); m.box(0, 1.6, 0.14, 2.3, 0.2, 0.08, WOOD2, { rz: 0.9 });
  m.box(0.75, 1.6, 0.2, 0.12, 0.12, 0.12, '#C9A640');
  return m;
}
export function flameMesh() { const m = new MB(); m.cone(0, 0, 0, 0.9, 1.2, '#FFB040', { emi: 2.2 }); m.cone(0, 0, 0, 0.5, 1.7, '#FFE28A', { emi: 2.5 }); return m; }
export function waterMesh() { const m = new MB(); m.cyl(0, 0, 0, 1.25, 0.06, '#7FB6E8', { emi: 0.3 }); return m; }

// a held tool / melee weapon / throwable: grip at the origin, pointing along +z (the view tips it forward)
export function toolMesh(id) {
  const m = new MB();
  const handle = (len, col = '#5A3E28', d = 0.16) => m.box(0, -0.08, -0.2, d, d, len, col);
  switch (id) {
    case 'axe': handle(2.1, '#B5362C'); m.box(0, -0.25, 1.65, 0.12, 0.55, 0.55, '#C9CCD0'); m.box(0, -0.6, 1.65, 0.08, 0.35, 0.6, '#E8EAEC'); m.box(0, 0.25, 1.7, 0.14, 0.3, 0.2, DARK); break;
    case 'pipe': m.cyl(0, 0, -0.2, 0.2, 2.0, '#8C9096', { axis: 'z' }); m.box(0, -0.1, -0.25, 0.24, 0.24, 0.5, '#2E2E30'); break;
    case 'golf': m.cyl(0, 0, -0.2, 0.08, 2.2, '#C9CCD0', { axis: 'z' }); m.box(0, -0.12, -0.25, 0.14, 0.14, 0.5, '#1B1B1F'); m.box(0, -0.2, 2.0, 0.14, 0.32, 0.45, '#E8EAEC'); break;
    case 'spear': m.cyl(0, 0, -0.4, 0.16, 2.8, '#8C9096', { axis: 'z' }); m.box(0, -0.12, 0.6, 0.22, 0.22, 0.35, '#7A6A52'); m.cone(0, 0, 2.4, 0.22, 0.8, '#D0D4D8', { axis: 'z' }); break;
    case 'nailbat': m.cyl(0, 0, -0.2, 0.18, 0.8, '#7E5A37', { axis: 'z' }); m.cyl(0, 0, 0.6, 0.34, 1.4, '#9A7148', { axis: 'z', top: 1.3 }); for (let i = 0; i < 8; i++) m.box(Math.cos(i) * 0.18, Math.sin(i) * 0.18 - 0.03, 0.9 + (i % 4) * 0.25, 0.04, 0.04, 0.35, NAIL, { ry: Math.PI / 2, rz: i }); break;
    case 'crowbar': m.box(0, -0.06, -0.2, 0.12, 0.12, 2.0, '#B5362C'); m.box(0, -0.06, 1.75, 0.12, 0.4, 0.12, '#B5362C', { rx: -0.5 }); break;
    case 'hammer': handle(1.1); m.box(0, -0.2, 0.85, 0.22, 0.4, 0.5, '#5A5E66', { ry: Math.PI / 2 }); break;
    case 'wrench': m.box(0, -0.06, -0.2, 0.1, 0.22, 1.2, '#9CA0A6'); m.box(0, -0.15, 0.95, 0.12, 0.4, 0.3, '#9CA0A6'); break;
    case 'torch': handle(1.2, '#5A3E28', 0.2); m.sph(0, 0.05, 1.05, 0.32, 0.32, 0.4, '#C8B090'); m.cone(0, 0.1, 1.0, 0.45, 0.8, '#FFB040', { emi: 2.2 }); break;
    case 'flashlight': m.cyl(0, 0, -0.1, 0.22, 0.8, '#2E2E30', { axis: 'z' }); m.cyl(0, 0, 0.65, 0.3, 0.12, '#FFF6D8', { axis: 'z', emi: 1.5 }); break;
    case 'bottle': m.cyl(0, -0.1, 0, 0.32, 0.6, '#3D7A4A', { axis: 'z' }); m.cyl(0, -0.1, 0.6, 0.14, 0.3, '#3D7A4A', { axis: 'z' }); break;
    case 'molotov': m.cyl(0, -0.1, 0, 0.32, 0.6, '#6E8A3A', { axis: 'z' }); m.cyl(0, -0.1, 0.6, 0.14, 0.3, '#6E8A3A', { axis: 'z' }); m.box(0, -0.05, 0.85, 0.14, 0.14, 0.3, '#E8E0D0'); m.cone(0, 0, 1.0, 0.25, 0.4, '#FFB040', { axis: 'z', emi: 2 }); break;
    case 'frag': m.sph(0, 0, 0.2, 0.5, 0.6, 0.5, '#3D4A2E'); m.box(0, 0.3, 0.2, 0.16, 0.2, 0.16, '#B5A040'); break;
    default: m.box(0, -0.1, 0, 0.3, 0.3, 0.3, '#888'); break;
  }
  return m;
}
export function bagMesh(death) {
  const m = new MB(), c = death ? '#B5362C' : '#4A5A3A';
  m.sph(0, 0.5, 0, 1.3, 1.0, 1.0, c); m.box(0, 0.95, 0, 0.3, 0.35, 0.3, '#2A2A2A'); m.box(0, 0.4, 0.48, 0.7, 0.4, 0.1, death ? '#8E2A22' : '#3A4A2E');
  return m;
}
export function cartMesh() {
  const m = new MB();
  m.box(0, 0.7, 0, 2.6, 0.18, 4.4, '#5F6670'); m.box(-1.28, 0.88, 0, 0.08, 1.5, 4.4, '#7A818B'); m.box(1.28, 0.88, 0, 0.08, 1.5, 4.4, '#7A818B');
  m.box(0, 0.88, 2.15, 2.6, 2.0, 0.08, '#7A818B'); m.box(0, 2.4, 0, 2.7, 0.12, 4.6, '#3D6FB8');
  for (const [x, z] of [[-1, -1.6], [1, -1.6], [-1, 1.6], [1, 1.6]]) m.cyl(x, 0.35, z, 0.7, 0.3, '#1E1E20', { axis: 'x' });
  m.box(0, 0.6, -2.6, 0.18, 0.18, 1.0, '#3A3A3C');
  m.box(-0.5, 0.88, -0.8, 1.1, 0.9, 1.6, '#7A3B2E'); m.box(0.55, 0.88, 0.6, 1.0, 1.0, 1.5, '#2F4F7A'); m.box(-0.4, 0.88, 1.2, 1.0, 0.6, 1.2, '#3F5A3A');
  return m;
}
export function seatsMesh() {
  const m = new MB();
  m.box(0, 0, 0, 5.6, 0.12, 0.6, '#2E2E30'); m.box(-2.3, 0, 0, 0.15, 0.85, 0.15, '#5A5E66'); m.box(2.3, 0, 0, 0.15, 0.85, 0.15, '#5A5E66');
  for (let i = 0; i < 4; i++) { const x = -2.1 + i * 1.4; m.box(x, 0.85, 0, 1.25, 0.18, 1.1, '#2F4F7A'); m.box(x, 1.0, -0.5, 1.25, 1.05, 0.18, '#2F4F7A'); m.box(x + 0.68, 1.0, 0, 0.1, 0.4, 1.0, '#5A5E66'); }
  return m;
}
