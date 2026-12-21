/**
 * Pure TypeScript 256-bit state PRNG (ChaCha-derived 8-word state + counter)
 * serializable inside MatchState as a 64-character hex string.
 *
 * - When no seed is provided (live matches), draws 256 bits from
 *   `globalThis.crypto.getRandomValues` so deck order cannot be predicted or
 *   brute-forced from observed hands.
 * - When a seed string/number is provided (tests/replays), deterministically
 *   expands it into a 256-bit state via multi-round avalanche mixing.
 */

export type RngState = string;

const CHACHA_CONSTANTS = [
  0x61707865,
  0x3320646e,
  0x79622d32,
  0x6b206574
] as const;

function rotl32(value: number, bits: number): number {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function quarterRound(
  state: Uint32Array,
  a: number,
  b: number,
  c: number,
  d: number
): void {
  state[a] = (state[a]! + state[b]!) >>> 0;
  state[d] = rotl32(state[d]! ^ state[a]!, 16);
  state[c] = (state[c]! + state[d]!) >>> 0;
  state[b] = rotl32(state[b]! ^ state[c]!, 12);
  state[a] = (state[a]! + state[b]!) >>> 0;
  state[d] = rotl32(state[d]! ^ state[a]!, 8);
  state[c] = (state[c]! + state[d]!) >>> 0;
  state[b] = rotl32(state[b]! ^ state[c]!, 7);
}

function wordsToHex(words: readonly number[] | Uint32Array): string {
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += (words[i]! >>> 0).toString(16).padStart(8, "0");
  }
  return out;
}

function hexToWords(hex: string): Uint32Array {
  const words = new Uint32Array(8);
  if (typeof hex !== "string" || hex.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    const expanded = normalizeSeed(String(hex));
    return hexToWords(expanded);
  }
  for (let i = 0; i < 8; i++) {
    words[i] = Number.parseInt(hex.slice(i * 8, i * 8 + 8), 16) >>> 0;
  }
  return words;
}

function chachaBlock(keyWords: Uint32Array, counter: number): Uint32Array {
  const working = new Uint32Array(16);
  working[0] = CHACHA_CONSTANTS[0];
  working[1] = CHACHA_CONSTANTS[1];
  working[2] = CHACHA_CONSTANTS[2];
  working[3] = CHACHA_CONSTANTS[3];
  for (let i = 0; i < 8; i++) {
    working[4 + i] = keyWords[i]!;
  }
  working[12] = counter >>> 0;
  working[13] = 0x243f6a88;
  working[14] = 0x85a308d3;
  working[15] = 0x13198a2e;

  const initial = new Uint32Array(working);

  // 12 rounds (6 double-rounds)
  for (let round = 0; round < 6; round++) {
    quarterRound(working, 0, 4, 8, 12);
    quarterRound(working, 1, 5, 9, 13);
    quarterRound(working, 2, 6, 10, 14);
    quarterRound(working, 3, 7, 11, 15);
    quarterRound(working, 0, 5, 10, 15);
    quarterRound(working, 1, 6, 11, 12);
    quarterRound(working, 2, 7, 8, 13);
    quarterRound(working, 3, 4, 9, 14);
  }

  for (let i = 0; i < 16; i++) {
    working[i] = (working[i]! + initial[i]!) >>> 0;
  }
  return working;
}

function mixSeedStringToWords(seedText: string): Uint32Array {
  const words = new Uint32Array([
    0x6a09e667,
    0xbb67ae85,
    0x3c6ef372,
    0xa54ff53a,
    0x510e527f,
    0x9b05688c,
    0x1f83d9ab,
    0x5be0cd19
  ]);

  for (let i = 0; i < seedText.length; i++) {
    const code = seedText.charCodeAt(i);
    const slot = i & 7;
    words[slot] = Math.imul(words[slot]! ^ (code + i * 0x9e3779b1), 0x85ebca6b) >>> 0;
    const nextSlot = (slot + 1) & 7;
    words[nextSlot] = (rotl32(words[nextSlot]!, 11) + words[slot]!) >>> 0;
  }

  // Feed through ChaCha block twice for strong avalanche across all 256 bits
  const first = chachaBlock(words, 0);
  const key2 = first.subarray(0, 8);
  const second = chachaBlock(new Uint32Array(key2), seedText.length);
  return new Uint32Array(second.subarray(0, 8));
}

export function createRandomSeedHex(): string {
  const words = new Uint32Array(8);
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    webCrypto.getRandomValues(words);
    return wordsToHex(words);
  }
  // Safe fallback for exotic runtimes without Web Crypto
  const fallbackSeed = `${Date.now()}-${Math.random()}-${Math.random()}-${Math.random()}`;
  return wordsToHex(mixSeedStringToWords(fallbackSeed));
}

export function normalizeSeed(seed?: number | string): RngState {
  if (seed === undefined) {
    return createRandomSeedHex();
  }
  const seedText = typeof seed === "number" ? `num:${seed}` : seed;
  if (seedText.length === 0) {
    return createRandomSeedHex();
  }
  return wordsToHex(mixSeedStringToWords(seedText));
}

export function nextRandom(rngState: RngState): { value: number; nextState: RngState } {
  const stateWords = hexToWords(rngState);
  const block = chachaBlock(stateWords, 1);
  // 53-bit double precision uniform in [0, 1)
  const hi = block[0]! >>> 5; // 27 bits
  const lo = block[1]! >>> 6; // 26 bits
  const value = (hi * 67108864 + lo) / 9007199254740992;
  // Ratchet forward using words 8..15 for forward secrecy
  const nextState = wordsToHex(block.subarray(8, 16));
  return { value, nextState };
}

export function shuffleCards<T>(
  items: readonly T[],
  rngState: RngState
): { items: T[]; nextState: RngState } {
  const result = [...items];
  let state = rngState;

  for (let i = result.length - 1; i > 0; i--) {
    const step = nextRandom(state);
    state = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const current = result[i]!;
    result[i] = result[j]!;
    result[j] = current;
  }

  return { items: result, nextState: state };
}
