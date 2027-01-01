import { describe, expect, it } from 'vitest';
import { buildTerminalUrl, encodeInput, encodeResize, encodeRestart, encodeStart, parseServerControl, readTerminalToken } from './terminal-protocol';

const parseFrame = (frame: string): unknown => JSON.parse(frame);

describe('不是規則：格式契約', () => {
  it('讀得出伺服器的四種控制訊息', () => {
    expect(parseServerControl('{"type":"attached","command":"claude","directory":"/repo","exit":null,"presets":[{"id":"codex","label":"Codex CLI","command":"codex","installed":true}]}')).toEqual({
      type: 'attached', command: 'claude', directory: '/repo', exit: null,
      presets: [{ id: 'codex', label: 'Codex CLI', command: 'codex', installed: true }],
    });
    expect(parseServerControl('{"type":"attached","command":"sh","directory":null,"exit":{"code":0,"signal":null,"failure":null}}')).toEqual({
      type: 'attached', command: 'sh', directory: null, exit: { code: 0, signal: null, failure: null }, presets: [],
    });
    expect(parseServerControl('{"type":"started","command":"sh","directory":"/x"}')).toEqual({ type: 'started', command: 'sh', directory: '/x' });
    expect(parseServerControl('{"type":"exited","code":null,"signal":9,"failure":null}')).toEqual({
      type: 'exited', exit: { code: null, signal: 9, failure: null },
    });
    expect(parseServerControl('{"type":"error","message":"bad"}')).toEqual({ type: 'error', message: 'bad' });
  });

  it('不認得的訊息或壞掉的 JSON 回 null，不丟例外', () => {
    expect(parseServerControl('{"type":"surprise"}')).toBeNull();
    expect(parseServerControl('not json')).toBeNull();
    expect(parseServerControl('null')).toBeNull();
  });

  it('送出去的訊息照伺服器認得的欄位名稱寫，大小至少 1 而且是整數', () => {
    expect(parseFrame(encodeInput('ls\r'))).toEqual({ type: 'input', 'data': 'ls\r' });
    expect(parseFrame(encodeResize(80.7, 0))).toEqual({ type: 'resize', cols: 80, 'rows': 1 });
    expect(parseFrame(encodeStart('codex'))).toEqual({ type: 'start', command: 'codex' });
    expect(parseFrame(encodeRestart())).toEqual({ type: 'restart' });
  });

  it('token 只從 serve 放進頁面的元素讀，空的就當沒有', () => {
    const served = document.createElement('div');
    const standalone = document.createElement('div');
    const empty = document.createElement('div');

    served.innerHTML = '<script id="digua-terminal-token" type="text/plain"> abc123 </script>';
    empty.innerHTML = '<script id="digua-terminal-token" type="text/plain"></script>';

    expect(readTerminalToken(served)).toBe('abc123');
    expect(readTerminalToken(standalone)).toBeNull();
    expect(readTerminalToken(empty)).toBeNull();
  });

  it('連線網址跟頁面同一個 host，https 頁面用 wss', () => {
    expect(buildTerminalUrl({ protocol: 'http:', host: '127.0.0.1:5310' }, 'a b')).toBe('ws://127.0.0.1:5310/api/terminal?token=a%20b');
    expect(buildTerminalUrl({ protocol: 'https:', host: 'localhost:1' }, 'x')).toBe('wss://localhost:1/api/terminal?token=x');
  });
});
