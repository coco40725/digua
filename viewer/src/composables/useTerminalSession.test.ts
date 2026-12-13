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

describe('useTerminalSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('頁面裡沒有 token 時是 unavailable，打開也不連線', () => {
    const { session, sockets } = startSession(document.createElement('div'));

    session.open();

    expect(session.state.value).toEqual({ status: 'unavailable' });
    expect(sockets).toEqual([]);
  });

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

  it('斷線後照退避時間重連，頁面自己關掉就不再重連', () => {
    const { session, sockets } = startSession();

    session.open();
    sockets[0]?.acceptConnection();
    sockets[0]?.receive(ATTACHED);
    sockets[0]?.dropConnection();

    expect(session.state.value).toEqual({ status: 'reconnecting', attempt: 1, delayMs: 500 });

    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    expect(session.state.value).toEqual({ status: 'connecting', attempt: 1 });

    sockets[1]?.dropConnection();
    session.close();
    vi.advanceTimersByTime(60_000);

    expect(sockets).toHaveLength(2);
    expect(session.state.value).toEqual({ status: 'idle' });
  });

  it('程式結束時是 exited，伺服器的 error 留在 lastError', () => {
    const { session, sockets } = startSession();

    session.open();
    sockets[0]?.acceptConnection();
    sockets[0]?.receive(ATTACHED);
    sockets[0]?.receive('{"type":"error","message":"bad size"}');
    sockets[0]?.receive('{"type":"exited","code":0,"signal":null,"failure":null}');

    expect(session.lastError.value).toBe('bad size');
    expect(session.state.value).toMatchObject({ status: 'exited', exit: { code: 0 } });
  });
});
