const WORD_PATTERN = /[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g;
const SEPARATORS = /[\s_\-./]+/g;
const MIN_PIECE = 2;

interface PrefixSearch {
  needle: string;
  words: string[];
  failed: Set<string>;
}

function splitWords(text: string): string[] {
  return (text.match(WORD_PATTERN) ?? []).map((word) => word.toLowerCase());
}

function stripSeparators(text: string): string {
  return text.toLowerCase().replace(SEPARATORS, '');
}

function measureSharedPrefix(needle: string, position: number, word: string): number {
  const limit = Math.min(word.length, needle.length - position);
  const mismatch = [...word.slice(0, limit)].findIndex((letter, index) => needle[position + index] !== letter);

  return mismatch === -1 ? limit : mismatch;
}

function matchWordPieces(search: PrefixSearch, position: number, wordIndex: number): boolean {
  const shared = measureSharedPrefix(search.needle, position, search.words[wordIndex] ?? '');

  for (let length = shared; length >= Math.min(MIN_PIECE, search.needle.length - position); length -= 1) {
    if (matchRemaining(search, position + length, wordIndex + 1)) return true;
  }

  return false;
}

function matchRemaining(search: PrefixSearch, position: number, wordIndex: number): boolean {
  if (position === search.needle.length) return true;

  const key = `${position}:${wordIndex}`;

  if (search.failed.has(key)) return false;

  for (let index = wordIndex; index < search.words.length; index += 1) {
    if (matchWordPieces(search, position, index)) return true;
  }

  search.failed.add(key);

  return false;
}

function matchNeedle(text: string, needle: string): boolean {
  const squeezed = stripSeparators(needle);

  return text.toLowerCase().includes(needle) || stripSeparators(text).includes(squeezed) || matchRemaining({ needle: squeezed, words: splitWords(text), failed: new Set() }, 0, 0);
}

export function isSearchMatch(text: string, query: string): boolean {
  const needles = query.toLowerCase().split(/\s+/).filter((needle) => needle !== '');

  return needles.length > 0 && needles.every((needle) => matchNeedle(text, needle));
}
