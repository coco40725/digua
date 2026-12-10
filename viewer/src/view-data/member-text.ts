import { translate } from '../i18n/translate';
const OPENERS = '([{<';
const CLOSERS = ')]}>';
const MAX_PATTERN_NAMES = 3;
const MAX_PATTERN_TEXT = 28;
const MAX_SIGNATURE_TEXT = 40;
const GRAPHQL_DOCUMENT = /^(query|mutation|subscription|fragment)\b/;

export function extractFolder(path: string | undefined): string | undefined {
  const cut = path?.lastIndexOf('/') ?? -1;

  return path !== undefined && cut > 0 ? path.slice(0, cut) : undefined;
}

function findClosingParen(text: string, open: number): number {
  let depth = 0;

  for (let index = open; index < text.length; index += 1) {
    depth += Number(OPENERS.includes(text.charAt(index))) - Number(CLOSERS.includes(text.charAt(index)));

    if (depth === 0) {
      return index;
    }
  }

  return -1;
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  [...text].forEach((char, index) => {
    depth += Number(OPENERS.includes(char)) - Number(CLOSERS.includes(char));

    if (depth === 0 && char === separator) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  });

  return [...parts, text.slice(start)];
}

function readPattern(param: string): string | undefined {
  const text = param.replace(/^\.\.\./, '').trim();
  const end = text.startsWith('{') || text.startsWith('[') ? findClosingParen(text, 0) : -1;
  const rest = end < 0 ? '' : text.slice(end + 1).trim();

  return end > 0 && (text.startsWith('{') || rest === '' || /^\??\s*:/.test(rest)) ? text.slice(0, end + 1) : undefined;
}

function listPatternNames(pattern: string): string[] {
  return splitTopLevel(pattern.slice(1, -1), ',')
    .map((part) => (splitTopLevel(splitTopLevel(part, '=')[0] ?? '', ':')[0] ?? '').trim())
    .filter((name) => /^(\.\.\.)?[\w$]+$/.test(name));
}

function formatPattern(pattern: string): string | undefined {
  const names = listPatternNames(pattern);
  const shown = names.filter((_, index) => index < MAX_PATTERN_NAMES && names.slice(0, index + 1).join(', ').length <= MAX_PATTERN_TEXT);
  const kept = shown.length > 0 ? shown : names.slice(0, 1);
  const text = kept.length < names.length ? translate('canvas.namesAndMore', { names: kept.join(', '), count: names.length }) : kept.join(', ');

  if (names.length === 0) {
    return undefined;
  }

  return pattern.startsWith('{') ? `{ ${text} }` : `[${text}]`;
}

function extractParamName(param: string): string | undefined {
  const pattern = readPattern(param);

  if (pattern !== undefined) {
    return formatPattern(pattern);
  }

  const declared = (splitTopLevel(param, '=')[0] ?? '').replace(/\[[^\]]*\]/g, '').trim();
  const typed = splitTopLevel(declared, ':');

  if (typed.length > 1) {
    return (typed[0] ?? '').replace(/^\.\.\.|\?$/g, '').trim();
  }

  return declared.split(/\s+/).at(-1) ?? declared;
}

function describeFieldTarget(signature: string): string {
  const target = signature.split('→')[1]?.trim();

  return target ? `→ ${target.replace(/\(.*$/, '')}` : '';
}

export function formatSignature(signature: string | undefined): string | undefined {
  const text = signature?.replace(/^\s*(\[[^\]]*\]\s*)+/, '').trim() ?? '';
  const keyword = GRAPHQL_DOCUMENT.exec(text)?.[1];

  if (keyword !== undefined || text.startsWith('Field ')) {
    return keyword ?? (describeFieldTarget(text) || undefined);
  }

  const open = text.indexOf('(');
  const close = open < 0 ? -1 : findClosingParen(text, open);

  if (close < 0) {
    return undefined;
  }

  const inside = text.slice(open + 1, close).trim();

  const names = inside === '' ? [] : splitTopLevel(inside, ',').flatMap((param) => extractParamName(param) ?? []);

  return names.length === 0 ? undefined : `(${describeParamNames(names)})`;
}

function describeParamNames(names: readonly string[]): string {
  const kept = names.filter((_, index) => index === 0 || names.slice(0, index + 1).join(', ').length <= MAX_SIGNATURE_TEXT);

  return kept.length < names.length ? translate('canvas.paramsAndMore', { names: kept.join(', '), count: names.length }) : kept.join(', ');
}
