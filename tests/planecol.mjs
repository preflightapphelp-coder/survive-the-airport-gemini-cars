// Build 3d: the plane colliders still fit the plane models. Every vertex a walking person could bump into (below their
// head height, model units) must lie inside one of the model's collision boxes (with a small margin).
import { planeMesh } from '../js/render/models.js';
import { buildAirliner, AIR_COLLIDERS } from '../js/game/airliner.js';
import fs from 'fs';
const src = fs.readFileSync(new URL('../js/game/map.js', import.meta.url), 'utf8');
const rects = (name) => JSON.parse(src.match(new RegExp(`const ${name} = (\\[\\[.*?\\]\\]);`))[1]);
const cases = [['jet', 'jetRects', 1.55], ['cargoJ', 'jetRects', 1.55], ['regional', 'regRects', 1.6], ['biz', 'bizRects', 1.6], ['ga', 'gaRects', 2.0]];
let bad = 0;
const check = (name, P, R, head, m = 0.35) => {
  let n = 0, out = 0; const ex = [];
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (y > head) continue; n++;
    if (!R.some(([a, b, c, d, h]) => x >= a - m && x <= c + m && z >= b - m && z <= d + m && y <= h + m)) { out++; if (ex.length < 4) ex.push([x, y, z].map(v => +v.toFixed(2))); } }
  const ok = out / Math.max(1, n) < 0.003; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${out} of ${n} low vertices outside the colliders`, ex.length ? JSON.stringify(ex) : '');
};
for (const [cls, rn, s] of cases) check(cls, planeMesh(cls, '#C9473B').p, rects(rn), 4.2 / s);
// cargo turboprop rects are inline in the map
check('cargoR', planeMesh('cargoR', '#E8731C').p, [[-1.4, -10.3, 1.4, 8.5, 3.4], [-9.4, -0.4, 9.4, 2, 3.6], [-3.4, -9.8, 3.4, -8.2, 3.6], [-5.4, -0.4, -2.4, 4.3, 3.6], [2.4, -0.4, 5.4, 4.3, 3.6]], 4.2 / 1.6);
// the story airliner (local frame; the map rotates the same boxes to its parking spot)
const A = buildAirliner(); check('story airliner', [...A.shell.p, ...A.rest.p], AIR_COLLIDERS, 4.2);
console.log(bad ? 'FAILED' : 'ALL PASSED'); process.exitCode = bad ? 1 : 0;
