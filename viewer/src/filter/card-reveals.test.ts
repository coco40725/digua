import { describe, expect, it } from 'vitest';
import type { CardModel } from '../view-data/card-model';
import { mapRevealedCards } from './card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id } as CardModel]));

describe('左邊清單點眼睛，一張一張叫出卡片', () => {
  it('叫出來的卡記住是哪個選取叫出來的；同一張被叫兩次以先叫的為準；叫自己或不存在的卡不算', () => {
    const pins = [{ key: 'summary', owner: 'page' }, { key: 'summary', owner: 'tables' }, { key: 'page', owner: 'page' }, { key: 'missing', owner: 'page' }];

    expect([...mapRevealedCards({ cards, changesOnly: true, pins })]).toEqual([['summary', 'page']]);
  });

  it('一般模式本來就畫出全部的卡，不用叫', () => {
    expect(mapRevealedCards({ cards, pins: [{ key: 'summary', owner: 'page' }] }).size).toBe(0);
  });
});
