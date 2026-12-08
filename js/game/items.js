// Survive the Airport: all survival-mode data. Items, loot tables by danger tier, crafting recipes, buildable pieces,
// the skill tree and the survivors with their mission chains. Balancing lives here.

// kind: food | drink | med | mat | tool | melee | gun | ammo | throw | light | wear | quest | bag
// w = weight (kg), st = max stack, use = effect when used
export const ITEMS = {
  // food & drink
  snack: { name: 'Granola bar', icon: '🍫', kind: 'food', w: 0.1, st: 10, use: { hunger: 12 } },
  chips: { name: 'Bag of chips', icon: '🥔', kind: 'food', w: 0.1, st: 10, use: { hunger: 10, thirst: -4 } },
  sandwich: { name: 'Wrapped sandwich', icon: '🥪', kind: 'food', w: 0.3, st: 5, use: { hunger: 28 } },
  canned: { name: 'Canned food', icon: '🥫', kind: 'food', w: 0.5, st: 6, use: { hunger: 30 }, cook: 'stew' },
  meal: { name: 'Airline meal', icon: '🍱', kind: 'food', w: 0.4, st: 5, use: { hunger: 34, thirst: 4 }, cook: 'hotmeal' },
  hotmeal: { name: 'Hot meal', icon: '🍲', kind: 'food', w: 0.4, st: 5, use: { hunger: 55, thirst: 8, hp: 10 } },
  stew: { name: 'Hearty stew', icon: '🍛', kind: 'food', w: 0.6, st: 5, use: { hunger: 60, hp: 15 } },
  water: { name: 'Water bottle', icon: '💧', kind: 'drink', w: 0.5, st: 6, use: { thirst: 35 }, empty: 'bottle' },
  soda: { name: 'Soda can', icon: '🥤', kind: 'drink', w: 0.35, st: 6, use: { thirst: 22, hunger: 3 } },
  coffee: { name: 'Canned coffee', icon: '☕', kind: 'drink', w: 0.3, st: 6, use: { thirst: 16, stamina: 1 } },
  dirtywater: { name: 'Dirty water', icon: '🫙', kind: 'drink', w: 0.5, st: 6, use: { thirst: 18, hp: -8 } },
  // medical
  bandage: { name: 'Bandage', icon: '🩹', kind: 'med', w: 0.05, st: 10, use: { heal: 25 } },
  medkit: { name: 'First aid kit', icon: '🧰', kind: 'med', w: 0.8, st: 3, use: { heal: 70 } },
  painkillers: { name: 'Painkillers', icon: '💊', kind: 'med', w: 0.05, st: 10, use: { heal: 12, painkill: 60 } },
  // materials
  scrap: { name: 'Scrap metal', icon: '🔩', kind: 'mat', w: 0.6, st: 20 },
  wood: { name: 'Wood plank', icon: '🪵', kind: 'mat', w: 0.8, st: 20 },
  cloth: { name: 'Cloth', icon: '🧵', kind: 'mat', w: 0.1, st: 20 },
  tape: { name: 'Duct tape', icon: '🎞', kind: 'mat', w: 0.2, st: 10 },
  nails: { name: 'Nails', icon: '📌', kind: 'mat', w: 0.05, st: 50 },
  wires: { name: 'Wires', icon: '🔌', kind: 'mat', w: 0.15, st: 20 },
  plastic: { name: 'Plastic', icon: '🧴', kind: 'mat', w: 0.1, st: 20 },
  fuel: { name: 'Jet fuel can', icon: '⛽', kind: 'mat', w: 1.2, st: 5 },
  bottle: { name: 'Empty bottle', icon: '🍾', kind: 'throw', w: 0.2, st: 6, throw: 'noise' },
  cushion: { name: 'Seat cushion', icon: '🟦', kind: 'mat', w: 0.4, st: 6 },
  battery: { name: 'Batteries', icon: '🔋', kind: 'mat', w: 0.1, st: 10, use: { battery: 100 } },
  powder: { name: 'Gunpowder', icon: '🧂', kind: 'mat', w: 0.1, st: 20 },
  // tools
  hammer: { name: 'Hammer', icon: '🔨', kind: 'tool', w: 0.8, st: 1, melee: 'hammer' },
  crowbar: { name: 'Crowbar', icon: '🛠', kind: 'melee', w: 1.4, st: 1, melee: 'crowbar' },
  wrench: { name: 'Wrench', icon: '🔧', kind: 'tool', w: 0.9, st: 1, melee: 'wrench' },
  lockpick: { name: 'Lockpick', icon: '🗝', kind: 'tool', w: 0.05, st: 5 },
  purifier: { name: 'Water purifier', icon: '⚗', kind: 'tool', w: 0.5, st: 1 },
  flashlight: { name: 'Flashlight', icon: '🔦', kind: 'light', w: 0.3, st: 1 },
  torch: { name: 'Torch', icon: '🔥', kind: 'light', w: 0.6, st: 1, melee: 'torch' },
  // melee
  axe: { name: 'Fire axe', icon: '🪓', kind: 'melee', w: 2.2, st: 1, melee: 'axe' },
  pipe: { name: 'Steel pipe', icon: '🪈', kind: 'melee', w: 1.6, st: 1, melee: 'pipe' },
  golf: { name: 'Golf club', icon: '🏌', kind: 'melee', w: 0.9, st: 1, melee: 'golf' },
  spear: { name: 'Pipe spear', icon: '🔱', kind: 'melee', w: 1.5, st: 1, melee: 'spear' },
  nailbat: { name: 'Nail bat', icon: '🏏', kind: 'melee', w: 1.4, st: 1, melee: 'nailbat' },
  // guns & ammo (rare)
  pistol: { name: 'P-9 Pistol', icon: '🔫', kind: 'gun', w: 1.0, st: 1, gun: 'pistol', ammo: 'ammo9' },
  shotgun: { name: 'Pump-12 Shotgun', icon: '🔫', kind: 'gun', w: 3.4, st: 1, gun: 'shotgun', ammo: 'shells' },
  rifle: { name: 'M4 Rifle', icon: '🔫', kind: 'gun', w: 3.2, st: 1, gun: 'rifle', ammo: 'ammo556' },
  ammo9: { name: '9mm rounds', icon: '🟡', kind: 'ammo', w: 0.01, st: 120 },
  shells: { name: 'Shotgun shells', icon: '🔴', kind: 'ammo', w: 0.04, st: 40 },
  ammo556: { name: '5.56 rounds', icon: '🟠', kind: 'ammo', w: 0.012, st: 120 },
  // throwables
  molotov: { name: 'Molotov', icon: '🍸', kind: 'throw', w: 0.6, st: 5, throw: 'fire' },
  frag: { name: 'Frag grenade', icon: '💣', kind: 'throw', w: 0.4, st: 4, throw: 'frag' },
  // wearables / containers
  armor: { name: 'Seat-cushion armor', icon: '🦺', kind: 'wear', w: 2.0, st: 1, use: { armor: 120 } },
  backpack: { name: 'Backpack', icon: '🎒', kind: 'bag', w: 0.8, st: 1, use: { pack: 1 } },
  // quest items
  flightbag: { name: 'Captain’s flight bag', icon: '💼', kind: 'quest', w: 1.0, st: 1 },
  teddy: { name: 'Teddy bear', icon: '🧸', kind: 'quest', w: 0.3, st: 1 },
  fuse: { name: 'Breaker fuse', icon: '⚡', kind: 'quest', w: 0.2, st: 1 },
};
// melee weapons: dmg per hit, cooldown (s), arc (rad half-angle), range, stamina cost, hits per swing
export const MELEE = {
  fists: { name: 'Fists', dmg: 28, cd: 0.5, arc: 0.7, range: 2.8, stam: 0.05, hits: 1 },
  hammer: { name: 'Hammer', dmg: 55, cd: 0.55, arc: 0.7, range: 3.0, stam: 0.06, hits: 1 },
  wrench: { name: 'Wrench', dmg: 60, cd: 0.6, arc: 0.75, range: 3.1, stam: 0.06, hits: 1 },
  crowbar: { name: 'Crowbar', dmg: 75, cd: 0.65, arc: 0.85, range: 3.3, stam: 0.07, hits: 2 },
  pipe: { name: 'Steel pipe', dmg: 70, cd: 0.7, arc: 0.9, range: 3.4, stam: 0.08, hits: 2 },
  golf: { name: 'Golf club', dmg: 62, cd: 0.55, arc: 1.0, range: 3.6, stam: 0.06, hits: 2 },
  torch: { name: 'Torch', dmg: 45, cd: 0.6, arc: 0.8, range: 3.1, stam: 0.06, hits: 1, burn: true },
  spear: { name: 'Pipe spear', dmg: 95, cd: 0.8, arc: 0.45, range: 4.6, stam: 0.08, hits: 2 },
  nailbat: { name: 'Nail bat', dmg: 110, cd: 0.75, arc: 1.0, range: 3.4, stam: 0.09, hits: 3 },
  axe: { name: 'Fire axe', dmg: 150, cd: 0.95, arc: 0.9, range: 3.5, stam: 0.12, hits: 3 },
};
export const START_ITEMS = [['water', 1], ['snack', 2], ['painkillers', 1], ['flashlight', 1], ['battery', 1]];

