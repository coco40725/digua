export const TERMINAL_TOKEN_ELEMENT_ID = 'digua-terminal-token';

const TERMINAL_PATH = '/api/terminal';

export interface TerminalExit {
  code: number | null;
  signal: number | null;
  failure: string | null;
}

export interface TerminalLaunch {
  command: string;
  directory: string | null;
}

export type ServerControl =
  | ({ type: 'attached'; exit: TerminalExit | null } & TerminalLaunch)
  | ({ type: 'started' } & TerminalLaunch)
  | { type: 'exited'; exit: TerminalExit }
  | { type: 'error'; message: string };

export interface PageAddress {
  protocol: string;
  host: string;
}

type Fields = Record<string, unknown>;

const asText = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const asNumber = (value: unknown): number | null => (typeof value === 'number' ? value : null);

function readExit(fields: Fields): TerminalExit {
  return { code: asNumber(fields.code), signal: asNumber(fields.signal), failure: asText(fields.failure) };
}

function readLaunch(fields: Fields): TerminalLaunch {
  return { command: asText(fields.command) ?? '', directory: asText(fields.directory) };
}

function readAttachedExit(value: unknown): TerminalExit | null {
  return typeof value === 'object' && value !== null ? readExit(value as Fields) : null;
}

function parseFields(text: string): Fields | null {
  try {
    const parsed: unknown = JSON.parse(text);

    return typeof parsed === 'object' && parsed !== null ? (parsed as Fields) : null;
  } catch {
    return null;
  }
}

export function parseServerControl(text: string): ServerControl | null {
  const fields = parseFields(text);

  switch (fields?.type) {
    case 'attached':
      return { type: 'attached', ...readLaunch(fields), exit: readAttachedExit(fields.exit) };
    case 'started':
      return { type: 'started', ...readLaunch(fields) };
    case 'exited':
      return { type: 'exited', exit: readExit(fields) };
    case 'error':
      return { type: 'error', message: asText(fields.message) ?? '' };
    default:
      return null;
  }
}

export function encodeInput(keystrokes: string): string {
  return JSON.stringify({ type: 'input', 'data': keystrokes });
}

export function encodeResize(columns: number, lines: number): string {
  return JSON.stringify({ type: 'resize', cols: Math.max(1, Math.floor(columns)), 'rows': Math.max(1, Math.floor(lines)) });
}

export function encodeRestart(): string {
  return JSON.stringify({ type: 'restart' });
}

export function readTerminalToken(root: ParentNode): string | null {
  const token = root.querySelector(`#${TERMINAL_TOKEN_ELEMENT_ID}`)?.textContent?.trim() ?? '';

  return token === '' ? null : token;
}

export function buildTerminalUrl(page: PageAddress, token: string): string {
  const scheme = page.protocol === 'https:' ? 'wss' : 'ws';

  return `${scheme}://${page.host}${TERMINAL_PATH}?token=${encodeURIComponent(token)}`;
}
