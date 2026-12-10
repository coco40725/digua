import { describe, expect, it } from 'vitest';
import demoFocusText from '../../demo/focus.json?raw';
import { parseAgentFocus } from './agent-focus';

describe('讀 agent 寫的 focus.json', () => {
  it('伺服器回 null 時當成沒有焦點', () => {
    expect(parseAgentFocus('null')).toBeUndefined();
  });

  it('讀得進 digua focus 寫出的示範焦點', () => {
    const focus = parseAgentFocus(demoFocusText);

    expect(focus?.name).toBe('order-audit');
    expect(focus?.request.seeds).toEqual(['card:cs:Shop.Api.Orders.OrderAudit', 'table:shop.orders']);
  });

  it('版本不對或不是焦點的 JSON 不收', () => {
    expect(() => parseAgentFocus(demoFocusText.replace('"version": 1', '"version": 2'))).toThrow();
    expect(() => parseAgentFocus('{"cards": "x"}')).toThrow();
  });
});