// ---------------------------------------------------------------- loot: containers by kind, then by area tier (1 safe .. 3 dangerous)
// each entry [item, weight, min, max]
const T = (...a) => a;
export const LOOT = {
  suitcase: { rolls: [2, 4], table: [T('cloth', 8, 1, 3), T('snack', 6, 1, 2), T('water', 4, 1, 1), T('painkillers', 3, 1, 2), T('plastic', 4, 1, 2), T('golf', 1.2, 1, 1), T('battery', 2, 1, 2), T('backpack', 0.8, 1, 1), T('tape', 2, 1, 1), T('bottle', 2, 1, 1), T('chips', 3, 1, 1)] },
  carousel: { rolls: [2, 3], table: [T('cloth', 8, 1, 3), T('snack', 5, 1, 2), T('soda', 3, 1, 1), T('plastic', 4, 1, 2), T('golf', 1.5, 1, 1), T('battery', 2, 1, 1), T('backpack', 1, 1, 1), T('painkillers', 2, 1, 1)] },
  vending: { rolls: [2, 4], table: [T('soda', 8, 1, 2), T('water', 6, 1, 2), T('snack', 8, 1, 2), T('chips', 6, 1, 2), T('coffee', 4, 1, 1)] },
  kitchen: { rolls: [2, 4], table: [T('canned', 7, 1, 2), T('meal', 6, 1, 2), T('water', 5, 1, 2), T('sandwich', 5, 1, 1), T('fuel', 1, 1, 1), T('cloth', 3, 1, 2), T('bottle', 3, 1, 2)] },
  catering: { rolls: [3, 5], table: [T('meal', 10, 1, 3), T('water', 7, 1, 3), T('soda', 6, 1, 2), T('coffee', 4, 1, 2), T('snack', 5, 1, 2), T('plastic', 3, 1, 2)] },
  shop: { rolls: [2, 4], table: [T('snack', 6, 1, 2), T('water', 5, 1, 2), T('battery', 4, 1, 2), T('tape', 4, 1, 1), T('painkillers', 3, 1, 1), T('backpack', 1.2, 1, 1), T('flashlight', 1, 1, 1), T('sandwich', 3, 1, 1)] },
  gun_shop: { rolls: [2, 3], table: [T('ammo9', 6, 4, 10), T('shells', 4, 2, 5), T('battery', 3, 1, 2), T('pistol', 0.8, 1, 1), T('crowbar', 1.5, 1, 1), T('tape', 3, 1, 2), T('frag', 0.6, 1, 1)] },
  gate: { rolls: [1, 3], table: [T('water', 4, 1, 1), T('coffee', 3, 1, 1), T('plastic', 4, 1, 2), T('wires', 4, 1, 2), T('battery', 3, 1, 1), T('painkillers', 2, 1, 1), T('tape', 2, 1, 1)] },
  locker: { rolls: [2, 3], table: [T('cloth', 5, 1, 2), T('snack', 4, 1, 2), T('water', 4, 1, 1), T('bandage', 4, 1, 2), T('flashlight', 1.5, 1, 1), T('battery', 3, 1, 2), T('backpack', 1.2, 1, 1), T('ammo9', 1.5, 3, 8), T('pistol', 0.35, 1, 1)] },
  security: { rolls: [2, 4], table: [T('ammo9', 6, 4, 12), T('pistol', 1.4, 1, 1), T('shells', 3, 2, 6), T('bandage', 4, 1, 2), T('battery', 3, 1, 2), T('crowbar', 1.5, 1, 1), T('frag', 0.7, 1, 1), T('shotgun', 0.45, 1, 1)] },
  medical: { rolls: [2, 4], table: [T('bandage', 8, 1, 3), T('medkit', 3, 1, 1), T('painkillers', 6, 1, 2), T('cloth', 4, 1, 2), T('water', 3, 1, 1)] },
  toolbox: { rolls: [2, 4], table: [T('scrap', 8, 1, 3), T('nails', 8, 4, 12), T('wires', 5, 1, 3), T('tape', 4, 1, 2), T('hammer', 1.5, 1, 1), T('wrench', 1.5, 1, 1), T('crowbar', 1, 1, 1), T('pipe', 1.5, 1, 1), T('powder', 1, 1, 2)] },
  cargo: { rolls: [3, 5], table: [T('wood', 8, 1, 3), T('scrap', 6, 1, 3), T('nails', 5, 4, 10), T('plastic', 4, 1, 3), T('canned', 4, 1, 2), T('fuel', 2, 1, 1), T('axe', 0.8, 1, 1), T('rifle', 0.3, 1, 1), T('ammo556', 1.2, 6, 15), T('backpack', 1, 1, 1), T('powder', 1.5, 1, 2)] },
  vehicle: { rolls: [1, 3], table: [T('fuel', 4, 1, 1), T('scrap', 5, 1, 2), T('wires', 4, 1, 2), T('water', 2, 1, 1), T('snack', 2, 1, 1), T('wrench', 1, 1, 1), T('battery', 2, 1, 1), T('tape', 2, 1, 1)] },
  car: { rolls: [1, 2], table: [T('water', 3, 1, 1), T('snack', 3, 1, 1), T('battery', 2, 1, 1), T('cloth', 2, 1, 1), T('painkillers', 2, 1, 1), T('wires', 2, 1, 1), T('scrap', 2, 1, 1), T('ammo9', 0.6, 2, 6)] },
  cart: { rolls: [2, 3], table: [T('cloth', 6, 1, 2), T('plastic', 4, 1, 2), T('snack', 3, 1, 1), T('golf', 1.2, 1, 1), T('pipe', 1.5, 1, 1), T('water', 3, 1, 1), T('backpack', 0.8, 1, 1)] },
  tower: { rolls: [3, 5], table: [T('battery', 6, 1, 3), T('wires', 5, 1, 3), T('ammo556', 3, 6, 20), T('rifle', 0.9, 1, 1), T('medkit', 2, 1, 1), T('canned', 3, 1, 2), T('water', 4, 1, 2), T('frag', 1, 1, 2)] },
  wood: { rolls: [2, 4], table: [T('wood', 10, 1, 3), T('nails', 5, 4, 10), T('scrap', 3, 1, 2), T('cloth', 2, 1, 1)] },
  seat: { rolls: [1, 2], table: [T('cushion', 8, 1, 2), T('cloth', 4, 1, 2), T('snack', 1, 1, 1), T('battery', 1, 1, 1)] },
};
export const CONTAINER_NAMES = {
  suitcase: 'Checked suitcase', carousel: 'Bag on the carousel', vending: 'Vending machine', kitchen: 'Kitchen', catering: 'Catering truck',
  shop: 'Shop shelves', gun_shop: 'Gun counter', gate: 'Gate counter', locker: 'Crew locker', security: 'Security locker', medical: 'Medical cabinet',
  toolbox: 'Toolbox', cargo: 'Cargo container', vehicle: 'Ground vehicle', car: 'Car', cart: 'Baggage cart', tower: 'Tower cabinet', wood: 'Pallet stack',
  seat: 'Seat row', bag: 'Dropped bag', chest: 'Storage chest',
};
export const SEARCH_TIME = { suitcase: 2.0, carousel: 1.8, vending: 2.2, kitchen: 2.6, catering: 2.8, shop: 2.2, gun_shop: 2.6, gate: 1.8, locker: 2.4, security: 2.8, medical: 2.2, toolbox: 2.2, cargo: 3.2, vehicle: 2.4, car: 2.0, cart: 2.0, tower: 3.0, wood: 2.4, seat: 1.6, bag: 1.0 };

