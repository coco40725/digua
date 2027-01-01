import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTerminalSession } from '../../composables/useTerminalSession';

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

describe('功能：終端機面板', () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => vi.useRealTimers());

  describe('規則：不是 `digua serve` 的主視窗就沒有終端機', () => {
    it('頁面不是 serve 給的，要求打開也不會連線', () => {
      const { session, sockets } = startSession(document.createElement('div'));

      session.open();

      expect(session.state.value).toEqual({ status: 'unavailable' });
      expect(sockets).toEqual([]);
    });
  });

  describe('規則：程式結束時寫出原因，可以重新啟動', () => {
    it('伺服器說大小不對，再說程式結束，兩個訊息都留著', () => {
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

  describe('規則：斷線會自動重連，等待時間逐次加倍，最多 10 秒', () => {
    it('斷線後 0.5 秒重連；頁面關掉後不再連', () => {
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
  });
});
