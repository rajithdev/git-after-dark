// Deterministic randomness. The same seed always draws the same city.

/** FNV-1a. Turns any text into an unsigned 32 bit seed. */
export function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822507) >>> 0;
}

/** Mix up to three integers into 0..1. Used where drawing order must not matter. */
export function noise(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Sequential generator. `rand()` gives 0..1, `rand.int(n)` gives 0..n-1. */
export function random(seed) {
  let s = (seed % 2147483646 + 2147483646) % 2147483646 + 1;
  const rand = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 3; i++) rand();
  rand.int = n => Math.floor(rand() * n);
  rand.pick = list => list[Math.floor(rand() * list.length)];
  return rand;
}