// ---------------------------------------------------------------- crafting
// need: [[item, n]], tool: item required (not used up), bench: needs a workbench nearby, skill: needs this skill
export const RECIPES = [
  { id: 'bandage', out: ['bandage', 2], need: [['cloth', 2]], t: 1.5 },
  { id: 'armor', out: ['armor', 1], need: [['cushion', 3], ['tape', 2]], t: 3 },
  { id: 'spear', out: ['spear', 1], need: [['scrap', 2], ['tape', 1], ['wood', 1]], t: 3 },
  { id: 'pipe', out: ['pipe', 1], need: [['scrap', 3]], t: 2.5 },
  { id: 'nailbat', out: ['nailbat', 1], need: [['wood', 2], ['nails', 8]], t: 3 },
  { id: 'molotov', out: ['molotov', 1], need: [['bottle', 1], ['fuel', 1], ['cloth', 1]], t: 2 },
  { id: 'lockpick', out: ['lockpick', 2], need: [['wires', 1], ['scrap', 1]], t: 2 },
  { id: 'torch', out: ['torch', 1], need: [['wood', 1], ['cloth', 2], ['fuel', 1]], t: 2 },
  { id: 'hammer', out: ['hammer', 1], need: [['scrap', 2], ['wood', 1]], t: 3 },
  { id: 'purifier', out: ['purifier', 1], need: [['plastic', 3], ['cloth', 2], ['tape', 1]], t: 4, skill: 'engineer' },
  { id: 'purify', out: ['water', 1], need: [['dirtywater', 1]], tool: 'purifier', t: 1.5 },
  { id: 'medkit', out: ['medkit', 1], need: [['bandage', 3], ['painkillers', 2], ['plastic', 1]], t: 4, bench: true },
  { id: 'ammo9', out: ['ammo9', 8], need: [['scrap', 2], ['powder', 1]], t: 4, bench: true },
  { id: 'shells', out: ['shells', 4], need: [['scrap', 1], ['plastic', 1], ['powder', 1]], t: 4, bench: true },
  { id: 'ammo556', out: ['ammo556', 8], need: [['scrap', 3], ['powder', 2]], t: 5, bench: true, skill: 'engineer' },
  { id: 'frag', out: ['frag', 1], need: [['scrap', 2], ['powder', 2], ['tape', 1]], t: 5, bench: true, skill: 'engineer' },
  { id: 'battery', out: ['battery', 1], need: [['wires', 2], ['scrap', 1], ['plastic', 1]], t: 3, bench: true },
  { id: 'stew', out: ['stew', 1], need: [['canned', 1]], fire: true, t: 3 },
  { id: 'hotmeal', out: ['hotmeal', 1], need: [['meal', 1]], fire: true, t: 3 },
];

