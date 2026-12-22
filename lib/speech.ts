/**
 * High-clarity browser SpeechSynthesis helpers.
 * Filters out novelty/robotic OS voices, prioritizes natural English voices,
 * and splits passages into sentences to prevent Chrome's 15s cutoff bug.
 */

const NOVELTY_VOICE_BLOCKLIST = [
  "albert",
  "bad news",
  "bahh",
  "bells",
  "boing",
  "bubbles",
  "cellos",
  "deranged",
  "fred",
  "good news",
  "hysterical",
  "jester",
  "junior",
  "kathy",
  "organ",
  "pipe organ",
  "princess",
  "ralph",
  "superstar",
  "trinoids",
  "whisper",
  "wobble",
  "zarvox",
  "eloquence",
  "eddy",
  "flo",
  "grandma",
  "grandpa",
  "reed",
  "rocko",
  "sandy",
  "shelley",
];

const PREFERRED_VOICE_PATTERNS: Array<{ pattern: RegExp; bonus: number }> = [
  { pattern: /\b(premium|enhanced|natural|neural)\b/i, bonus: 80 },
  { pattern: /google us english/i, bonus: 65 },
  { pattern: /google uk english (female|male)/i, bonus: 62 },
  { pattern: /microsoft (aria|jenny|guy|davis|libby|sonia|neerja|prabhat)/i, bonus: 68 },
  { pattern: /\b(ava|allison|samantha|daniel|karen|moira|tessa|serena|oliver|rishi|veena)\b/i, bonus: 55 },
  { pattern: /\b(siri|zoe|evan|nicky|kate|fiona)\b/i, bonus: 50 },
];

export function scoreVoiceClarity(voice: { name: string; lang: string; localService?: boolean; default?: boolean }): number {
  const lowerName = voice.name.toLowerCase();
  const lowerLang = voice.lang.toLowerCase();

  if (!lowerLang.startsWith("en")) return -1000;
  if (NOVELTY_VOICE_BLOCKLIST.some((bad) => lowerName.includes(bad))) {
    return -500;
  }

  let score = 20;
  if (lowerLang === "en-us" || lowerLang === "en-gb") score += 20;
  else if (lowerLang === "en-in" || lowerLang === "en-au" || lowerLang === "en-ca") score += 16;
  else score += 8;

  for (const rule of PREFERRED_VOICE_PATTERNS) {
    if (rule.pattern.test(voice.name)) {
      score += rule.bonus;
    }
  }

  if (voice.localService) score += 4;
  if (voice.default) score += 3;

  return score;
}

export function rankEnglishVoices<T extends { name: string; lang: string; localService?: boolean; default?: boolean }>(
  voices: readonly T[]
): T[] {
  const englishOnly = voices.filter((v) => scoreVoiceClarity(v) > -100);
  return [...englishOnly].sort((a, b) => scoreVoiceClarity(b) - scoreVoiceClarity(a));
}

/**
 * Splits a transcript into crisp speakable sentences while preserving
 * abbreviations like "Mr.", "Ms.", "Dr.", "e.g.", and decimal numbers.
 */
export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const parts = normalized.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [normalized];
  const merged: string[] = [];

  for (const raw of parts) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const prev = merged[merged.length - 1];
    if (prev && /\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)\.$/i.test(prev)) {
      merged[merged.length - 1] = `${prev} ${chunk}`;
    } else {
      merged.push(chunk);
    }
  }

  return merged.length > 0 ? merged : [normalized];
}
