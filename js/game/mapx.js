// Survive the Airport: the rest of the airport, only built for survival mode. Terminal 2 (baggage claim, security,
// shops, crew lounge, first aid, pharmacy, a second food court), Concourses C and D with many gates, the west apron,
// GA T-hangars, two cargo hangars with a cargo ramp, a maintenance hangar, a fuel depot, longer runways plus a second
// runway, and parking north and east. Also the survival areas (danger 1-3), loot containers and survivor locations.
import { MB, shade } from '../engine/mesh.js';
import { planeMesh, vehicleMesh, buildingMesh, PAL } from '../render/models.js';

export function extendSurvival(M, H) {
  const { stat, ground, col, wall, building, solid, prop, fence, rbox, pave, cont, car, bag, planter, bin, hangarBay, jetRects, gaRects, regRects, rnd } = H;
  const sign = (text, x, y, z, w, h, bg, fg, face = 1) => M.signs.push({ text, x, y, z, w, h, face, bg, fg });

  // ---------------- areas: name + danger (1 calm .. 3 dangerous). Specific sub-areas go first.
  const old = { apron: 1, terminal: 2, wcon: 2, econ: 2, landside: 1, hangars: 2, tower: 3, field: 1 };
  for (const Z of M.zones) { Z.danger = old[Z.id] || 1; Z.active = true; }
  M.zones.unshift(
    { id: 'checkpoint', name: 'T1 Security Checkpoint', rects: [[-45, -92, 45, -70]], danger: 3, active: true },
    { id: 'foodcourt', name: 'T1 Food Court', rects: [[-80, -110, -40, -66]], danger: 2, active: true },
    { id: 't2sec', name: 'T2 Security', rects: [[-632, -264, -548, -224]], danger: 3, active: true },
    { id: 'claim', name: 'T2 Baggage Claim', rects: [[-720, -270, -640, -170]], danger: 2, active: true },
    { id: 'cargo', name: 'Cargo Hangars', rects: [[300, -340, 760, -80]], danger: 3, active: true },
  );
  M.zones.push(
    { id: 't2', name: 'Terminal 2', rects: [[-720, -300, -440, -170]], danger: 2, active: true },
    { id: 'ccon', name: 'Concourse C', rects: [[-700, -170, -670, 62]], danger: 2, active: true },
    { id: 'dcon', name: 'Concourse D', rects: [[-470, -170, -440, 62]], danger: 2, active: true },
    { id: 'apron2', name: 'West Apron', rects: [[-670, -170, -470, 82], [-780, -300, -700, 82]], danger: 1, active: true },
    { id: 'ga', name: 'GA Field', rects: [[-440, -160, -300, 82]], danger: 1, active: true },
    { id: 'landside2', name: 'T2 Parking', rects: [[-780, -560, -300, -300]], danger: 1, active: true },
    { id: 'north', name: 'North Road', rects: [[-300, -560, 300, -260], [-300, -300, -110, -160]], danger: 1, active: true },
    { id: 'eastlots', name: 'Rental Car Lots', rects: [[300, -560, 760, -340], [110, -560, 300, -160]], danger: 1, active: true },
    { id: 'mx', name: 'Maintenance & Fuel', rects: [[300, -80, 760, 155]], danger: 2, active: true },
    { id: 'runways', name: 'Runways', rects: [[-780, 82, 760, 480]], danger: 1, active: true },
  );

  // ---------------- ground: runways, taxiways, aprons, roads
  pave(-780, 96, 760, 114, '#8A867F', 0.04);                    // taxiway A, full length
  pave(-780, 155, 760, 187, '#6E6B68', 0.05);                   // runway 9/27, full length
  for (let x = -770; x < 750; x += 16) if (x < -296 || x > 290) ground.strip(x, 171, x + 9, 171, 0.7, 0.08, PAL.white);
  for (let x = -776; x <= 752; x += 24) if (x < -300 || x > 300) for (const z of [154.5, 187.5]) { stat.cyl(x, 0, z, 0.5, 0.7, '#E8E8E0', { seg: 6 }); M.lights.push([x, 0.8, z]); stat.sph(x, 0.85, z, 0.45, 0.45, 0.45, '#FFF2C8', { emi: 1.4, tiny: true }); }
  pave(-740, 400, 740, 432, '#6E6B68', 0.05);                   // runway 2
  for (let x = -730; x < 730; x += 16) ground.strip(x, 416, x + 9, 416, 0.7, 0.08, PAL.white);
  for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) ground.strip(sx * 720 + (k - 4) * 3 * sx, 403, sx * 720 + (k - 4) * 3 * sx, 413, 1.2, 0.08, PAL.white);
  pave(-740, 320, 740, 336, '#8A867F', 0.04);                   // taxiway B
  for (const x of [-500, -200, 200, 500]) pave(x - 9, 187, x + 9, 400, '#8A867F', 0.04);
  for (let x = -736; x <= 736; x += 24) for (const z of [318.5, 337.5]) { stat.sph(x, 0.4, z, 0.4, 0.4, 0.4, '#3A8CFF', { emi: 1.8, tiny: true }); }
  pave(-720, -170, -440, 82, '#A9A196', 0.03);                  // west apron
  pave(-780, -300, -700, 82, '#9E978C', 0.03);
  pave(-440, -160, -300, 82, '#9E978C', 0.03);                  // GA ramp
  pave(-720, -302, -438, -168, '#CFC8BC', 0.04);                // T2 floor
  pave(-702, -170, -668, 62, '#CFC8BC', 0.045); pave(-472, -170, -438, 62, '#CFC8BC', 0.045);
  pave(300, -340, 760, -80, '#9E978C', 0.03);                   // cargo ramp
  pave(300, -80, 760, 155, '#A39C91', 0.03);                    // maintenance & fuel ramp
  pave(-780, -560, -300, -302, '#7F8288', 0.03);                // T2 landside
  pave(-720, -330, -440, -306, '#5B6066', 0.05);                // T2 drop-off
  pave(-780, -412, 760, -392, '#5B6066', 0.05);                 // the long service road north
  pave(-12, -392, 12, -260, '#5B6066', 0.05);                   // link to the T1 landside
  pave(110, -560, 760, -420, '#7F8288', 0.03);                  // rental car lots
  for (let x = -770; x < 750; x += 12) ground.strip(x, -402, x + 6, -402, 0.4, 0.07, '#F2E2A0');

  // ---------------- Terminal 2
  const T2 = building('t2', -720, -300, -440, -170, { h: 12, roof: '#D8D2C6' });
  const WH = { h: 12, glass: true };
  wall(T2, 'x', -300, -720, -440, { ...WH, gaps: [[-580, 14], [-650, 10]] });
  wall(T2, 'x', -170, -720, -440, { ...WH, gaps: [[-685, 10], [-455, 10], [-570, 16]] });
  wall(T2, 'z', -720, -300, -170, WH); wall(T2, 'z', -440, -300, -170, { ...WH, gaps: [[-200, 10]] });
  T2.hi.arch(-580, 12.6, -235, 120, 9, 120, PAL.steel, {});
  const room = (x0, z0, x1, z1, gapX) => { wall(T2, 'x', z1, x0, x1, { h: 7, t: 0.8, gaps: [[gapX, 4]], col: '#E8E2D6' }); if (x0 > -719) wall(T2, 'z', x0, z0, z1, { h: 7, t: 0.8, col: '#E8E2D6' }); if (x1 < -441) wall(T2, 'z', x1, z0, z1, { h: 7, t: 0.8, col: '#E8E2D6' }); };
  // crew lounge (NW): lockers, couches. First aid (north middle): beds, cabinets. Pharmacy (NE): shelves.
  room(-720, -300, -680, -272, -700);
  for (let x = -716; x < -684; x += 4) { solid(T2.lo, x, -299.4, x + 3, -297.6, 4.2, '#7A8A9A'); }
  for (const x of [-712, -700, -688]) cont('locker', x + 1.5, -296);
  solid(T2.lo, -716, -286, -704, -282, 1.4, '#6B4A33'); solid(T2.lo, -698, -286, -686, -282, 1.4, '#6B4A33');
  room(-520, -300, -490, -275, -505);
  for (const x of [-516, -498]) { solid(T2.lo, x, -296, x + 5, -288, 1.6, '#E8E8EE'); T2.lo.box(x + 2.5, 1.6, -294.5, 4.6, 0.3, 2, '#9CC8E8'); }
  solid(T2.lo, -506, -299.4, -494, -297.4, 3.4, '#E8E8EE'); T2.lo.box(-500, 2.2, -297.3, 3, 1, 0.1, '#D9443A', { emi: 0.6 });
  cont('medical', -500, -295.6); cont('medical', -510, -291);
  room(-480, -300, -440, -275, -460);
  for (let x = -476; x < -446; x += 6) { solid(T2.lo, x, -293, x + 4, -291.6, 3.2, '#D8D0C2'); cont('medical', x + 2, -289.8); }
  sign('PHARMACY', -460, 1.0, -274.45, 10, 1.4, '#2F8F5A', '#FFFFFF'); sign('FIRST AID', -505, 1.0, -274.45, 10, 1.4, '#B53A33', '#FFFFFF'); sign('CREW ONLY', -700, 1.0, -271.45, 10, 1.4, '#203048', '#F2C230');
  // shops along the north wall
  for (let x = -664; x < -530; x += 14) { if ((x < -644 && x + 10 > -656) || (x < -572 && x + 10 > -588)) continue; solid(T2.lo, x, -299.4, x + 10, -296.6, 3.4, ['#3E6FB8', '#C9473B', '#E0A030', '#4C8A5A'][Math.abs(x) % 4]); for (const y of [1.2, 2.3]) T2.lo.box(x + 5, y, -296.4, 9.6, 0.15, 0.4, '#2A2D33'); cont('shop', x + 5, -294.6); }
  // baggage claim: three carousels with bags
  for (const [i, z] of [[0, -252], [1, -228], [2, -204]].map(a => a)) {
    solid(T2.lo, -705, z - 3, -660, z + 3, 1.2, '#5B6066'); T2.lo.box(-682.5, 1.2, z, 45.4, 0.12, 6.4, '#2A2D33');
    for (let k = 0; k < 14; k++) bag(T2.lo, -703 + k * 3.2, z + (k % 2 ? 1.6 : -1.6), ['#3E6FB8', '#2A2D33', '#C9473B', '#4C8A5A', '#E0B23A', '#7C55C9'][(k + i) % 6], k * 0.5, 1.32);
    for (const x of [-698, -684, -670]) cont('carousel', x, z + 4.2, i === 2 && x === -670 ? 'teddy' : null);
  }
  sign('BAGGAGE CLAIM', -682, 1.0, -186.6, 14, 1.6, '#203048', '#FFFFFF');
  T2.lo.box(-682, 0, -186.8, 0.3, 1.0, 0.3, '#8A8F96');
  // security checkpoint (danger): four lanes, lockers
  for (const x of [-620, -606, -592, -578, -564]) { solid(T2.lo, x - 1.6, -258, x + 1.6, -244, 2.2, '#5B6670'); T2.lo.box(x, 2.2, -251, 3.4, 0.2, 14.2, '#3A3F46'); }
  for (const [x, z] of [[-628, -232], [-558, -232], [-628, -262]]) cont('security', x, z);
  solid(T2.lo, -559, -264, -555, -252, 4, '#7A8A9A'); cont('security', -553.4, -258);
  sign('SECURITY', -592, 1.0, -228.6, 10, 1.4, '#203048', '#FFFFFF'); T2.lo.box(-592, 0, -228.8, 0.3, 1.0, 0.3, '#8A8F96');
  // food court 2 + gate counters + seats
  for (const [x0, c] of [[-536, '#C9473B'], [-522, '#3E8C4A'], [-508, '#E0A030']]) { solid(T2.lo, x0 - 6, -252, x0 + 6, -248, 2.4, '#D8D0C2'); T2.lo.box(x0, 1.0, -247.9, 11, 1.0, 0.06, c, { emi: 0.25 }); cont('kitchen', x0, -246.2); }
  for (const [x, z] of [[-530, -232], [-512, -232], [-494, -232], [-530, -216], [-494, -216]]) { T2.lo.cyl(x, 0, z, 0.4, 2.2, '#8A9096', { seg: 6 }); T2.lo.cyl(x, 2.2, z, 3.2, 0.14, '#EDE8DE', { seg: 12 }); col(x - 1.5, z - 1.5, x + 1.5, z + 1.5, 2.3); }
  for (const z of [-200, -186]) for (const x0 of [-640, -610, -480]) { solid(T2.lo, x0, z - 0.8, x0 + 22, z + 0.8, 1.3, '#2F3B52'); T2.lo.box(x0 + 11, 1.3, z - 0.7, 22, 1.2, 0.3, '#2F3B52'); }
  for (const [x, z] of [[-560, -190], [-600, -280], [-470, -240], [-650, -240]]) planter(T2.lo, x, z);
  for (const [x, z] of [[-625, -190], [-545, -178], [-505, -195], [-660, -275]]) { bin(T2.lo, x, z); }
  for (const [x, z, c, r] of [[-615, -215, '#3E6FB8', 0.3], [-575, -200, '#C9473B', 1], [-545, -270, '#2A2D33', 2], [-462, -205, '#4C8A5A', 0.6], [-655, -178, '#E0B23A', 1.4]]) { bag(T2.lo, x, z, c, r); cont('suitcase', x, z + 1.5); }
  for (const [x, z] of [[-600, -176], [-540, -176]]) { T2.lo.box(x, 0, z, 0.5, 3.0, 0.5, '#3A3D42'); T2.lo.box(x, 3.0, z, 7, 3.4, 0.5, '#1A1D22'); for (let r = 0; r < 6; r++) T2.lo.box(x, 3.3 + r * 0.5, z - 0.27, 6.4, 0.32, 0.04, r % 2 ? '#F2C230' : '#E8E8DE', { emi: 1.1 }); col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 6.4); }
  sign('TERMINAL 2', -580, 1.0, -169.25, 14, 1.8, '#2C5F9E', '#FFFFFF');

  // ---------------- Concourses C and D: long piers with gates every 50 units
  for (const [id, x0, x1, side, name] of [['ccon', -700, -670, 1, 'CONCOURSE C'], ['dcon', -470, -440, -1, 'CONCOURSE D']]) {
    const C = building(id, x0, -170, x1, 62, { roof: '#D8D2C6' });
    const inner = side > 0 ? x1 : x0, outer = side > 0 ? x0 : x1;
    wall(C, 'z', inner, -170, 62, { gaps: [[-110, 8], [-10, 8]], glass: true });
    wall(C, 'z', outer, -170, 62, { gaps: [[40, 8]], glass: true });
    wall(C, 'x', 62, x0, x1, { glass: true });
    const xi = inner - side * 4;
    for (const [k, z] of [-140, -90, -40, 10].entries()) {
      solid(C.lo, xi - 2, z - 1.5, xi + 2, z + 1.5, 2.2, '#2F3B52'); C.lo.box(xi, 2.2, z, 4.4, 0.6, 3.4, '#5A6C86', { emi: 0.3 });
      cont('gate', xi - side * 2.9, z, id === 'ccon' && k === 2 ? 'flightbag' : null);
      const sx = (x0 + x1) / 2 + side * 4;
      for (const dz of [10, 17]) { solid(C.lo, sx - 7, z + dz - 0.8, sx + 7, z + dz + 0.8, 1.3, '#3B4A5E'); C.lo.box(sx, 1.3, z + dz + 0.7, 14, 1.2, 0.3, '#3B4A5E'); }
      cont('seat', sx, z + 8.6);
      const bx = outer + side * 3; bag(C.lo, bx, z + 25, ['#C9473B', '#3E6FB8', '#2A2D33', '#E0B23A'][k], k); cont('suitcase', bx + side * 1.6, z + 25);
      // jet bridge out of the outer wall + a parked jet at each other gate
      const bxo = outer - side * 26;
      rbox(stat, Math.min(outer, bxo), 5.2, z - 2.2, Math.max(outer, bxo), 9, z + 2.2, '#B6C2CE');
      stat.cyl(outer - side * 24, 0, z, 1.0, 5.2, PAL.dark, { seg: 8 }); col(outer - side * 24.6, z - 0.6, outer - side * 23.4, z + 0.6, 5.2);
    }
    sign(name, (x0 + x1) / 2, 1.0, 62.75, 14, 1.6, '#203048', '#F2C230');
  }
  prop(planeMesh('jet', '#4C8A5A'), -740, -90, Math.PI / 2, 1.55, jetRects);
  prop(planeMesh('jet', '#C9473B'), -740, 10, Math.PI / 2, 1.55, jetRects);
  // west apron between the piers: parked jets, catering trucks, carts, containers
  const catering = () => { const m = new MB(); m.box(0, 0.5, 2.6, 2.3, 1.9, 1.8, '#F5F2EA'); m.box(0, 1.5, 3.52, 2.0, 0.8, 0.08, PAL.glassDark, { emi: 0.2 }); m.box(0, 0.4, -0.4, 2.0, 0.35, 5.6, PAL.dark); m.box(0, 2.2, -0.6, 2.5, 2.4, 4.8, '#E8E4DA'); m.box(0, 2.4, 1.85, 2.52, 0.4, 0.06, '#3E6FB8'); for (const z of [-2.4, 2.3]) for (const x of [-1.1, 1.1]) m.cyl(x, 0.5, z, 1.0, 0.4, PAL.tire, { axis: 'x', seg: 10 }); m.box(0, 1.2, -0.6, 1.6, 1.0, 3.6, '#9AA0A6'); return m; };
  prop(planeMesh('jet', '#3D8CD9'), -600, -100, Math.PI, 1.55, jetRects);
  prop(planeMesh('jet', '#E0A030'), -545, 20, Math.PI, 1.55, jetRects);
  for (const [x, z, yaw] of [[-640, -40, 0], [-505, -110, Math.PI / 2], [-580, 55, 0], [-700, 75, Math.PI / 2]]) { prop(catering(), x, z, yaw, 2, [[-1.25, -3.2, 1.25, 3.6, 4.8]]); cont('catering', x + Math.cos(yaw) * 3.4, z - Math.sin(yaw) * 3.4); }
  for (const [x, z] of [[-620, 0], [-520, -60], [-660, -130]]) { prop(vehicleMesh('bag'), x, z, 0, 2, [[-0.95, -4.3, 0.95, 3.2, 1.9]]); cont('cart', x - 2.6, z); }
  for (const [x, z] of [[-560, -150], [-552, -150], [-480, 40], [-620, 70]]) { const u = new MB(); u.box(0, 0.3, 0, 2.2, 0.35, 2.6, '#55595F'); u.box(0.25, 0.65, 0, 1.6, 1.7, 2.3, '#C8CDD2'); u.wedge(-0.75, 0.65, 0, 0.5, 1.2, 2.3, '#C8CDD2'); prop(u, x, z, 0, 2.2, [[-1.1, -1.3, 1.1, 1.3, 2.35]]); cont('cargo', x + 3.2, z); }

  // ---------------- GA field: T-hangars and small planes
  for (const [x, z] of [[-385, -130], [-334, -130], [-385, -70], [-334, -70], [-385, -10], [-334, -10]]) { prop(buildingMesh('thangar'), x, z, Math.PI, 2.2, [[-7, -2.2, 7, 5, 4.5]]); cont('toolbox', x, z - 12.6); }
  for (const [x, z, c] of [[-385, 45, '#D2493F'], [-335, 52, '#3E6FB8'], [-360, 25, '#E0A030']]) prop(planeMesh('ga', c), x, z, 0, 2.0, gaRects);
  sign('GA PARKING', -410, 1.2, 35.2, 10, 1.4, '#2F6FD0', '#FFFFFF'); stat.box(-410, 0, 35, 0.3, 1.2, 0.3, '#8A8F96');

  // ---------------- Cargo: two hangar bays facing a yard, cargo ramp with freighters
  hangarBay('cargo1', 360, -330, 500, -240, 1);
  hangarBay('cargo2', 560, -330, 700, -240, -1);
  for (const [bx0, flip] of [[364, 1], [564, -1]]) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = bx0 + 10 + i * 30, z = -322 + j * 26;
      const u = new MB(); for (const dy of [0, 2.4]) { u.box(0, dy + 0.3, 0, 2.2, 0.35, 2.6, '#55595F'); u.box(0.25, dy + 0.65, 0, 1.6, 1.7, 2.3, ['#C8CDD2', '#B9C7D6', '#C9B9A3'][(i + j) % 3]); }
      prop(u, x, z, 0, 2.2, [[-1.1, -1.3, 1.1, 1.3, 4.8]]); cont('cargo', x + 3.2, z);
      if ((i + j) % 2 === 0) { solid(stat, x + 9, z - 3, x + 15, z + 3, 2.2, '#9A6A3C'); cont('wood', x + 12, z + 4.2); }
    }
    for (const z of [-326, -300]) { solid(stat, bx0 + 124 * (flip > 0 ? 1 : 0) + 2 * flip, z, bx0 + 124 * (flip > 0 ? 1 : 0) + 6 * flip, z + 5, 3.2, '#C9473B'); }
    cont('toolbox', flip > 0 ? 486 : 574, -323, flip < 0 ? 'fuse' : null); cont('toolbox', flip > 0 ? 486 : 574, -297);
    prop(vehicleMesh('tug'), bx0 + 60, -258, Math.PI / 2, 2.3, [[-1.3, -2.1, 1.3, 2.4, 1.6]]); cont('vehicle', bx0 + 60, -254);
  }
  sign('CARGO', 430, 1.2, -239.2, 8, 1.4, '#E8731C', '#FFFFFF'); sign('CARGO', 630, 1.2, -239.2, 8, 1.4, '#E8731C', '#FFFFFF');
  prop(planeMesh('cargoJ', '#E8731C'), 450, -150, Math.PI / 2, 1.55, jetRects);
  prop(planeMesh('cargoR', '#E8731C'), 640, -150, -Math.PI / 2, 1.6, [[-1.4, -10.3, 1.4, 8.5, 3.4], [-9.4, -0.4, 9.4, 2, 3.6], [-3.4, -9.8, 3.4, -8.2, 3.6], [-5.4, -0.4, -2.4, 4.3, 3.6], [2.4, -0.4, 5.4, 4.3, 3.6]]);
  for (let k = 0; k < 6; k++) { const x = 360 + k * 24, z = -110; const u = new MB(); u.box(0, 0.3, 0, 2.2, 0.35, 2.6, '#55595F'); u.box(0.25, 0.65, 0, 1.6, 1.7, 2.3, '#C8CDD2'); prop(u, x, z, 0, 2.2, [[-1.1, -1.3, 1.1, 1.3, 2.35]]); if (k % 2) cont('cargo', x + 3.2, z); }
  for (const [x, z] of [[540, -190], [700, -110]]) { prop(catering(), x, z, 0, 2, [[-1.25, -3.2, 1.25, 3.6, 4.8]]); cont('catering', x + 3.4, z); }

  // ---------------- Maintenance hangar (open to the west) with the breaker panel, fuel depot
  hangarBay('mx', 380, 40, 520, 150, -1);
  prop(planeMesh('regional', '#2C5F9E'), 455, 95, Math.PI / 2, 1.6, regRects);
  for (const z of [50, 75, 130]) { solid(stat, 512, z - 3, 516, z + 3, 3.2, '#C9473B'); cont('toolbox', 509.6, z); }
  for (const z of [60, 115]) { solid(stat, 480, z - 2, 492, z + 2, 2.2, '#6E5A44'); }
  stat.box(518.6, 3, 145, 0.6, 3.2, 2.4, '#5A6068'); stat.box(518.2, 4.2, 145, 0.2, 0.5, 0.5, '#F2C230', { emi: 0.8 });
  sign('MAINTENANCE', 381.2, 1.4, 95, 12, 1.6, '#2C5F9E', '#FFFFFF', 2);
  for (const [x, z] of [[620, 20], [690, 20], [620, 100], [690, 100]]) { prop(buildingMesh('fuelfarm'), x, z, 0, 2.3, [[-8, -5, 8, 5, 3]]); }
  for (const [x, z] of [[655, 60], [580, 140]]) { prop(vehicleMesh('fuel'), x, z, Math.PI / 2, 2, [[-1.2, -3.4, 1.2, 3.1, 2.5]]); cont('vehicle', x, z - 3.2); }

  // ---------------- landside: T2 drop-off, parking garage 2, lots north and east
  prop(buildingMesh('garage'), -640, -470, 0, 2.0, [[-10, -11, 10, 11, 12]]); cont('car', -640, -424.4);
  const paints = ['#C9473B', '#3E6FB8', '#E8E2D2', '#4C8A5A', '#E0B23A', '#59606B', '#F5F2EA', '#2F3B52'];
  let k = 0;
  for (let x = -590; x <= -330; x += 9) for (const z of [-350, -372, -440, -462, -500, -522]) { if (rnd() < 0.3) continue; car(x, z, (k % 2) * Math.PI, paints[k % 8], k % 3 === 0 ? 1 : 0); k++; }
  for (let x = 140; x <= 720; x += 9) for (const z of [-440, -462, -500, -522]) { if (rnd() < 0.35) continue; car(x, z, (k % 2) * Math.PI, paints[k % 8], k % 4 === 0 ? 1 : 0); k++; }
  for (let x = -250; x <= 250; x += 30) { if (Math.abs(x) < 20) continue; car(x, -380, Math.PI / 2 + (rnd() - 0.5) * 0.6, paints[k++ % 8], 0); }   // abandoned on the road
  sign('RENTAL RETURN', 300, 1.2, -419.2, 12, 1.6, '#4C8A5A', '#FFFFFF'); stat.box(300, 0, -419.4, 0.3, 1.2, 0.3, '#8A8F96');

  // ---------------- survivors' spots, mission places
  Object.assign(M.places, {
    crew: [-707, -289], aid: [-505, -283], claim: [-714, -176], mx: [508, 142], breaker: [516.6, 145],
    pharmacy: [-460, -284, 9], concourseC: [-685, -55, 75], cargoArea: [530, -280, 120],
  });
}
void shade;
