const OPENERS = '([{<';
const CLOSERS = ')]}>';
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

function extractParamName(param: string): string {
  const declared = (splitTopLevel(param, '=')[0] ?? '').replace(/\[[^\]]*\]/g, '').trim();
  const typed = splitTopLevel(declared, ':');

  if (typed.length > 1) {
    const name = (typed[0] ?? '').replace(/^\.\.\.|\?$/g, '').trim();

    return name.startsWith('{') || name.startsWith('[') ? '{…}' : name;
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

  return inside === '' ? undefined : `(${splitTopLevel(inside, ',').map(extractParamName).join(', ')})`;
}