// ---------------------------------------------------------------- building pieces (X): footprint in world units (w along local x, d along z), hp, cost
// block: blocks movement (collider), door: can open/close, attackable: zombies can damage it
export const PIECES = {
  wall: { name: 'Wall', w: 4, d: 0.6, h: 4.2, hp: 320, cost: [['wood', 3], ['nails', 2]], block: true, stack: true },
  doorway: { name: 'Doorway', w: 4, d: 0.6, h: 4.2, hp: 300, cost: [['wood', 3], ['nails', 2]], block: 'frame', stack: true },
  door: { name: 'Door', w: 4, d: 0.6, h: 4.2, hp: 260, cost: [['wood', 4], ['nails', 2], ['scrap', 1]], block: true, door: true, stack: true },
  barricade: { name: 'Barricade', w: 4, d: 1.2, h: 2.6, hp: 260, cost: [['scrap', 3], ['wood', 1]], block: true, stack: true },
  boards: { name: 'Window boards', w: 4, d: 0.4, h: 2.2, hp: 150, cost: [['wood', 2], ['nails', 2]], block: true, stack: true },
  spikes: { name: 'Spike trap', w: 4, d: 2, h: 0.8, hp: 120, cost: [['wood', 2], ['nails', 6]], trap: true, skill: 'engineer' },
  floor: { name: 'Floor', w: 4, d: 4, h: 0.15, hp: 400, cost: [['wood', 2]], floor: true, stack: true },
  platform: { name: 'Watch platform', w: 4, d: 4, h: 2.4, hp: 400, cost: [['wood', 6], ['nails', 4]], block: true, deck: true },
  stairs: { name: 'Stairs', w: 2.4, d: 5, h: 2.4, hp: 220, cost: [['wood', 5], ['nails', 4]], stairs: true },
  campfire: { name: 'Campfire', w: 1.8, d: 1.8, h: 0.8, hp: 90, cost: [['wood', 3]], fire: true },
  bed: { name: 'Bed', w: 2.2, d: 4, h: 1.0, hp: 140, cost: [['cloth', 4], ['wood', 3]], bed: true },
  chest: { name: 'Storage chest', w: 2.4, d: 1.4, h: 1.4, hp: 160, cost: [['wood', 4], ['nails', 2]], chest: true, block: true },
  collector: { name: 'Water collector', w: 2, d: 2, h: 2.6, hp: 120, cost: [['plastic', 3], ['tape', 1], ['wood', 2]], collector: true, block: true },
  workbench: { name: 'Workbench', w: 3.2, d: 1.6, h: 1.6, hp: 220, cost: [['wood', 4], ['scrap', 3], ['nails', 3]], bench: true, block: true },
  generator: { name: 'Generator', w: 2.2, d: 1.6, h: 1.8, hp: 220, cost: [['scrap', 6], ['wires', 4], ['fuel', 2]], gen: true, block: true, skill: 'engineer' },
  light: { name: 'Flood light', w: 1, d: 1, h: 4.4, hp: 70, cost: [['wires', 2], ['scrap', 1], ['plastic', 1]], light: true },
};
// one level up: pieces marked `stack` can stand on a deck (a watch platform or an upper floor); stairs climb to it
export const LEVEL_H = 2.4;
export const PIECE_ORDER = ['wall', 'doorway', 'door', 'barricade', 'boards', 'spikes', 'floor', 'platform', 'stairs', 'campfire', 'bed', 'chest', 'collector', 'workbench', 'generator', 'light'];

