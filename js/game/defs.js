// Weapons and perks: every number that balances the game lives here.
// dmg is per bullet (per pellet for the shotgun); rpm = rounds per minute; spread in radians (hip, ADS);
// headMult multiplies headshots; pierce = how many zombies one bullet can pass through.
export const WEAPONS = {
  pistol: { name: 'P-9 Pistol', short: 'P-9', dmg: 40, rpm: 330, auto: false, mag: 8, reserve: 72, reload: 1.35, spread: 0.022, adsSpread: 0.008, headMult: 3, price: 200, ammoPrice: 100, range: 110, pierce: 1, moveMult: 1, shake: 0.25 },
  smg: { name: 'MP-9 SMG', short: 'MP-9', dmg: 34, rpm: 780, auto: true, mag: 30, reserve: 180, reload: 1.9, spread: 0.055, adsSpread: 0.028, headMult: 2.2, price: 1000, ammoPrice: 500, range: 100, pierce: 1, moveMult: 1, shake: 0.2 },
  shotgun: { name: 'Pump-12 Shotgun', short: 'PUMP-12', dmg: 34, pellets: 8, rpm: 72, auto: false, mag: 6, reserve: 48, reload: 2.6, spread: 0.13, adsSpread: 0.09, headMult: 1.6, price: 1200, ammoPrice: 600, range: 40, falloff: 18, pierce: 1, moveMult: 1, shake: 0.9 },
  rifle: { name: 'M4 Assault Rifle', short: 'M4', dmg: 52, rpm: 640, auto: true, mag: 30, reserve: 210, reload: 2.2, spread: 0.035, adsSpread: 0.011, headMult: 2.5, price: 1600, ammoPrice: 800, range: 140, pierce: 1, moveMult: 0.96, shake: 0.3 },
  dmr: { name: 'Ranger DMR', short: 'RANGER', dmg: 260, rpm: 125, auto: false, mag: 10, reserve: 60, reload: 2.6, spread: 0.02, adsSpread: 0.0015, headMult: 3, price: 1800, ammoPrice: 900, range: 220, pierce: 4, moveMult: 0.94, shake: 0.7, scope: true },
  lmg: { name: 'Hangar Saw LMG', short: 'SAW', dmg: 56, rpm: 720, auto: true, mag: 100, reserve: 400, reload: 4.4, spread: 0.06, adsSpread: 0.026, headMult: 2, price: 2500, ammoPrice: 1250, range: 140, pierce: 2, moveMult: 0.86, shake: 0.45 },
};
export const WEAPON_ORDER = ['pistol', 'smg', 'shotgun', 'rifle', 'dmr', 'lmg'];
export const GRENADE_PRICE = 250, AMMO_CRATE_PRICE = 1500, MAX_NADES = 4;

// Perks: offered as 3 random cards at the end of rounds 5, 10, 15, ... Each pick adds a level (they stack up to max).
export const PERKS = {
  health: { name: 'Extra Health', icon: '❤', col: '#D9443A', max: 4, desc: (l) => `+50 max health (${100 + 50 * l} total)` },
  reload: { name: 'Speed Loader', icon: '⟳', col: '#3FA34D', max: 3, desc: (l) => `Reload ${Math.round((1 - Math.pow(0.78, l)) * 100)}% faster` },
  stamina: { name: 'Marathon', icon: '»', col: '#E08A2C', max: 3, desc: (l) => `+${l * 40}% stamina, +${l * 7}% sprint speed` },
  damage: { name: 'Double Damage', icon: '✸', col: '#B83CC9', max: 3, desc: (l) => `+${l * 50}% bullet damage` },
  revive: { name: 'Quick Revive', icon: '✚', col: '#4AA8E8', max: 3, desc: (l) => `Revive teammates 2× faster. Solo: ${l} self-revive${l > 1 ? 's' : ''} when you go down` },
  mag: { name: 'Extra Mag', icon: '▤', col: '#8A9A3C', max: 3, desc: (l) => `+${l * 30}% magazine size` },
  rate: { name: 'Rapid Fire', icon: '⋙', col: '#E8C030', max: 3, desc: (l) => `+${l * 18}% fire rate` },
  regen: { name: 'Second Wind', icon: '♥', col: '#E86A8A', max: 3, desc: (l) => `Health comes back ${l + 1}× faster and sooner` },
  points: { name: 'Points Boost', icon: '$', col: '#F0C53A', max: 3, desc: (l) => `+${l * 25}% points from every hit and kill` },
  explosive: { name: 'Explosive Rounds', icon: '✹', col: '#F05A28', max: 3, desc: (l) => `${l * 7}% chance a hit explodes` },
  melee: { name: 'Bowie Boost', icon: '⚔', col: '#9E6B3C', max: 3, desc: (l) => `Melee ${l + 1}× damage, wider swing` },
  armor: { name: 'Armor', icon: '⛨', col: '#7A8A9A', max: 3, desc: (l) => `Take ${l * 18}% less damage` },
};
export const PERK_ORDER = Object.keys(PERKS);

// derived stats for a perk table {key: level}
export function perkStats(pk = {}) {
  const L = (k) => pk[k] || 0;
  return {
    maxHp: 100 + 50 * L('health'),
    reloadMult: Math.pow(0.78, L('reload')),
    stamMult: 1 + 0.4 * L('stamina'), sprintMult: 1 + 0.07 * L('stamina'),
    dmgMult: 1 + 0.5 * L('damage'),
    reviveMult: L('revive') ? 0.5 : 1,
    magMult: 1 + 0.3 * L('mag'),
    rateMult: 1 + 0.18 * L('rate'),
    regenMult: 1 + L('regen'), regenDelay: 4 / (1 + L('regen') * 0.6),
    ptsMult: 1 + 0.25 * L('points'),
    boomChance: 0.07 * L('explosive'),
    meleeMult: 1 + L('melee'), meleeArc: 0.9 + 0.25 * L('melee'),
    armor: Math.min(0.6, 0.18 * L('armor')),
  };
}
export const magSize = (key, pk) => Math.ceil(WEAPONS[key].mag * perkStats(pk).magMult);

// round scaling
export function zombieHp(r) { return r < 10 ? 110 + 60 * (r - 1) : Math.round((110 + 60 * 8) * Math.pow(1.1, r - 9)); }
export function zombieCount(r, players) { return Math.round((6 + 2.6 * r + 0.12 * r * r) * (1 + 0.55 * (players - 1))); }
export function runnerChance(r) { return r < 3 ? 0 : Math.min(0.6, (r - 2) * 0.07); }
export function walkSpeed(r) { return 4.0 + Math.min(2.6, r * 0.16); }
export function runSpeed(r) { return 8.8 + Math.min(2.2, r * 0.08); }
export function zombieDamage(r) { return 34 + Math.min(26, r * 1.2); }
export const START_POINTS = 500;
export const PTS = { hit: 10, kill: 60, head: 100, melee: 130, revive: 0 };
