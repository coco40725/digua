import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTerminalSession } from './useTerminalSession';

class FakeSocket {
  readyState = 0;
  binaryType = 'blob';
  sentFrames: (string | Uint8Array)[] = [];
  onmessage: ((message: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;

  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  send(frame: string | Uint8Array): void {
    this.sentFrames.push(frame);
  }

  close(): void {
    this.readyState = 3;
  }

  acceptConnection(): void {
    this.readyState = 1;
  }

  receive(payload: string | ArrayBuffer): void {
    this.onmessage?.(new MessageEvent('message', { 'data': payload }));
  }

  dropConnection(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

const PAGE = { protocol: 'http:', host: '127.0.0.1:5310' };
const ATTACHED = '{"type":"attached","command":"claude","directory":"/repo","exit":null}';

function createServedRoot(): HTMLElement {
  const root = document.createElement('div');

  root.innerHTML = '<script id="digua-terminal-token" type="text/plain">t0k3n</script>';

  return root;
}

function startSession(root: ParentNode = createServedRoot()) {
  const sockets: FakeSocket[] = [];
  const createSocket = (url: string) => {
    const socket = new FakeSocket(url);

    sockets.push(socket);

    return socket as unknown as WebSocket;
  };

  return { session: useTerminalSession({ root, page: PAGE, createSocket }), sockets };
}

describe('不是規則：格式契約', () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => vi.useRealTimers());

  it('帶 token 連到同一個 host，接上時先清畫面再收輸出', () => {
    const { session, sockets } = startSession();
    const events: string[] = [];

    session.subscribeReset(() => events.push('reset'));
    session.subscribeOutput((chunk) => events.push(new TextDecoder().decode(chunk)));
    session.open();
    sockets[0]?.acceptConnection();
    sockets[0]?.receive(ATTACHED);
    sockets[0]?.receive(new TextEncoder().encode('hi').buffer);

    expect(sockets[0]?.url).toBe('ws://127.0.0.1:5310/api/terminal?token=t0k3n');
    expect(sockets[0]?.binaryType).toBe('arraybuffer');
    expect(session.state.value).toEqual({ status: 'connected', command: 'claude', directory: '/repo', presets: [] });
    expect(events).toEqual(['reset', 'hi']);
  });

  it('連上之前改的大小，接上時補送；輸入和重新啟動照格式送出', () => {
    const { session, sockets } = startSession();

    session.open();
    session.resize(120, 40);

    expect(session.send('ls\r')).toBe(false);

    sockets[0]?.acceptConnection();
    sockets[0]?.receive(ATTACHED);
    session.send('ls\r');
    session.start('codex');
    session.restart();

    expect(sockets[0]?.sentFrames.map((frame) => JSON.parse(frame as string) as unknown)).toEqual([
      { type: 'resize', cols: 120, 'rows': 40 },
      { type: 'input', 'data': 'ls\r' },
      { type: 'start', command: 'codex' },
      { type: 'restart' },
    ]);
  });

  it('xterm 交出來的位元組（滑鼠回報）原樣用二進位 frame 送出，沒接上就不送', () => {
    const { session, sockets } = startSession();
    const bytes = Uint8Array.of(27, 91, 77, 200);

    session.open();
    expect(session.sendBytes(bytes)).toBe(false);

    sockets[0]?.acceptConnection();
    expect(session.sendBytes(bytes)).toBe(true);
    expect(sockets[0]?.sentFrames).toEqual([bytes]);
  });
});
