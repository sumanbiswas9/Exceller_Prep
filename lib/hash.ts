/**
 * Fast, deterministic 32-bit FNV-1a hash for cache keys, seed derivation,
 * and question de-duplication across generated assessment sets.
 */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function hashToHex(input: string): string {
  return fnv1a32(input).toString(16).padStart(8, "0");
}

export function normalizeForHash(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function questionFingerprint(stem: string, topic: string): string {
  return `q_${hashToHex(`${normalizeForHash(topic)}|${normalizeForHash(stem)}`)}`;
}