// ---------------------------------------------------------------- skill tree (K): 4 branches x 5, unlock left to right
export const SKILLS = {
  survivor: { name: 'Survivor', col: '#D9443A', list: [
    { id: 'stomach', name: 'Iron Stomach', icon: '♥', max: 2, desc: (r) => `Hunger and thirst drain ${r * 15}% slower` },
    { id: 'tough', name: 'Tough', icon: '❤', max: 3, desc: (r) => `+${r * 20} max health` },
    { id: 'healer', name: 'Fast Healer', icon: '✚', max: 2, desc: (r) => `Heal ${r * 50}% faster when fed and watered` },
    { id: 'cook', name: 'Good Cook', icon: '$', max: 2, desc: (r) => `Food and drink restore ${r * 20}% more` },
    { id: 'nighteyes', name: 'Night Eyes', icon: '◐', max: 1, desc: () => 'See much further at night' },
  ] },
  scavenger: { name: 'Scavenger', col: '#F0C53A', list: [
    { id: 'quick', name: 'Quick Hands', icon: '⋙', max: 2, desc: (r) => `Search ${r * 25}% faster` },
    { id: 'keen', name: 'Keen Eye', icon: '◎', max: 2, desc: (r) => `+${r} extra item roll per search` },
    { id: 'lucky', name: 'Lucky', icon: '✹', max: 2, desc: (r) => `Rare items ${r * 40}% more likely` },
    { id: 'mule', name: 'Pack Mule', icon: '▤', max: 2, desc: (r) => `+${r * 10} kg carry weight` },
    { id: 'ammo', name: 'Ammo Hound', icon: '●', max: 2, desc: (r) => `Find ${r * 50}% more ammo` },
  ] },
  fighter: { name: 'Fighter', col: '#B83CC9', list: [
    { id: 'brawler', name: 'Brawler', icon: '⚔', max: 3, desc: (r) => `Melee +${r * 20}% damage` },
    { id: 'marksman', name: 'Marksman', icon: '✸', max: 2, desc: (r) => `Guns +${r * 15}% damage, reload ${r * 15}% faster` },
    { id: 'endurance', name: 'Endurance', icon: '»', max: 2, desc: (r) => `+${r * 25}% stamina` },
    { id: 'thick', name: 'Thick Skin', icon: '⛨', max: 2, desc: (r) => `Take ${r * 10}% less damage` },
    { id: 'headhunter', name: 'Headhunter', icon: '◉', max: 1, desc: () => 'Headshots deal +40% damage' },
  ] },
  builder: { name: 'Builder', col: '#3FA34D', list: [
    { id: 'thrifty', name: 'Thrifty', icon: '▣', max: 2, desc: (r) => `Building costs ${r * 15}% less` },
    { id: 'reinforced', name: 'Reinforced', icon: '⛨', max: 2, desc: (r) => `Structures +${r * 25}% health` },
    { id: 'engineer', name: 'Engineer', icon: '⚙', max: 1, desc: () => 'Unlocks spike traps, generator, purifier, rifle ammo and grenades' },
    { id: 'fastcraft', name: 'Fast Crafter', icon: '⟳', max: 1, desc: () => 'Craft 40% faster' },
    { id: 'handyman', name: 'Handyman', icon: '🔧', max: 1, desc: () => 'Repair structures: hold E on one with a hammer (uses 1 scrap)' },
  ] },
};
export const SKILL_BRANCHES = ['survivor', 'scavenger', 'fighter', 'builder'];
export function xpForLevel(l) { return Math.round(120 + 70 * Math.pow(l - 1, 1.25)); }

