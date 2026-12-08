// Update 13: character customization. An avatar is a handful of palette indices, so it is tiny to save and sync,
// and anything that arrives over the network is clamped by cleanAv before it is used.
export const SKIN = ['#F8D9BC', '#F2C7A0', '#E0A877', '#C68A5B', '#A66A42', '#7A4A2E', '#5A3520'];
export const HAIRCOL = ['#1E1B1A', '#4A2E1B', '#7A4A2A', '#B5793A', '#E2B857', '#B5452D', '#8E8E96', '#E8E4DC', '#3A6FD0', '#C45AB0'];
export const SHIRT = ['#3E6FB8', '#E08A3C', '#4FA05A', '#D9534F', '#7C55C9', '#2F9C9C', '#E4C23A', '#E8E8EA', '#3B3F4A', '#E58FB5'];
export const PANTS = ['#2E3E5C', '#4B4436', '#3B3F4A', '#1B1B1F', '#6B5A44', '#7A8AA3', '#8E3B3B', '#3E6B4A'];
export const HAIRS = [{ id: 'short', name: 'Short' }, { id: 'long', name: 'Long' }, { id: 'curly', name: 'Curly' }, { id: 'bun', name: 'Bun' }, { id: 'mohawk', name: 'Mohawk' }, { id: 'bald', name: 'Bald' }];
export const HATS = [{ id: 'none', name: 'No hat' }, { id: 'cap', name: 'Cap' }, { id: 'beanie', name: 'Beanie' }, { id: 'hard', name: 'Hard hat' }];
// update 14: the hat has its own colour. The first three match the colours old (update 13) looks used; hard hats default to yellow (index 2)
export const HATCOL = ['#2E4F86', '#D9534F', '#F2C230', '#F5F5F5', '#1E1B1A', '#4FA05A', '#E08A3C', '#E58FB5'];
export const HARD_HAT = 3, HARD_HAT_COL = 2;

const ci = (v, n, d) => { v = Math.floor(+v); return Number.isFinite(v) && v >= 0 && v < n ? v : d; };

// the look each slot starts with (matches the original two characters)
export function defaultAv(slot) {
  return slot === 'B'
    ? { hair: 2, hairCol: 2, skin: 1, shirt: 1, pants: 3, hat: 0, hatCol: 0, vest: 0 }
    : { hair: 0, hairCol: 1, skin: 1, shirt: 0, pants: 0, hat: 1, hatCol: 0, vest: 0 };
}
export function cleanAv(a, slot = 'A') {
  const d = defaultAv(slot);
  if (!a || typeof a !== 'object') return d;
  const hat = ci(a.hat, HATS.length, d.hat);
  const hatCol = a.hatCol === undefined ? (hat === HARD_HAT ? HARD_HAT_COL : ((Math.floor(+a.shirt) || 0) % 3 + 3) % 3) : ci(a.hatCol, HATCOL.length, 0);   // update-13 looks keep their old hat colour
  return {
    hair: ci(a.hair, HAIRS.length, d.hair), hairCol: ci(a.hairCol, HAIRCOL.length, d.hairCol), skin: ci(a.skin, SKIN.length, d.skin),
    shirt: ci(a.shirt, SHIRT.length, d.shirt), pants: ci(a.pants, PANTS.length, d.pants), hat, hatCol, vest: a.vest ? 1 : 0,
  };
}
export const avKey = (a) => a ? [a.hair, a.hairCol, a.skin, a.shirt, a.pants, a.hat, a.hatCol, a.vest].join('.') : 'x';
export const hatColor = (a) => HATCOL[a.hatCol === undefined ? 0 : a.hatCol];
export const sameAv = (a, b) => avKey(a) === avKey(b);
export function randomAv(slot, rnd = Math.random) {
  const r = (n) => Math.floor(rnd() * n);
  return cleanAv({ hair: r(HAIRS.length), hairCol: r(HAIRCOL.length), skin: r(SKIN.length), shirt: r(SHIRT.length), pants: r(PANTS.length), hat: r(HATS.length), hatCol: r(HATCOL.length), vest: rnd() < 0.3 }, slot);
}
