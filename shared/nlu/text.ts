// Text normalisation and word matching for coastal Telugu mixed with English farm words.

const TE_DIGITS = "౦౧౨౩౪౫౬౭౮౯";

/** Lower-case, Telugu digits → ASCII, punctuation → spaces. Keeps "2.8" and "2:30" intact. */
export function normalize(text: string): string {
  return text
    .replace(/[౦-౯]/g, (d) => String(TE_DIGITS.indexOf(d)))
    .toLowerCase()
    .replace(/[“”"'‘’`]/g, " ")
    .replace(/(\d)\s*[.,]\s*(\d)/g, "$1.$2") // "2. 8" or "2,8" → "2.8"
    .replace(/(\d)(?=[a-zఀ-౿])/g, "$1 ") // "4.8mg" → "4.8 mg"
    .replace(/([a-zఀ-౿])(?=\d)/g, "$1 ") // "డిఓ2.8" → "డిఓ 2.8"
    .replace(/[,?!।॥;()\[\]]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/(?<!\d)\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(text: string): string[] {
  const n = normalize(text);
  return n ? n.split(" ") : [];
}

const isLatin = (w: string) => /^[a-z0-9 ./]+$/.test(w);

/** Position of a word or phrase in normalised text, respecting word edges for Latin words. -1 if absent. */
export function findWord(normText: string, word: string): number {
  const w = word.toLowerCase();
  if (!isLatin(w)) return normText.indexOf(w);
  const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?=$|[^a-z0-9])`);
  const m = re.exec(normText);
  return m ? m.index + m[1].length : -1;
}

export function hasAny(normText: string, words: readonly string[]): boolean {
  return words.some((w) => findWord(normText, w) >= 0);
}

/** Every occurrence of any of the words, as [index, length, word]. */
export function findAll(normText: string, words: readonly string[]): Array<[number, number, string]> {
  const out: Array<[number, number, string]> = [];
  for (const word of words) {
    const w = word.toLowerCase();
    let from = 0;
    while (from <= normText.length) {
      const rest = normText.slice(from);
      const i = findWord(rest, w);
      if (i < 0) break;
      out.push([from + i, w.length, word]);
      from += i + Math.max(1, w.length);
    }
  }
  // Prefer longer matches when they overlap ("mg per litre" over "mg").
  out.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const kept: Array<[number, number, string]> = [];
  let end = -1;
  for (const m of out) {
    if (m[0] >= end) {
      kept.push(m);
      end = m[0] + m[1];
    }
  }
  return kept;
}