// ---------------------------------------------------------------- survivors and their missions
// mission types: fetch {items}, clear {area:[x,z,r], n}, find {item, cont (container tag)}, power {at:[x,z]}, escort {to:[x,z,r]}
export const NPCS = [
  { id: 'rosa', name: 'Rosa', role: 'cook', title: 'Cook', look: { hair: 3, hairCol: 0, skin: 4, shirt: 7, pants: 3, hat: 0, hatCol: 0, vest: 0 }, at: 'cook',
    hello: 'Shh! Keep your voice down. I’ve been hiding behind the grill since the first flights came in.', join: 'I’ll keep the base fed. Give me canned food or airline meals and I’ll make them proper.',
    missions: [
      { type: 'fetch', items: [['canned', 2], ['water', 2]], text: 'Bring Rosa 2 canned food and 2 water bottles', say: 'I haven’t eaten in two days. Some cans and water from the kitchens or the catering trucks?', reward: { xp: 60, items: [['meal', 2]] } },
      { type: 'clear', area: 'foodcourt', n: 6, text: 'Clear the zombies out of the Terminal 1 food court', say: 'They keep coming back to the food court. Clear them out so I can get my knives.', reward: { xp: 90, items: [['canned', 2], ['fuel', 1]] } },
    ] },
  { id: 'dale', name: 'Officer Dale', role: 'guard', title: 'TSA officer', look: { hair: 5, hairCol: 0, skin: 2, shirt: 0, pants: 3, hat: 1, hatCol: 0, vest: 0 }, at: 'tsa',
    hello: 'Stop right there! …Oh. You’re not one of them. Name’s Dale. I locked myself in the screening office.', join: 'I’ll watch your base. Anything with grey skin gets a warning shot. And then a real one.',
    missions: [
      { type: 'clear', area: 'checkpoint', n: 8, text: 'Clear the Terminal 1 security checkpoint', say: 'The checkpoint is crawling with them. Clear it and I’ll open the evidence locker.', reward: { xp: 90, items: [['ammo9', 16], ['bandage', 2]] } },
      { type: 'fetch', items: [['battery', 3]], text: 'Bring Dale 3 batteries for his radio', say: 'My radio’s dead. Find me batteries — shops, gates, the tower has plenty.', reward: { xp: 70, items: [['pistol', 1], ['ammo9', 12]] } },
    ] },
  { id: 'gus', name: 'Gus', role: 'mechanic', title: 'Aircraft mechanic', look: { hair: 5, hairCol: 6, skin: 1, shirt: 8, pants: 0, hat: 3, hatCol: 2, vest: 1 }, at: 'mx',
    hello: 'Careful with that — that’s a torque wrench, not a club. Name’s Gus. Thirty years fixing jets.', join: 'I’ll patch your walls and help you build. Just keep me in coffee.',
    missions: [
      { type: 'fetch', items: [['scrap', 4], ['wires', 2]], text: 'Bring Gus 4 scrap metal and 2 wires', say: 'Bring me scrap and wire and I can rig something useful.', reward: { xp: 60, items: [['hammer', 1], ['nails', 20]] } },
      { type: 'find', item: 'fuse', cont: 'fuse', text: 'Find a breaker fuse in the cargo hangars', say: 'The breaker blew. There are spare fuses in the cargo hangar toolboxes.', reward: { xp: 60 } },
      { type: 'power', at: 'breaker', text: 'Turn the power back on at the maintenance breaker panel', say: 'Got the fuse? Then flip the main breaker on the panel by the hangar door.', reward: { xp: 120, recipes: ['ammo9'], items: [['wires', 4], ['scrap', 4]] } },
    ] },
  { id: 'amara', name: 'Nurse Amara', role: 'nurse', title: 'Nurse', look: { hair: 2, hairCol: 0, skin: 5, shirt: 7, pants: 7, hat: 0, hatCol: 0, vest: 0 }, at: 'aid',
    hello: 'You’re not bitten? Let me see your arms… okay. I’m Amara. I run the first-aid room.', join: 'I’ll patch you up whenever you’re home. Stay near the bed and I’ll take care of you.',
    missions: [
      { type: 'fetch', items: [['bandage', 3], ['painkillers', 2]], text: 'Bring Amara 3 bandages and 2 painkillers', say: 'I’m out of everything. Bandages, painkillers — cloth works for bandages if you craft them.', reward: { xp: 60, items: [['medkit', 1]] } },
      { type: 'escort', to: 'pharmacy', text: 'Escort Amara to the Terminal 2 pharmacy', say: 'There’s a pharmacy past baggage claim. I can’t go alone. Walk me there?', reward: { xp: 100, recipes: ['medkit'], items: [['medkit', 1], ['bandage', 4]] } },
    ] },
  { id: 'reyes', name: 'Captain Reyes', role: 'pilot', title: 'Airline captain', look: { hair: 0, hairCol: 6, skin: 3, shirt: 7, pants: 3, hat: 1, hatCol: 4, vest: 0 }, at: 'crew',
    hello: 'Captain Reyes. My first officer… didn’t make it. I’ve been barricaded in the crew lounge.', join: 'I’ll keep the base log and plan supply runs. You’ll learn faster with someone watching your back.',
    missions: [
      { type: 'find', item: 'flightbag', cont: 'flightbag', text: 'Find the captain’s flight bag at a Concourse C gate', say: 'My flight bag is at my gate in Concourse C. The charts in it show the cargo stores.', reward: { xp: 80, items: [['canned', 2]] } },
      { type: 'clear', area: 'concourseC', n: 8, text: 'Clear Concourse C', say: 'Concourse C needs to be cleared before anyone else can get through.', reward: { xp: 120, items: [['rifle', 1], ['ammo556', 20]] } },
    ] },
  { id: 'milo', name: 'Milo', role: 'scavenger', title: 'Kid in baggage claim', look: { hair: 2, hairCol: 4, skin: 1, shirt: 4, pants: 5, hat: 2, hatCol: 1, vest: 0 }, kid: true, at: 'claim',
    hello: 'Are you… a grown-up who isn’t a monster? I’m Milo. I hid in the bag carousel. I lost Mr. Buttons.', join: 'I can sneak out and find stuff! Every morning I’ll bring things back to the chest.',
    missions: [
      { type: 'find', item: 'teddy', cont: 'teddy', text: 'Find Milo’s teddy bear in a bag on a Terminal 2 carousel', say: 'Mr. Buttons is in my mom’s suitcase. It’s on one of the carousels. It’s blue.', reward: { xp: 70, items: [['snack', 3]] } },
      { type: 'escort', to: 'base', text: 'Take Milo safely to your base (place a bed first)', say: 'Can I come with you? Please? I’ll be really quiet.', reward: { xp: 100, items: [['backpack', 1]] } },
    ] },
];
export const ROLE_INFO = {
  cook: 'Cooks canned food and airline meals in your chests into better food every few hours',
  guard: 'Shoots zombies that come near your base',
  mechanic: 'Repairs your structures and makes building 20% cheaper',
  nurse: 'Heals you while you are near your bed',
  pilot: '+15% XP from everything',
  scavenger: 'Brings back loot to your chests every morning',
};
