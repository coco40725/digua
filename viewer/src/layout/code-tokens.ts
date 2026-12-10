export type CodeTokenKind = 'keyword' | 'control' | 'type' | 'function' | 'string' | 'number' | 'comment' | 'variable' | 'plain';
export type CodeLanguage = 'code' | 'sql';

export interface CodeToken {
  kind: CodeTokenKind;
  text: string;
}

const DECLARATION_WORDS = [
  'abstract', 'as', 'async', 'base', 'bool', 'byte', 'char', 'class', 'const', 'decimal', 'declare', 'default', 'delegate', 'double', 'dynamic',
  'enum', 'event', 'extends', 'false', 'float', 'function', 'get', 'implements', 'in', 'init', 'int', 'interface', 'internal', 'is', 'keyof',
  'let', 'long', 'namespace', 'never', 'new', 'null', 'number', 'object', 'of', 'out', 'override', 'params', 'partial', 'private', 'protected',
  'public', 'readonly', 'record', 'ref', 'required', 'sealed', 'set', 'short', 'static', 'string', 'struct', 'this', 'true', 'type', 'typeof',
  'uint', 'ulong', 'undefined', 'unknown', 'var', 'virtual', 'void', 'boolean', 'any', 'where',
];
const CONTROL_WORDS = [
  'await', 'break', 'case', 'catch', 'continue', 'do', 'else', 'export', 'finally', 'for', 'foreach', 'from', 'if', 'import', 'return', 'switch',
  'throw', 'try', 'using', 'while', 'yield',
];
const SQL_WORDS = [
  'select', 'from', 'where', 'and', 'or', 'not', 'in', 'is', 'null', 'join', 'left', 'right', 'inner', 'outer', 'on', 'as', 'insert', 'into',
  'values', 'update', 'set', 'delete', 'group', 'by', 'order', 'having', 'limit', 'offset', 'distinct', 'case', 'when', 'then', 'else', 'end',
  'exists', 'union', 'all', 'with', 'like', 'between', 'asc', 'desc', 'count', 'sum', 'max', 'min', 'avg', 'replace', 'create', 'table', 'alter',
];
const KEYWORDS = new Set(DECLARATION_WORDS);
const CONTROLS = new Set(CONTROL_WORDS);
const SQL_KEYWORDS = new Set(SQL_WORDS);

const TOKEN_PATTERN = /(\/\/.*$|\/\*[\s\S]*?(?:\*\/|$)|--.*$)|(@?\$?"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d[\d_]*(?:\.\d+)?[a-zA-Z]*\b)|([A-Za-z_$][\w$]*)/gm;

function classifyWord(word: string, rest: string, language: CodeLanguage): CodeTokenKind {
  if (language === 'sql') {
    return SQL_KEYWORDS.has(word.toLowerCase()) ? 'keyword' : 'plain';
  }

  if (CONTROLS.has(word)) {
    return 'control';
  }

  if (KEYWORDS.has(word)) {
    return 'keyword';
  }

  if (/^\s*(?:<[^()]*>)?\s*\(/.test(rest)) {
    return 'function';
  }

  return /^[A-Z]/.test(word) ? 'type' : 'variable';
}

function classifyMatch(match: RegExpExecArray, source: string, language: CodeLanguage): CodeTokenKind {
  const [, comment, text, digits] = match;

  if (comment !== undefined) {
    return 'comment';
  }

  if (text !== undefined) {
    return 'string';
  }

  if (digits !== undefined) {
    return 'number';
  }

  return classifyWord(match[0], source.slice(match.index + match[0].length), language);
}

export function splitCodeTokens(source: string, language: CodeLanguage = 'code'): CodeToken[] {
  const tokens: CodeToken[] = [];
  let cursor = 0;

  for (const match of source.matchAll(TOKEN_PATTERN)) {
    if (match.index > cursor) {
      tokens.push({ kind: 'plain', text: source.slice(cursor, match.index) });
    }

    tokens.push({ kind: classifyMatch(match, source, language), text: match[0] });
    cursor = match.index + match[0].length;
  }

  return cursor < source.length ? [...tokens, { kind: 'plain', text: source.slice(cursor) }] : tokens;
}
