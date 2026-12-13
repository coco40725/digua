import { getCurrentScope, onScopeDispose, readonly, ref, shallowRef } from 'vue';
import { TerminalConnection } from '../terminal/terminal-connection';
import { readTerminalToken, type PageAddress } from '../terminal/terminal-protocol';
import { createTerminalState, type TerminalState } from '../terminal/terminal-state';

export interface TerminalSessionOptions {
  root?: ParentNode;
  page?: PageAddress;
  createSocket?: (url: string) => WebSocket;
}

/** 終端機面板的連線狀態與操作：讀頁面裡的 token、接上 `digua serve`，沒有 token 就是 unavailable。 */
export function useTerminalSession(options: TerminalSessionOptions = {}) {
  const token = readTerminalToken(options.root ?? document);
  const state = shallowRef<TerminalState>(createTerminalState(token !== null));
  const lastError = ref<string | null>(null);
  const connection = new TerminalConnection({
    token,
    page: options.page ?? location,
    createSocket: options.createSocket ?? ((url: string) => new WebSocket(url)),
    onChange: (next, error) => {
      state.value = next;
      lastError.value = error;
    },
  });

  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => connection.close());
  }

  return {
    state: readonly(state),
    lastError: readonly(lastError),
    open: () => connection.open(),
    close: () => connection.close(),
    send: (keystrokes: string) => connection.send(keystrokes),
    sendBytes: (bytes: Uint8Array<ArrayBuffer>) => connection.sendBytes(bytes),
    resize: (columns: number, lines: number) => connection.resize(columns, lines),
    start: (command: string) => connection.start(command),
    restart: () => connection.restart(),
    subscribeOutput: connection.subscribeOutput.bind(connection),
    subscribeReset: connection.subscribeReset.bind(connection),
  };
}
