// rng.js — the game's one seeded PRNG (mulberry32).
// Every random choice in gameplay, weather and weeds goes through this.
// No Math.random() anywhere in the game, so the same seed always replays
// the same garden.

export function mulberry32(seed) {
  let s = seed >>> 0;
  return function nextRandom() {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A fresh stream for one named purpose, derived from the run seed so the
// streams never interfere with each other.
export function streamFor(runSeed, salt) {
  return mulberry32((runSeed ^ Math.imul(salt, 0x9e3779b1)) >>> 0);
}

// Pick one item from an array with a seeded stream.
export function pickFrom(rnd, items) {
  return items[Math.floor(rnd() * items.length) % items.length];
}
