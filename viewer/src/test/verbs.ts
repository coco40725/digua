import verbsSource from '../../../xtask/src/verbs.rs?raw';

function listQuotedWords(constantName: string): string[] {
  const block = verbsSource.split(`pub const ${constantName}`)[1]?.split('];')[0] ?? '';

  return [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1] ?? '');
}

export const VERBS: ReadonlySet<string> = new Set(listQuotedWords('VERBS'));
export const PREPOSITIONS: ReadonlySet<string> = new Set(listQuotedWords('PREPOSITIONS'));
