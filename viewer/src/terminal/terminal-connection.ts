import {
  buildTerminalUrl, encodeInput, encodeResize, encodeRestart, encodeStart, parseServerControl, type PageAddress, type ServerControl,
} from './terminal-protocol';
import { advanceTerminalState, createTerminalState, needsReset, type TerminalChange, type TerminalState } from './terminal-state';

const SOCKET_OPEN = 1;

export type OutputListener = (chunk: Uint8Array) => void;
export type ResetListener = () => void;
type StateListener = (state: TerminalState, lastError: string | null) => void;

export interface TerminalConnectionOptions {
  token: string | null;
  page: PageAddress;
  createSocket: (url: string) => WebSocket;
  onChange: StateListener;
}

interface TerminalSize {
  columns: number;
  lines: number;
}

/** 終端機面板和 `digua serve` 之間的一條 WebSocket：送輸入、改大小、重新啟動，斷線照退避時間重連。 */
export class TerminalConnection {
  private state: TerminalState;
  private lastError: string | null = null;
  private socket: WebSocket | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private lastSize: TerminalSize | null = null;
  private readonly outputListeners = new Set<OutputListener>();
  private readonly resetListeners = new Set<ResetListener>();
  private readonly options: TerminalConnectionOptions;

  constructor(options: TerminalConnectionOptions) {
    this.options = options;
    this.state = createTerminalState(options.token !== null);
  }

  open(): void {
    this.startConnection({ kind: 'open' });
  }

  close(): void {
    const closing = this.socket;

    clearTimeout(this.retryTimer);
    this.socket = null;
    closing?.close();
    this.applyChange({ kind: 'close' });
  }

  send(keystrokes: string): boolean {
    return this.sendFrame(encodeInput(keystrokes));
  }

  sendBytes(bytes: Uint8Array<ArrayBuffer>): boolean {
    return this.sendFrame(bytes);
  }

  resize(columns: number, lines: number): void {
    this.lastSize = { columns, lines };
    this.sendFrame(encodeResize(columns, lines));
  }

  start(command: string): boolean {
    return this.sendFrame(encodeStart(command));
  }

  restart(): boolean {
    return this.sendFrame(encodeRestart());
  }

  subscribeOutput(listener: OutputListener): () => void {
    this.outputListeners.add(listener);

    return () => this.outputListeners.delete(listener);
  }

  subscribeReset(listener: ResetListener): () => void {
    this.resetListeners.add(listener);

    return () => this.resetListeners.delete(listener);
  }

  private applyChange(change: TerminalChange): void {
    this.state = advanceTerminalState(this.state, change);
    this.options.onChange(this.state, this.lastError);
  }

  private sendFrame(frame: string | Uint8Array<ArrayBuffer>): boolean {
    if (this.socket === null || this.socket.readyState !== SOCKET_OPEN) {
      return false;
    }

    this.socket.send(frame);

    return true;
  }

  private startConnection(change: TerminalChange): void {
    this.applyChange(change);

    if (this.options.token === null || this.state.status !== 'connecting') {
      return;
    }

    const opened = this.options.createSocket(buildTerminalUrl(this.options.page, this.options.token));

    opened.binaryType = 'arraybuffer';
    opened.onmessage = (message: MessageEvent) => this.receiveMessage(message);
    opened.onclose = () => this.receiveClose(opened);
    this.socket = opened;
  }

  private receiveMessage(message: MessageEvent): void {
    if (typeof message.data !== 'string') {
      const chunk = new Uint8Array(message.data as ArrayBuffer);

      this.outputListeners.forEach((listener) => listener(chunk));
      return;
    }

    const control = parseServerControl(message.data);

    if (control !== null) {
      this.applyServerControl(control);
    }
  }

  private applyServerControl(control: ServerControl): void {
    if (needsReset(control)) {
      this.resetListeners.forEach((listener) => listener());
    }

    if ((control.type === 'attached' || control.type === 'started') && this.lastSize !== null) {
      this.sendFrame(encodeResize(this.lastSize.columns, this.lastSize.lines));
    }

    if (control.type === 'error') {
      this.lastError = control.message;
    }

    this.applyChange({ kind: 'control', control });
  }

  private receiveClose(closed: WebSocket): void {
    if (this.socket !== closed) {
      return;
    }

    this.socket = null;
    this.applyChange({ kind: 'socket-closed' });

    const current = this.state;

    if (current.status === 'reconnecting') {
      this.retryTimer = setTimeout(() => this.startConnection({ kind: 'retry' }), current.delayMs);
    }
  }
}
