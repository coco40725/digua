import { describe, expect, it } from 'vitest';
import { listPickEntries } from './pick-order';

const cardOf: Record<string, string> = { page: 'page', 'page#render': 'page', summary: 'summary', 'repo#save': 'repo' };
const describePicks = (targetIds: string[]) => listPickEntries(targetIds, (targetId) => cardOf[targetId]).map((entry) => `${entry.nested ? '  ' : ''}${entry.number} ${entry.targetId}`);

describe('選取清單的號碼和順序', () => {
  it('號碼照選的順序，畫布上的卡掛同一個號碼', () => {
    expect(describePicks(['summary', 'page'])).toEqual(['1 summary', '2 page']);
  });

  it('方法所在的卡也被選了，方法縮排排在那張卡底下，號碼不變', () => {
    expect(describePicks(['page#render', 'summary', 'page'])).toEqual(['2 summary', '3 page', '  1 page#render']);
  });

  it('卡沒被選的方法照常獨立一筆', () => {
    expect(describePicks(['repo#save', 'page'])).toEqual(['1 repo#save', '2 page']);
  });
});
