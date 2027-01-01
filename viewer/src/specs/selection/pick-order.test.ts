import { describe, expect, it } from 'vitest';
import { listPickEntries } from '../../filter/pick-order';

const cardOf: Record<string, string> = { page: 'page', 'page#render': 'page', summary: 'summary', 'repo#save': 'repo' };
const describePicks = (targetIds: string[]) => listPickEntries(targetIds, (targetId) => cardOf[targetId]).map((entry) => `${entry.nested ? '  ' : ''}${entry.number} ${entry.targetId}`);

describe('功能：選取和上下游', () => {
  describe('規則：選取照先後編號，畫布上的卡掛同一個號碼', () => {
    it('第一個選的是 1，卡上也是 1', () => {
      expect(describePicks(['summary', 'page'])).toEqual(['1 summary', '2 page']);
    });

    it('選了卡又選它的方法，方法縮排在卡底下，號碼不變', () => {
      expect(describePicks(['page#render', 'summary', 'page'])).toEqual(['2 summary', '3 page', '  1 page#render']);
    });

    it('只選方法，就自己一筆', () => {
      expect(describePicks(['repo#save', 'page'])).toEqual(['1 repo#save', '2 page']);
    });
  });
});
